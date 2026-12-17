import mongoose from "mongoose";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { budgetItemSchema, createEventSchema, guestSchema, rsvpSchema, taskSchema, vendorSchema } from "@wedding/shared";
import { config, isAllowedWebOrigin, missingProductionConfiguration } from "./config.js";
import { AuditEvent, BudgetItem, connectDatabase, EmailOutbox, Event, EventInvitation, Guest, GuestAccessToken, PartnerInvitation, PhotoSubmission, RunSheetEntry, Task, User, Vendor, Wedding, WeddingMember, WorkspaceInvitation, WorkspaceStaff } from "./models.js";
import { createGuestSession, hashToken, newInvitationToken, requireCouple, requireGuest, setGuestCookie } from "./auth.js";
import { approvedPhotoUrl, destroyAsset, uploadAuthorization, verifyAsset } from "./services/cloudinary.js";
import { processEmailBatch, queueEmail } from "./services/email.js";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, referrerPolicy: { policy: "no-referrer" } }));
app.use(cors({ origin: (origin, callback) => callback(null, !origin || isAllowedWebOrigin(origin)), credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
if (config.CLERK_SECRET_KEY) app.use(clerkMiddleware());

const router = express.Router();
router.use(async (_req, res, next) => {
  const missingConfiguration = missingProductionConfiguration();
  if (missingConfiguration.length) {
    return res.status(503).json({ error: { code: "SERVICE_NOT_CONFIGURED", message: `API service is missing required production settings: ${missingConfiguration.join(", ")}.` } });
  }
  try {
    await connectDatabase(config.MONGODB_URI);
    return next();
  } catch (error) {
    console.error("API database connection failed:", error instanceof Error ? error.message : "Unknown database error");
    return res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The API could not connect to its database. Check MONGODB_URI and the database network access settings." } });
  }
});
const tokenRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const guestWriteRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });
const runSheetInput = z.object({
  eventId: z.string().regex(/^[a-f\d]{24}$/i),
  title: z.string().trim().min(1).max(160),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable().optional(),
  location: z.string().trim().max(240).optional().nullable(),
  lead: z.string().trim().max(120).optional().nullable(),
  vendorId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
  status: z.enum(["upcoming", "in_progress", "done"]).optional()
}).superRefine((value, context) => {
  if (value.endsAt && value.endsAt < value.startsAt) context.addIssue({ code: "custom", path: ["endsAt"], message: "End time must be after the start time." });
});
const couple = requireCouple;
const guest = requireGuest;
const errorResponse = (res: express.Response, error: unknown) => res.status(400).json({ error: { code: "VALIDATION_ERROR", message: error instanceof Error ? error.message : "Invalid request." } });
const own = (res: express.Response) => res.locals.couple!;
const guestOwn = (res: express.Response) => res.locals.guest!;
const requestWebOrigin = (req: express.Request) => isAllowedWebOrigin(req.header("origin")) ? req.header("origin")! : config.WEB_ORIGIN;
const publicGuestLink = (token: string, origin = config.WEB_ORIGIN) => `${origin}/en/invite#token=${encodeURIComponent(token)}`;
const issueAccessLink = async (weddingId: string, guestId: string, origin = config.WEB_ORIGIN) => {
  await GuestAccessToken.updateMany({ weddingId, guestId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  return createAdditionalAccessLink(weddingId, guestId, undefined, origin);
};
const createAdditionalAccessLink = async (weddingId: string, guestId: string, session?: mongoose.ClientSession, origin = config.WEB_ORIGIN) => {
  const token = newInvitationToken();
  const [record] = await GuestAccessToken.create([{ weddingId, guestId, tokenHash: hashToken(token) }], session ? { session } : {});
  return { link: publicGuestLink(token, origin), accessTokenId: String(record._id) };
};
const memberProfile = async (authSubject: string) => User.findOneAndUpdate({ authSubject }, { $setOnInsert: { authSubject, authProvider: "clerk", status: "active" } }, { upsert: true, new: true });
const workspaceAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => own(res).role === "partner" || own(res).role === "admin" ? next() : res.status(403).json({ error: { code: "FORBIDDEN", message: "Workspace admin access is required." } });

router.get("/health", (_req, res) => res.json({ data: { status: "ok" } }));

// First partner creates the one-wedding workspace. Managed auth must be configured.
router.post("/setup/wedding", async (req, res, next) => {
  try {
    if (!config.CLERK_SECRET_KEY) return res.status(503).json({ error: { code: "AUTH_NOT_CONFIGURED", message: "Couple sign-in is not configured." } });
    const auth = getAuth(req);
    if (!auth.userId) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
    const user = await memberProfile(auth.userId);
    if (await WeddingMember.exists({ userId: user._id, status: "active" })) return res.status(409).json({ error: { code: "WORKSPACE_EXISTS", message: "This account already belongs to a wedding." } });
    const body = req.body as { name?: unknown; currency?: unknown };
    if (typeof body.name !== "string" || body.name.trim().length < 1) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Wedding name is required." } });
    const wedding = await Wedding.create({ name: body.name.trim(), currency: typeof body.currency === "string" ? body.currency.toUpperCase() : config.DEFAULT_CURRENCY });
    await WeddingMember.create({ weddingId: wedding._id, userId: user._id, partnerNumber: 1, role: "partner", status: "active" });
    res.status(201).json({ data: { id: wedding.id, name: wedding.name, currency: wedding.currency } });
  } catch (error) { next(error); }
});

router.post("/wedding/partners/invite", couple, async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Enter a valid partner email address." } });
  if (await WeddingMember.countDocuments({ weddingId: own(res).weddingId, status: "active" }) >= 2) return res.status(409).json({ error: { code: "PARTNER_LIMIT", message: "Both partner accounts are already active." } });
  const token = newInvitationToken();
  await PartnerInvitation.updateMany({ weddingId: own(res).weddingId, acceptedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await PartnerInvitation.create({ weddingId: own(res).weddingId, partnerNumber: 2, emailNormalized: email, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 7 * 86400000) });
  const link = `${requestWebOrigin(req)}/en/partner#token=${encodeURIComponent(token)}`;
  await queueEmail(own(res).weddingId, { kind: "partner_invitation", to: email, locale: "en", payload: { link }, dedupeKey: `partner-invite:${own(res).weddingId}:${email}:${Date.now()}` });
  const emailResult = await processEmailBatch(10, own(res).weddingId, "partner_invitation");
  res.status(202).json({ data: { queued: true, email: emailResult } });
});
router.post("/partner-access/accept", tokenRateLimit, async (req, res) => {
  if (!config.CLERK_SECRET_KEY) return res.status(503).json({ error: { code: "AUTH_NOT_CONFIGURED", message: "Couple sign-in is not configured." } });
  const auth = getAuth(req); if (!auth.userId) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to accept the partner invitation." } });
  const token = typeof req.body.token === "string" ? req.body.token : "";
  const invite = await PartnerInvitation.findOne({ tokenHash: hashToken(token), acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } });
  if (!invite) return res.status(404).json({ error: { code: "INVALID_INVITATION", message: "This partner invitation is invalid or expired." } });
  const clerkResponse = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(auth.userId)}`, { headers: { authorization: `Bearer ${config.CLERK_SECRET_KEY}` } });
  if (!clerkResponse.ok) return res.status(503).json({ error: { code: "IDENTITY_UNAVAILABLE", message: "Could not verify the signed-in account." } });
  const identity = await clerkResponse.json() as { email_addresses?: { id: string; email_address: string; verification?: { status: string } }[]; primary_email_address_id?: string };
  const verifiedEmails = (identity.email_addresses ?? []).filter((entry) => entry.verification?.status === "verified").map((entry) => entry.email_address.toLowerCase());
  if (!verifiedEmails.includes(invite.emailNormalized)) return res.status(403).json({ error: { code: "INVITED_EMAIL_REQUIRED", message: "Sign in with the verified email address that received this invitation." } });
  if (await WeddingMember.countDocuments({ weddingId: invite.weddingId, status: "active" }) >= 2) return res.status(409).json({ error: { code: "PARTNER_LIMIT", message: "Both partner accounts are already active." } });
  const user = await memberProfile(auth.userId); const wedding = await Wedding.findById(invite.weddingId);
  if (!wedding || wedding.status !== "active") return res.status(404).json({ error: { code: "NOT_FOUND", message: "Wedding workspace not found." } });
  const existingMembership = await WeddingMember.findOne({ userId: user._id, status: "active" });
  if (existingMembership && String(existingMembership.weddingId) !== String(invite.weddingId)) return res.status(409).json({ error: { code: "WORKSPACE_ALREADY_LINKED", message: "This account already belongs to another wedding workspace." } });
  user.email = invite.emailNormalized; await user.save();
  if (await WeddingMember.exists({ weddingId: invite.weddingId, partnerNumber: invite.partnerNumber, status: "active" })) return res.status(409).json({ error: { code: "PARTNER_SLOT_TAKEN", message: "The second partner account is already active." } });
  await WeddingMember.updateOne({ weddingId: invite.weddingId, userId: user._id }, { $set: { partnerNumber: invite.partnerNumber, role: "partner", status: "active" } }, { upsert: true });
  invite.acceptedAt = new Date(); await invite.save(); await AuditEvent.create({ weddingId: invite.weddingId, actorId: user._id, action: "partner_invitation_accepted", resourceType: "wedding_member", resourceId: user._id });
  res.json({ data: { weddingId: String(invite.weddingId), name: wedding.name } });
});

router.get("/workspace/team", couple, async (_req, res) => {
  const [partners, staff, invitations] = await Promise.all([
    WeddingMember.find({ weddingId: own(res).weddingId, status: "active" }).sort({ partnerNumber: 1 }).populate("userId", "email name").lean(),
    WorkspaceStaff.find({ weddingId: own(res).weddingId, status: "active" }).sort({ role: 1, emailNormalized: 1 }).lean(),
    WorkspaceInvitation.find({ weddingId: own(res).weddingId, acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean()
  ]);
  res.json({ data: { members: [
    ...partners.map((member: any) => ({ id: String(member._id), name: member.userId?.name ?? `Partner ${member.partnerNumber}`, email: member.userId?.email ?? "", role: "partner", status: "active" })),
    ...staff.map((member: any) => ({ id: String(member._id), name: member.emailNormalized, email: member.emailNormalized, role: member.role, status: member.status }))
  ], invitations: invitations.map((invite: any) => ({ id: String(invite._id), email: invite.emailNormalized, role: invite.role, expiresAt: invite.expiresAt })), canManage: ["partner", "admin"].includes(own(res).role) } });
});
router.post("/workspace/invitations", couple, workspaceAdmin, async (req, res) => {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const role = req.body.role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["admin", "manager"].includes(role)) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Enter a valid email and choose admin or manager." } });
  if (await WorkspaceStaff.exists({ weddingId: own(res).weddingId, emailNormalized: email, status: "active" })) return res.status(409).json({ error: { code: "ALREADY_MEMBER", message: "This person already has workspace access." } });
  await WorkspaceInvitation.updateMany({ weddingId: own(res).weddingId, emailNormalized: email, acceptedAt: null, revokedAt: null }, { $set: { revokedAt: new Date() } });
  const token = newInvitationToken();
  await WorkspaceInvitation.create({ weddingId: own(res).weddingId, emailNormalized: email, role, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 7 * 86400000), invitedBy: own(res).userId });
  const link = `${requestWebOrigin(req)}/en/team-invite#token=${encodeURIComponent(token)}`;
  await queueEmail(own(res).weddingId, { kind: "workspace_invitation", to: email, locale: "en", payload: { link, role }, dedupeKey: `workspace-invite:${own(res).weddingId}:${email}:${Date.now()}` });
  const emailResult = await processEmailBatch(10, own(res).weddingId, "workspace_invitation");
  await AuditEvent.create({ weddingId: own(res).weddingId, actorId: own(res).userId, action: "workspace_member_invited", resourceType: "workspace_invitation", metadata: { email, role } });
  res.status(202).json({ data: { email, role, emailStatus: emailResult } });
});
router.post("/workspace-access/accept", tokenRateLimit, async (req, res) => {
  if (!config.CLERK_SECRET_KEY) return res.status(503).json({ error: { code: "AUTH_NOT_CONFIGURED", message: "Team sign-in is not configured." } });
  const auth = getAuth(req); if (!auth.userId) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to accept this workspace invitation." } });
  const token = typeof req.body.token === "string" ? req.body.token : "";
  const invite = await WorkspaceInvitation.findOne({ tokenHash: hashToken(token), acceptedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } });
  if (!invite) return res.status(404).json({ error: { code: "INVALID_INVITATION", message: "This team invitation is invalid or expired." } });
  const response = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(auth.userId)}`, { headers: { authorization: `Bearer ${config.CLERK_SECRET_KEY}` } });
  if (!response.ok) return res.status(503).json({ error: { code: "IDENTITY_UNAVAILABLE", message: "Could not verify the signed-in account." } });
  const identity = await response.json() as { email_addresses?: { email_address: string; verification?: { status: string } }[]; first_name?: string; last_name?: string };
  const email = (identity.email_addresses ?? []).find((item) => item.verification?.status === "verified" && item.email_address.toLowerCase() === invite.emailNormalized)?.email_address.toLowerCase();
  if (!email) return res.status(403).json({ error: { code: "INVITED_EMAIL_REQUIRED", message: "Sign in with the verified email address that received this invitation." } });
  const user = await memberProfile(auth.userId);
  if (await WeddingMember.exists({ weddingId: invite.weddingId, userId: user._id, status: "active" })) return res.status(409).json({ error: { code: "ALREADY_PARTNER", message: "This account already has partner access." } });
  if (await WeddingMember.exists({ userId: user._id, status: "active" }) || await WorkspaceStaff.exists({ userId: user._id, status: "active", weddingId: { $ne: invite.weddingId } })) return res.status(409).json({ error: { code: "WORKSPACE_ALREADY_LINKED", message: "This account is already linked to another wedding workspace." } });
  const wedding = await Wedding.findOne({ _id: invite.weddingId, status: "active" });
  if (!wedding) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Wedding workspace not found." } });
  user.email = email; user.name = [identity.first_name, identity.last_name].filter(Boolean).join(" "); await user.save();
  await WorkspaceStaff.updateOne({ weddingId: invite.weddingId, userId: user._id }, { $set: { emailNormalized: email, role: invite.role, status: "active", invitedBy: invite.invitedBy } }, { upsert: true });
  invite.acceptedAt = new Date(); await invite.save();
  await AuditEvent.create({ weddingId: invite.weddingId, actorId: user._id, action: "workspace_invitation_accepted", resourceType: "workspace_staff", resourceId: user._id, metadata: { role: invite.role } });
  res.json({ data: { weddingId: String(invite.weddingId), name: wedding.name, role: invite.role } });
});
router.patch("/workspace/team/:memberId", couple, workspaceAdmin, async (req, res) => {
  if (!["admin", "manager"].includes(req.body.role)) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Choose admin or manager." } });
  const member = await WorkspaceStaff.findOneAndUpdate({ _id: req.params.memberId, weddingId: own(res).weddingId, status: "active" }, { $set: { role: req.body.role } }, { new: true, runValidators: true });
  if (!member) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Staff member not found." } });
  await AuditEvent.create({ weddingId: own(res).weddingId, actorId: own(res).userId, action: "workspace_member_role_changed", resourceType: "workspace_staff", resourceId: member._id, metadata: { role: member.role } });
  res.json({ data: { id: String(member._id), email: member.emailNormalized, role: member.role } });
});
router.delete("/workspace/team/:memberId", couple, workspaceAdmin, async (req, res) => {
  const member = await WorkspaceStaff.findOneAndUpdate({ _id: req.params.memberId, weddingId: own(res).weddingId, status: "active" }, { $set: { status: "revoked" } }, { new: true });
  if (!member) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Staff member not found." } });
  await AuditEvent.create({ weddingId: own(res).weddingId, actorId: own(res).userId, action: "workspace_member_revoked", resourceType: "workspace_staff", resourceId: member._id });
  res.status(204).end();
});

router.get("/wedding", couple, async (_req, res) => {
  const wedding = await Wedding.findById(own(res).weddingId).lean();
  if (!wedding) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Wedding not found." } });
  res.json({ data: { id: wedding._id, name: wedding.name, currency: wedding.currency, defaultLocale: wedding.defaultLocale, overallBudgetMinor: wedding.overallBudgetMinor } });
});
router.patch("/wedding", couple, async (req, res) => {
  const changes: Record<string, unknown> = {};
  for (const key of ["name", "defaultLocale", "overallBudgetMinor"] as const) if (req.body[key] !== undefined) changes[key] = req.body[key];
  if (req.body.currency !== undefined) {
    if (await BudgetItem.exists({ weddingId: own(res).weddingId })) return res.status(409).json({ error: { code: "CURRENCY_LOCKED", message: "Currency cannot be changed after budget entries exist." } });
    changes.currency = String(req.body.currency).toUpperCase();
  }
  const wedding = await Wedding.findByIdAndUpdate(own(res).weddingId, { $set: changes }, { new: true, runValidators: true });
  res.json({ data: wedding });
});

router.get("/dashboard", couple, async (_req, res) => {
  const weddingId = own(res).weddingId;
  const [events, guestCount, pendingPhotos, budget, openTasks, invitations, partnerCount] = await Promise.all([
    Event.find({ weddingId, status: { $ne: "archived" }, startsAt: { $gte: new Date() } }).sort({ startsAt: 1 }).limit(5).lean(),
    Guest.countDocuments({ weddingId, status: "active" }), PhotoSubmission.countDocuments({ weddingId, status: "pending" }),
    BudgetItem.aggregate([{ $match: { weddingId: new mongoose.Types.ObjectId(weddingId), archivedAt: null } }, { $group: { _id: null, planned: { $sum: "$plannedAmountMinor" }, actual: { $sum: "$actualAmountMinor" } } }]),
    Task.countDocuments({ weddingId, status: { $ne: "done" }, archivedAt: null }), EventInvitation.countDocuments({ weddingId, rsvpStatus: "unanswered", status: "invited" }), WeddingMember.countDocuments({ weddingId, status: "active" })
  ]);
  res.json({ data: { events, guestCount, pendingPhotos, openTasks, unansweredInvitations: invitations, partnerCount, budget: budget[0] ?? { planned: 0, actual: 0 } } });
});

router.get("/run-sheet", couple, async (req, res) => {
  const filter: Record<string, unknown> = { weddingId: own(res).weddingId, archivedAt: null };
  if (typeof req.query.eventId === "string") {
    if (!/^[a-f\d]{24}$/i.test(req.query.eventId)) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid event id." } });
    filter.eventId = req.query.eventId;
  }
  const entries = await RunSheetEntry.find(filter).sort({ startsAt: 1 }).populate("vendorId", "name phone email").lean();
  res.json({ data: entries });
});
router.post("/run-sheet", couple, async (req, res) => {
  try {
    const input = runSheetInput.parse(req.body);
    const event = await Event.findOne({ _id: input.eventId, weddingId: own(res).weddingId, status: { $ne: "archived" } });
    if (!event) return res.status(400).json({ error: { code: "INVALID_EVENT", message: "Choose an active event in this wedding." } });
    if (input.vendorId && !await Vendor.exists({ _id: input.vendorId, weddingId: own(res).weddingId, archivedAt: null })) return res.status(400).json({ error: { code: "INVALID_VENDOR", message: "Choose an active vendor in this wedding." } });
    const entry = await RunSheetEntry.create({ ...input, weddingId: own(res).weddingId, status: input.status ?? "upcoming" });
    await entry.populate("vendorId", "name phone email");
    res.status(201).json({ data: entry });
  } catch (error) { errorResponse(res, error); }
});
router.patch("/run-sheet/:entryId", couple, async (req, res) => {
  try {
    const input = runSheetInput.partial().parse(req.body);
    const current = await RunSheetEntry.findOne({ _id: req.params.entryId, weddingId: own(res).weddingId, archivedAt: null }).lean();
    if (!current) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Run sheet item not found." } });
    const eventId = input.eventId ?? String(current.eventId);
    if (input.eventId && !await Event.exists({ _id: eventId, weddingId: own(res).weddingId, status: { $ne: "archived" } })) return res.status(400).json({ error: { code: "INVALID_EVENT", message: "Choose an active event in this wedding." } });
    if (input.vendorId && !await Vendor.exists({ _id: input.vendorId, weddingId: own(res).weddingId, archivedAt: null })) return res.status(400).json({ error: { code: "INVALID_VENDOR", message: "Choose an active vendor in this wedding." } });
    const startsAt = input.startsAt ?? current.startsAt;
    const endsAt = input.endsAt === undefined ? current.endsAt : input.endsAt;
    if (endsAt && endsAt < startsAt) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "End time must be after the start time." } });
    const entry = await RunSheetEntry.findOneAndUpdate(
      { _id: req.params.entryId, weddingId: own(res).weddingId, archivedAt: null },
      { $set: input }, { new: true, runValidators: true }
    ).populate("vendorId", "name phone email");
    res.json({ data: entry });
  } catch (error) { errorResponse(res, error); }
});
router.delete("/run-sheet/:entryId", couple, async (req, res) => {
  const entry = await RunSheetEntry.findOneAndUpdate({ _id: req.params.entryId, weddingId: own(res).weddingId, archivedAt: null }, { $set: { archivedAt: new Date() } });
  if (!entry) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Run sheet item not found." } });
  res.status(204).end();
});

router.get("/events", couple, async (_req, res) => res.json({ data: await Event.find({ weddingId: own(res).weddingId, status: { $ne: "archived" } }).sort({ startsAt: 1 }).lean() }));
router.post("/events", couple, async (req, res) => {
  try { const input = createEventSchema.parse(req.body); const event = await Event.create({ ...input, weddingId: own(res).weddingId }); res.status(201).json({ data: event }); }
  catch (error) { errorResponse(res, error); }
});
router.patch("/events/:eventId", couple, async (req, res) => {
  try {
    const old = await Event.findOne({ _id: req.params.eventId, weddingId: own(res).weddingId });
    if (!old) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } });
    const input = createEventSchema.partial().parse(req.body);
    const previous = old.toObject();
    Object.assign(old, input);
    const changedKeys = Object.keys(input).filter((key) => JSON.stringify((previous as Record<string, unknown>)[key]) !== JSON.stringify((input as Record<string, unknown>)[key]));
    const eligible = changedKeys.filter((key) => key !== "dressCode");
    let guests: any[] = [];
    if (eligible.length) {
      const eventInvites = await EventInvitation.find({ eventId: old._id, weddingId: own(res).weddingId, status: "invited" }).lean();
      const guestIds = eventInvites.map((invite: any) => invite.guestId);
      guests = await Guest.find({ _id: { $in: guestIds }, email: { $exists: true, $ne: "" }, status: "active" }).lean();
    }
    const session = await mongoose.startSession();
    try { await session.withTransaction(async () => { await old.save({ session }); const version = old.updatedAt?.getTime() ?? Date.now(); for (const person of guests) { const access = await createAdditionalAccessLink(own(res).weddingId, person.id, session, requestWebOrigin(req)); await queueEmail(own(res).weddingId, { kind: "event_update", to: person.email!, locale: person.preferredLocale, payload: { eventName: old.name, link: access.link }, dedupeKey: `event-update:${old.id}:${version}:${person.id}` }, session); } }); }
    finally { await session.endSession(); }
    res.json({ data: old });
  } catch (error) { errorResponse(res, error); }
});
router.delete("/events/:eventId", couple, async (req, res) => {
  const event = await Event.findOneAndUpdate({ _id: req.params.eventId, weddingId: own(res).weddingId }, { $set: { status: "archived" } }, { new: true });
  if (!event) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } });
  res.status(204).end();
});
router.patch("/events/:eventId/rsvp-policy", couple, async (req, res) => {
  const event = await Event.findOne({ _id: req.params.eventId, weddingId: own(res).weddingId });
  if (!event) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } });
  if (req.body.reopen === true) event.rsvpReopenedAt = new Date();
  if (req.body.reopen === false) event.rsvpReopenedAt = null;
  if (req.body.rsvpDeadline !== undefined) event.rsvpDeadline = req.body.rsvpDeadline ? new Date(req.body.rsvpDeadline) : null;
  await event.save(); res.json({ data: { id: event.id, rsvpDeadline: event.rsvpDeadline, reopened: Boolean(event.rsvpReopenedAt) } });
});
router.get("/events/:eventId/invitations", couple, async (req, res) => {
  const list = await EventInvitation.find({ eventId: req.params.eventId, weddingId: own(res).weddingId, status: "invited" }).populate("guestId", "name email group").lean();
  res.json({ data: list });
});
router.put("/events/:eventId/invitations", couple, async (req, res) => {
  const event = await Event.findOne({ _id: req.params.eventId, weddingId: own(res).weddingId });
  if (!event) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } });
  const guestIds = Array.isArray(req.body.guestIds) ? [...new Set(req.body.guestIds.map(String))] : null;
  if (!guestIds) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "guestIds must be an array." } });
  const guests = await Guest.find({ _id: { $in: guestIds }, weddingId: own(res).weddingId, status: "active" });
  if (guests.length !== guestIds.length) return res.status(400).json({ error: { code: "INVALID_GUEST", message: "One or more guests are unavailable." } });
  const previousInvites = await EventInvitation.find({ weddingId: own(res).weddingId, eventId: event.id, status: "invited" }).select("guestId").lean();
  const previousGuestIds = new Set(previousInvites.map((item: any) => String(item.guestId)));
  await EventInvitation.updateMany({ weddingId: own(res).weddingId, eventId: event.id, guestId: { $nin: guestIds } }, { $set: { status: "revoked" } });
  const links: Array<{ guestId: string; link: string }> = [];
  for (const person of guests) {
    const wasInvited = previousGuestIds.has(person.id);
    await EventInvitation.updateOne({ weddingId: own(res).weddingId, eventId: event.id, guestId: person._id }, { $set: wasInvited ? { status: "invited" } : { status: "invited", rsvpStatus: "unanswered", plusOne: null, respondedAt: null } }, { upsert: true });
    const access = await createAdditionalAccessLink(own(res).weddingId, person.id, undefined, requestWebOrigin(req)); links.push({ guestId: person.id, link: access.link });
    if (person.email) await queueEmail(own(res).weddingId, { kind: "invitation", to: person.email, locale: person.preferredLocale, payload: { eventName: event.name, link: access.link }, dedupeKey: `invite:${event.id}:${person.id}:${Date.now()}` });
  }
  const emailStatus = await processEmailBatch(Math.max(10, guestIds.length), own(res).weddingId, "invitation");
  res.json({ data: { invited: guestIds.length, links, emailStatus } });
});

router.get("/guests", couple, async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1)); const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 25)));
  const search = String(req.query.search ?? ""); const filter = { weddingId: own(res).weddingId, status: "active", ...(search ? { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } } : {}) };
  const [data, total] = await Promise.all([Guest.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(), Guest.countDocuments(filter)]);
  res.json({ data, page: { page, limit, total } });
});
router.post("/guests", couple, async (req, res) => { try { const input = guestSchema.parse(req.body); const guestDoc = await Guest.create({ ...input, emailNormalized: input.email?.toLowerCase(), weddingId: own(res).weddingId }); res.status(201).json({ data: guestDoc }); } catch (error) { errorResponse(res, error); } });
router.patch("/guests/:guestId", couple, async (req, res) => { try { const input = guestSchema.partial().parse(req.body); const update = { ...input, ...(input.email ? { emailNormalized: input.email.toLowerCase() } : {}) }; const person = await Guest.findOneAndUpdate({ _id: req.params.guestId, weddingId: own(res).weddingId }, { $set: update }, { new: true, runValidators: true }); person ? res.json({ data: person }) : res.status(404).json({ error: { code: "NOT_FOUND", message: "Guest not found." } }); } catch (error) { errorResponse(res, error); } });
router.delete("/guests/:guestId", couple, async (req, res) => { await Guest.updateOne({ _id: req.params.guestId, weddingId: own(res).weddingId }, { $set: { status: "archived" } }); await EventInvitation.updateMany({ weddingId: own(res).weddingId, guestId: req.params.guestId }, { $set: { status: "revoked" } }); await GuestAccessToken.updateMany({ weddingId: own(res).weddingId, guestId: req.params.guestId, revokedAt: null }, { $set: { revokedAt: new Date() } }); res.status(204).end(); });
router.post("/guests/:guestId/invitation-link", couple, async (req, res) => { const person = await Guest.findOne({ _id: req.params.guestId, weddingId: own(res).weddingId, status: "active" }); if (!person) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Guest not found." } }); if (!await EventInvitation.exists({ weddingId: own(res).weddingId, guestId: person._id, status: "invited" })) return res.status(409).json({ error: { code: "NO_ACTIVE_INVITATION", message: "Invite this guest to an event before creating a link." } }); const access = await issueAccessLink(own(res).weddingId, person.id, requestWebOrigin(req)); await AuditEvent.create({ weddingId: own(res).weddingId, actorId: own(res).userId, action: "guest_link_rotated", resourceType: "guest", resourceId: person._id }); res.json({ data: { link: access.link } }); });

router.get("/budget/summary", couple, async (_req, res) => { const wedding = await Wedding.findById(own(res).weddingId).lean(); const sums = await BudgetItem.aggregate([{ $match: { weddingId: new mongoose.Types.ObjectId(own(res).weddingId), archivedAt: null } }, { $group: { _id: "$category", planned: { $sum: "$plannedAmountMinor" }, actual: { $sum: "$actualAmountMinor" } } }]); res.json({ data: { currency: wedding?.currency ?? config.DEFAULT_CURRENCY, categories: sums, planned: sums.reduce((n: number, x: any) => n + x.planned, 0), actual: sums.reduce((n: number, x: any) => n + x.actual, 0), overallBudgetMinor: wedding?.overallBudgetMinor ?? null } }); });
router.get("/budget/items", couple, async (_req, res) => res.json({ data: await BudgetItem.find({ weddingId: own(res).weddingId, archivedAt: null }).sort({ createdAt: -1 }).lean() }));
router.post("/budget/items", couple, async (req, res) => { try { const item = await BudgetItem.create({ ...budgetItemSchema.parse(req.body), weddingId: own(res).weddingId }); res.status(201).json({ data: item }); } catch (error) { errorResponse(res, error); } });
router.patch("/budget/items/:itemId", couple, async (req, res) => { try { const item = await BudgetItem.findOneAndUpdate({ _id: req.params.itemId, weddingId: own(res).weddingId }, { $set: budgetItemSchema.partial().parse(req.body) }, { new: true, runValidators: true }); item ? res.json({ data: item }) : res.status(404).json({ error: { code: "NOT_FOUND", message: "Budget item not found." } }); } catch (error) { errorResponse(res, error); } });
router.delete("/budget/items/:itemId", couple, async (req, res) => { await BudgetItem.updateOne({ _id: req.params.itemId, weddingId: own(res).weddingId }, { $set: { archivedAt: new Date() } }); res.status(204).end(); });

router.get("/tasks", couple, async (_req, res) => res.json({ data: await Task.find({ weddingId: own(res).weddingId, archivedAt: null }).sort({ dueAt: 1 }).lean() }));
router.post("/tasks", couple, async (req, res) => { try { const task = await Task.create({ ...taskSchema.parse(req.body), weddingId: own(res).weddingId }); res.status(201).json({ data: task }); } catch (error) { errorResponse(res, error); } });
router.patch("/tasks/:taskId", couple, async (req, res) => { try { const task = await Task.findOneAndUpdate({ _id: req.params.taskId, weddingId: own(res).weddingId }, { $set: taskSchema.partial().parse(req.body) }, { new: true, runValidators: true }); task ? res.json({ data: task }) : res.status(404).json({ error: { code: "NOT_FOUND", message: "Task not found." } }); } catch (error) { errorResponse(res, error); } });
router.delete("/tasks/:taskId", couple, async (req, res) => { await Task.updateOne({ _id: req.params.taskId, weddingId: own(res).weddingId }, { $set: { archivedAt: new Date() } }); res.status(204).end(); });
router.get("/vendors", couple, async (_req, res) => res.json({ data: await Vendor.find({ weddingId: own(res).weddingId, archivedAt: null }).sort({ name: 1 }).lean() }));
router.post("/vendors", couple, async (req, res) => { try { const vendor = await Vendor.create({ ...vendorSchema.parse(req.body), weddingId: own(res).weddingId }); res.status(201).json({ data: vendor }); } catch (error) { errorResponse(res, error); } });
router.patch("/vendors/:vendorId", couple, async (req, res) => { try { const vendor = await Vendor.findOneAndUpdate({ _id: req.params.vendorId, weddingId: own(res).weddingId }, { $set: vendorSchema.partial().parse(req.body) }, { new: true, runValidators: true }); vendor ? res.json({ data: vendor }) : res.status(404).json({ error: { code: "NOT_FOUND", message: "Vendor not found." } }); } catch (error) { errorResponse(res, error); } });
router.delete("/vendors/:vendorId", couple, async (req, res) => { await Vendor.updateOne({ _id: req.params.vendorId, weddingId: own(res).weddingId }, { $set: { archivedAt: new Date() } }); res.status(204).end(); });

// Guest invitation redemption. Do not auto-redeem on GET so link scanners cannot establish a session.
router.post("/guest-access/redeem", tokenRateLimit, async (req, res) => {
  if (!isAllowedWebOrigin(req.header("origin"))) return res.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed." } });
  const token = typeof req.body.token === "string" ? req.body.token : "";
  if (!token || token.length > 200) return res.status(400).json({ error: { code: "INVALID_INVITATION", message: "This invitation link is invalid or expired." } });
  const access = await GuestAccessToken.findOne({ tokenHash: hashToken(token), revokedAt: null }).lean();
  if (!access || (access.expiresAt && access.expiresAt < new Date())) return res.status(404).json({ error: { code: "INVALID_INVITATION", message: "This invitation link is invalid or expired." } });
  const active = await EventInvitation.exists({ weddingId: access.weddingId, guestId: access.guestId, status: "invited" });
  if (!active) return res.status(404).json({ error: { code: "INVALID_INVITATION", message: "This invitation link is invalid or expired." } });
  const session = await createGuestSession(String(access.guestId), String(access.weddingId), String(access._id));
  await GuestAccessToken.updateOne({ _id: access._id }, { $set: { lastRedeemedAt: new Date() } }); setGuestCookie(res, session);
  res.json({ data: { ok: true } });
});
router.delete("/guest-access/session", (_req, res) => { res.clearCookie(config.GUEST_SESSION_COOKIE, { httpOnly: true, secure: config.NODE_ENV === "production", sameSite: "lax", path: "/" }); res.status(204).end(); });
router.patch("/guest/preferences", guest, async (req, res) => { if (!["en", "hi"].includes(req.body.preferredLocale)) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Choose English or Hindi." } }); await Guest.updateOne({ _id: guestOwn(res).guestId, weddingId: guestOwn(res).weddingId }, { $set: { preferredLocale: req.body.preferredLocale } }); res.json({ data: { preferredLocale: req.body.preferredLocale } }); });
router.get("/guest/events", guest, async (_req, res) => { const ids = await EventInvitation.find({ weddingId: guestOwn(res).weddingId, guestId: guestOwn(res).guestId, status: "invited" }).distinct("eventId"); const events = await Event.find({ _id: { $in: ids }, status: { $ne: "archived" } }).select("name startsAt endsAt timeZone venueName address directionsUrl details dressCode viewingInstructions youtubeUrl rsvpDeadline rsvpReopenedAt").sort({ startsAt: 1 }).lean(); const rsvps = await EventInvitation.find({ guestId: guestOwn(res).guestId, eventId: { $in: ids }, status: "invited" }).lean(); res.json({ data: events.map((event: any) => ({ ...event, rsvp: rsvps.find((r: any) => String(r.eventId) === String(event._id)) })) }); });
router.get("/guest/events/:eventId", guest, async (req, res) => { const invite = await EventInvitation.findOne({ weddingId: guestOwn(res).weddingId, guestId: guestOwn(res).guestId, eventId: req.params.eventId, status: "invited" }).lean(); if (!invite) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } }); const event = await Event.findOne({ _id: req.params.eventId, weddingId: guestOwn(res).weddingId, status: { $ne: "archived" } }).select("name startsAt endsAt timeZone venueName address directionsUrl details dressCode viewingInstructions youtubeUrl rsvpDeadline rsvpReopenedAt").lean(); if (!event) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } }); res.json({ data: { ...event, youtubeUrl: event.youtubeUrl || undefined, rsvp: invite } }); });
router.put("/guest/events/:eventId/rsvp", guestWriteRateLimit, guest, async (req, res) => {
  try {
    const input = rsvpSchema.parse(req.body);
    const event = await Event.findOne({ _id: req.params.eventId, weddingId: guestOwn(res).weddingId });
    if (!event) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } });
    const invited = await EventInvitation.findOne({ weddingId: guestOwn(res).weddingId, eventId: event.id, guestId: guestOwn(res).guestId, status: "invited" });
    if (!invited) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invitation not found." } });
    const deadline = event.rsvpDeadline ?? event.startsAt;
    if (Date.now() >= deadline.getTime() && !event.rsvpReopenedAt) return res.status(409).json({ error: { code: "RSVP_LOCKED", message: "Responses are closed for this event." } });
    invited.rsvpStatus = input.status; invited.plusOne = input.status === "attending" ? input.plusOne : input.status === "not_attending" ? false : null; invited.respondedAt = input.status === "unanswered" ? null : new Date(); await invited.save();
    res.json({ data: { eventId: event.id, status: invited.rsvpStatus, plusOne: invited.plusOne, respondedAt: invited.respondedAt } });
  } catch (error) { errorResponse(res, error); }
});

router.post("/guest/events/:eventId/photo-upload-authorizations", guestWriteRateLimit, guest, async (req, res) => { const invited = await EventInvitation.exists({ weddingId: guestOwn(res).weddingId, guestId: guestOwn(res).guestId, eventId: req.params.eventId, status: "invited" }); if (!invited) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } }); try { res.json({ data: uploadAuthorization(guestOwn(res).weddingId, guestOwn(res).guestId) }); } catch (error) { res.status(503).json({ error: { code: "PHOTO_STORAGE_NOT_CONFIGURED", message: error instanceof Error ? error.message : "Photo storage unavailable." } }); } });
router.post("/guest/photo-submissions", guestWriteRateLimit, guest, async (req, res) => { try { const eventId = req.body.eventId ? String(req.body.eventId) : undefined; if (eventId && !await EventInvitation.exists({ weddingId: guestOwn(res).weddingId, guestId: guestOwn(res).guestId, eventId, status: "invited" })) return res.status(403).json({ error: { code: "FORBIDDEN", message: "You are not invited to that event." } }); const asset = await verifyAsset(String(req.body.publicId ?? ""), `weddings/${guestOwn(res).weddingId}/pending`, String(guestOwn(res).guestId)); const photo = await PhotoSubmission.create({ weddingId: guestOwn(res).weddingId, guestId: guestOwn(res).guestId, eventId, cloudinaryPublicId: asset.publicId, format: asset.format, status: "pending" }); res.status(201).json({ data: { id: photo.id, status: photo.status } }); } catch (error) { errorResponse(res, error); } });
router.post("/workspace/photo-upload-authorizations", couple, guestWriteRateLimit, async (req, res) => { const eventId = req.body.eventId ? String(req.body.eventId) : undefined; if (eventId && (!mongoose.isValidObjectId(eventId) || !await Event.exists({ _id: eventId, weddingId: own(res).weddingId, status: { $ne: "archived" } }))) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } }); try { res.json({ data: uploadAuthorization(own(res).weddingId, own(res).userId) }); } catch (error) { res.status(503).json({ error: { code: "PHOTO_STORAGE_NOT_CONFIGURED", message: error instanceof Error ? error.message : "Photo storage unavailable." } }); } });
router.post("/workspace/photo-submissions", couple, guestWriteRateLimit, async (req, res) => { try { const eventId = req.body.eventId ? String(req.body.eventId) : undefined; if (eventId && (!mongoose.isValidObjectId(eventId) || !await Event.exists({ _id: eventId, weddingId: own(res).weddingId, status: { $ne: "archived" } }))) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Event not found." } }); const asset = await verifyAsset(String(req.body.publicId ?? ""), `weddings/${own(res).weddingId}/pending`, own(res).userId); const photo = await PhotoSubmission.create({ weddingId: own(res).weddingId, eventId, guestId: null, uploadedByUserId: new mongoose.Types.ObjectId(own(res).userId), cloudinaryPublicId: asset.publicId, format: asset.format, status: "pending" }); await AuditEvent.create({ weddingId: own(res).weddingId, actorId: own(res).userId, action: "photo_submitted_by_workspace_member", resourceType: "photo", resourceId: photo._id }); res.status(201).json({ data: { id: photo.id, status: photo.status } }); } catch (error) { errorResponse(res, error); } });
router.get("/guest/photo-gallery", guest, async (req, res) => {
  const anyInvite = await EventInvitation.exists({ weddingId: guestOwn(res).weddingId, guestId: guestOwn(res).guestId, status: "invited" });
  if (!anyInvite) return res.status(403).json({ error: { code: "FORBIDDEN", message: "An active event invitation is required." } });
  const page = Math.max(1, Number(req.query.page ?? 1)); const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30)));
  const filter = { weddingId: guestOwn(res).weddingId, status: "approved" };
  const [photos,total] = await Promise.all([PhotoSubmission.find(filter).sort({ uploadedAt: -1, _id: -1 }).skip((page-1)*limit).limit(limit).lean(),PhotoSubmission.countDocuments(filter)]);
  res.json({ data: photos.map((photo: any) => ({ id: photo._id, eventId: photo.eventId, url: approvedPhotoUrl(photo.cloudinaryPublicId), uploadedAt: photo.uploadedAt })), page: { page, limit, total } });
});
router.get("/photo-submissions", couple, async (req, res) => {
  const requestedStatus = String(req.query.status ?? "pending");
  const status = ["all", "pending", "approved", "rejected", "removed"].includes(requestedStatus) ? requestedStatus : "pending";
  const page = Math.max(1, Number(req.query.page ?? 1)); const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30)));
  const filter = status === "all" ? { weddingId: own(res).weddingId, status: { $in: ["pending", "approved", "rejected"] } } : { weddingId: own(res).weddingId, status };
  const [photos,total] = await Promise.all([PhotoSubmission.find(filter).sort({ uploadedAt: -1, _id: -1 }).skip((page-1)*limit).limit(limit).lean(),PhotoSubmission.countDocuments(filter)]);
  res.json({ data: photos.map((photo: any) => ({ ...photo, previewUrl: approvedPhotoUrl(photo.cloudinaryPublicId) })), page: { page, limit, total } });
});
router.post("/photo-submissions/:photoId/:action", couple, async (req, res) => { const photo = await PhotoSubmission.findOne({ _id: req.params.photoId, weddingId: own(res).weddingId }); if (!photo) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Photo not found." } }); const action = req.params.action; if (!["approve", "reject", "remove"].includes(action)) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Action not found." } }); const allowed = (action === "approve" && photo.status === "pending") || (action === "reject" && photo.status === "pending") || (action === "remove" && photo.status === "approved"); if (!allowed) return res.status(409).json({ error: { code: "INVALID_STATE", message: "This photo cannot make that status change." } }); photo.status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "removed"; photo.reviewedBy = new mongoose.Types.ObjectId(own(res).userId); photo.reviewedAt = new Date(); await photo.save(); await AuditEvent.create({ weddingId: own(res).weddingId, actorId: own(res).userId, action: `photo_${action}`, resourceType: "photo", resourceId: photo._id }); if (action === "remove") await destroyAsset(photo.cloudinaryPublicId); res.json({ data: { id: photo.id, status: photo.status } }); });

router.post("/jobs/process-email-outbox", async (req, res) => { if (!config.CRON_SECRET || req.header("authorization") !== `Bearer ${config.CRON_SECRET}`) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Invalid job credential." } }); const { processEmailBatch } = await import("./services/email.js"); res.json({ data: await processEmailBatch() }); });

app.use("/api/v1", router);
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => { console.error(err instanceof Error ? err.message : "Unhandled error"); res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } }); });

export default app;

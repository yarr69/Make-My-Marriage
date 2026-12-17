import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { NextFunction, Request, Response } from "express";
import { getAuth } from "@clerk/express";
import { config, isAllowedWebOrigin } from "./config.js";
import { GuestAccessToken, User, Wedding, WeddingMember, WorkspaceStaff } from "./models.js";

export type CoupleScope = { userId: string; weddingId: string; role: "partner" | "admin" | "manager" };
export type GuestScope = { guestId: string; weddingId: string; accessTokenId: string };
declare global {
  namespace Express {
    interface Locals { couple?: CoupleScope; guest?: GuestScope }
  }
}

const guestSecret = new TextEncoder().encode(config.GUEST_SESSION_SECRET);
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function requireCouple(req: Request, res: Response, next: NextFunction) {
  try {
    if (!process.env.CLERK_SECRET_KEY) return res.status(503).json({ error: { code: "AUTH_NOT_CONFIGURED", message: "Couple sign-in is not configured." } });
    const auth = getAuth(req);
    if (!auth.userId) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
    const user = await User.findOne({ authSubject: auth.userId }).lean();
    if (!user) return res.status(403).json({ error: { code: "WEDDING_MEMBERSHIP_REQUIRED", message: "No wedding workspace is linked to this account." } });
    const member = await WeddingMember.findOne({ userId: user._id, status: "active" }).lean();
    const staff = member ? null : await WorkspaceStaff.findOne({ userId: user._id, status: "active" }).lean();
    const membership = member ?? staff;
    if (!membership) return res.status(403).json({ error: { code: "WEDDING_MEMBERSHIP_REQUIRED", message: "No wedding workspace is linked to this account." } });
    const wedding = await Wedding.exists({ _id: membership.weddingId, status: "active" });
    if (!wedding) return res.status(403).json({ error: { code: "WORKSPACE_UNAVAILABLE", message: "This wedding workspace is no longer available." } });
    res.locals.couple = { userId: String(user._id), weddingId: String(membership.weddingId), role: member ? "partner" : staff?.role ?? "manager" };
    next();
  } catch (error) { next(error); }
}

export async function createGuestSession(guestId: string, weddingId: string, accessTokenId: string) {
  return new SignJWT({ guestId, weddingId, accessTokenId, scope: "guest" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(guestSecret);
}

export async function requireGuest(req: Request, res: Response, next: NextFunction) {
  try {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !isAllowedWebOrigin(req.header("origin"))) return res.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed." } });
    const token = req.cookies?.[config.GUEST_SESSION_COOKIE] as string | undefined;
    if (!token) return res.status(401).json({ error: { code: "GUEST_SESSION_REQUIRED", message: "Open your invitation link to continue." } });
    const { payload } = await jwtVerify(token, guestSecret);
    const { guestId, weddingId, accessTokenId } = payload as Record<string, string>;
    if (!guestId || !weddingId || !accessTokenId || payload.scope !== "guest") throw new Error("Invalid guest scope");
    const accessToken = await GuestAccessToken.findOne({ _id: accessTokenId, guestId, weddingId, revokedAt: null }).lean();
    if (!accessToken || (accessToken.expiresAt && accessToken.expiresAt < new Date())) return res.status(401).json({ error: { code: "INVITATION_REVOKED", message: "This invitation is no longer available." } });
    res.locals.guest = { guestId, weddingId, accessTokenId };
    next();
  } catch { return res.status(401).json({ error: { code: "GUEST_SESSION_INVALID", message: "Open your invitation link to continue." } }); }
}

export function newInvitationToken() { return randomBytes(32).toString("base64url"); }
export function setGuestCookie(res: Response, token: string) {
  res.cookie(config.GUEST_SESSION_COOKIE, token, { httpOnly: true, secure: config.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 24 * 60 * 60 * 1000 });
}

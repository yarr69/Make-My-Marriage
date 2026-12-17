import mongoose, { Schema, model } from "mongoose";

const { models } = mongoose;

const options = { timestamps: true, strict: "throw" as const, versionKey: "version" };
const localized = { en: { type: String, default: "" }, hi: { type: String, default: "" } };

const weddingSchema = new Schema({ name: { type: String, required: true }, slug: String, defaultLocale: { type: String, enum: ["en", "hi"], default: "en" }, currency: { type: String, default: "INR", uppercase: true }, overallBudgetMinor: Number, status: { type: String, enum: ["active", "archived"], default: "active" } }, options);
const userSchema = new Schema({ authProvider: { type: String, default: "clerk" }, authSubject: { type: String, required: true, unique: true }, email: String, name: String, preferredLocale: { type: String, enum: ["en", "hi"], default: "en" }, status: { type: String, default: "active" } }, options);
const memberSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, partnerNumber: { type: Number, enum: [1, 2], required: true }, role: { type: String, enum: ["partner"], default: "partner" }, status: { type: String, enum: ["invited", "active", "revoked"], default: "active" } }, options);
memberSchema.index({ weddingId: 1, userId: 1 }, { unique: true });
memberSchema.index({ weddingId: 1, partnerNumber: 1 }, { unique: true });
memberSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { status: "active" } });
const eventSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, name: { type: String, required: true }, startsAt: { type: Date, required: true }, endsAt: Date, timeZone: { type: String, default: "Asia/Kolkata" }, venueName: String, address: String, directionsUrl: String, details: localized, dressCode: localized, viewingInstructions: localized, youtubeUrl: String, rsvpDeadline: Date, rsvpReopenedAt: Date, status: { type: String, enum: ["planned", "cancelled", "completed", "archived"], default: "planned" } }, options);
eventSchema.index({ weddingId:  1, startsAt: 1 });
const guestSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, name: { type: String, required: true }, email: String, emailNormalized: String, group: String, notes: String, preferredLocale: { type: String, enum: ["en", "hi"], default: "en" }, status: { type: String, enum: ["active", "archived"], default: "active" } }, options);
guestSchema.index({ weddingId: 1, emailNormalized: 1 });
const invitationSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, eventId: { type: Schema.Types.ObjectId, required: true }, guestId: { type: Schema.Types.ObjectId, required: true }, status: { type: String, enum: ["invited", "revoked"], default: "invited" }, sentAt: Date, rsvpStatus: { type: String, enum: ["unanswered", "attending", "not_attending"], default: "unanswered" }, plusOne: { type: Boolean, default: null }, respondedAt: Date, reminderCount: { type: Number, default: 0 } }, options);
invitationSchema.index({ weddingId: 1, eventId: 1, guestId: 1 }, { unique: true });
invitationSchema.index({ weddingId: 1, eventId: 1, rsvpStatus: 1 });
const accessTokenSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, guestId: { type: Schema.Types.ObjectId, required: true, index: true }, tokenHash: { type: String, required: true, unique: true }, expiresAt: Date, revokedAt: Date, lastRedeemedAt: Date }, options);
const partnerInviteSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, partnerNumber: { type: Number, enum: [2], default: 2 }, emailNormalized: { type: String, required: true }, tokenHash: { type: String, required: true, unique: true }, expiresAt: { type: Date, required: true }, acceptedAt: Date, revokedAt: Date }, options);
const workspaceStaffSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, userId: { type: Schema.Types.ObjectId, required: true }, emailNormalized: { type: String, required: true }, role: { type: String, enum: ["admin", "manager"], required: true }, status: { type: String, enum: ["active", "revoked"], default: "active" }, invitedBy: Schema.Types.ObjectId }, options);
workspaceStaffSchema.index({ weddingId: 1, userId: 1 }, { unique: true });
workspaceStaffSchema.index({ weddingId: 1, emailNormalized: 1 });
workspaceStaffSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { status: "active" } });
const workspaceInviteSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, emailNormalized: { type: String, required: true }, role: { type: String, enum: ["admin", "manager"], required: true }, tokenHash: { type: String, required: true, unique: true }, expiresAt: { type: Date, required: true }, acceptedAt: Date, revokedAt: Date, invitedBy: Schema.Types.ObjectId }, options);
workspaceInviteSchema.index({ weddingId: 1, emailNormalized: 1, acceptedAt: 1, revokedAt: 1 });
const budgetSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, description: { type: String, required: true }, category: { type: String, required: true }, plannedAmountMinor: { type: Number, required: true, min: 0 }, actualAmountMinor: { type: Number, default: null, min: 0 }, vendorId: Schema.Types.ObjectId, notes: String, archivedAt: Date }, options);
const vendorSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, name: { type: String, required: true }, category: String, email: String, phone: String, notes: String, archivedAt: Date }, options);
const taskSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, title: { type: String, required: true }, dueAt: Date, status: { type: String, enum: ["open", "in_progress", "done"], default: "open" }, notes: String, assigneeUserId: Schema.Types.ObjectId, archivedAt: Date }, options);
const runSheetEntrySchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, eventId: { type: Schema.Types.ObjectId, required: true, index: true }, title: { type: String, required: true }, startsAt: { type: Date, required: true }, endsAt: Date, location: String, lead: String, vendorId: { type: Schema.Types.ObjectId, ref: "Vendor" }, notes: String, status: { type: String, enum: ["upcoming", "in_progress", "done"], default: "upcoming" }, archivedAt: Date }, options);
runSheetEntrySchema.index({ weddingId: 1, eventId: 1, startsAt: 1 });
const photoSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, eventId: Schema.Types.ObjectId, guestId: { type: Schema.Types.ObjectId, default: null }, uploadedByUserId: Schema.Types.ObjectId, cloudinaryPublicId: { type: String, required: true }, format: String, status: { type: String, enum: ["pending", "approved", "rejected", "removed"], default: "pending" }, uploadedAt: { type: Date, default: Date.now }, reviewedBy: Schema.Types.ObjectId, reviewedAt: Date }, options);
photoSchema.index({ weddingId: 1, status: 1, uploadedAt: -1 });
const outboxSchema = new Schema({ weddingId: { type: Schema.Types.ObjectId, required: true, index: true }, kind: { type: String, enum: ["invitation", "event_update", "rsvp_reminder", "partner_invitation", "workspace_invitation"], required: true }, to: { type: String, required: true }, locale: { type: String, enum: ["en", "hi"], default: "en" }, payload: { type: Schema.Types.Mixed, default: {} }, dedupeKey: { type: String, required: true, unique: true }, status: { type: String, enum: ["queued", "processing", "sent", "dead"], default: "queued" }, attempts: { type: Number, default: 0 }, nextAttemptAt: { type: Date, default: Date.now }, lastError: String }, options);
const emailEventSchema = new Schema({ weddingId: Schema.Types.ObjectId, outboxId: Schema.Types.ObjectId, kind: String, providerMessageId: String, status: String, createdAt: { type: Date, default: Date.now }, error: String }, { versionKey: false });
const auditSchema = new Schema({ weddingId: Schema.Types.ObjectId, actorId: Schema.Types.ObjectId, action: { type: String, required: true }, resourceType: String, resourceId: Schema.Types.ObjectId, metadata: Schema.Types.Mixed }, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });

export const Wedding: any = models.Wedding ?? model("Wedding", weddingSchema);
export const User: any = models.User ?? model("User", userSchema);
export const WeddingMember: any = models.WeddingMember ?? model("WeddingMember", memberSchema);
export const Event: any = models.Event ?? model("Event", eventSchema);
export const Guest: any = models.Guest ?? model("Guest", guestSchema);
export const EventInvitation: any = models.EventInvitation ?? model("EventInvitation", invitationSchema);
export const GuestAccessToken: any = models.GuestAccessToken ?? model("GuestAccessToken", accessTokenSchema);
export const PartnerInvitation: any = models.PartnerInvitation ?? model("PartnerInvitation", partnerInviteSchema);
export const WorkspaceStaff: any = models.WorkspaceStaff ?? model("WorkspaceStaff", workspaceStaffSchema);
export const WorkspaceInvitation: any = models.WorkspaceInvitation ?? model("WorkspaceInvitation", workspaceInviteSchema);
export const BudgetItem: any = models.BudgetItem ?? model("BudgetItem", budgetSchema);
export const Vendor: any = models.Vendor ?? model("Vendor", vendorSchema);
export const Task: any = models.Task ?? model("Task", taskSchema);
export const RunSheetEntry: any = models.RunSheetEntry ?? model("RunSheetEntry", runSheetEntrySchema);
export const PhotoSubmission: any = models.PhotoSubmission ?? model("PhotoSubmission", photoSchema);
export const EmailOutbox: any = models.EmailOutbox ?? model("EmailOutbox", outboxSchema);
export const EmailEvent: any = models.EmailEvent ?? model("EmailEvent", emailEventSchema);
export const AuditEvent: any = models.AuditEvent ?? model("AuditEvent", auditSchema);

let connectionPromise: Promise<typeof mongoose> | undefined;

export async function connectDatabase(uri: string) {
  if (mongoose.connection.readyState === 1) return;
  if (mongoose.connection.readyState !== 2 || !connectionPromise) {
    connectionPromise = mongoose.connect(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 5000 }).catch((error: unknown) => {
      connectionPromise = undefined;
      throw error;
    });
  }
  await connectionPromise;
}

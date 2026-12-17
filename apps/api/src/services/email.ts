import nodemailer from "nodemailer";
import { config } from "../config.js";
import { EmailEvent, EmailOutbox, Event, EventInvitation, Guest, GuestAccessToken } from "../models.js";
import { hashToken, newInvitationToken } from "../auth.js";
import { config as appConfig } from "../config.js";
import type { ClientSession } from "mongoose";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const mailer = config.GMAIL_USER && config.GMAIL_APP_PASSWORD
  ? nodemailer.createTransport({ service: "gmail", auth: { user: config.GMAIL_USER, pass: config.GMAIL_APP_PASSWORD.replace(/\s/g, "") } })
  : null;
type MailJob = { kind: string; to: string; locale?: "en" | "hi"; payload: Record<string, unknown>; dedupeKey: string };
const payloadKey = createHash("sha256").update(appConfig.EMAIL_PAYLOAD_ENCRYPTION_KEY ?? appConfig.GUEST_SESSION_SECRET ?? "").digest();
function encryptLink(link: string) { const iv=randomBytes(12); const cipher=createCipheriv("aes-256-gcm",payloadKey,iv); const encrypted=Buffer.concat([cipher.update(link,"utf8"),cipher.final()]); return `enc:${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`; }
function decryptLink(value: string) { if(!value.startsWith("enc:")) return value; const [iv,tag,data]=value.slice(4).split("."); const decipher=createDecipheriv("aes-256-gcm",payloadKey,Buffer.from(iv!,"base64url")); decipher.setAuthTag(Buffer.from(tag!,"base64url")); return Buffer.concat([decipher.update(Buffer.from(data!,"base64url")),decipher.final()]).toString("utf8"); }
function protectPayload(payload: Record<string, unknown>) { return typeof payload.link === "string" ? { ...payload, link: encryptLink(payload.link) } : payload; }
function revealPayload(payload: Record<string, unknown>) { return typeof payload.link === "string" ? { ...payload, link: decryptLink(payload.link) } : payload; }

export async function queueEmail(weddingId: string, job: MailJob, session?: ClientSession) {
  const result = await EmailOutbox.updateOne({ dedupeKey: job.dedupeKey }, { $setOnInsert: { weddingId, ...job, payload: protectPayload(job.payload), status: "queued", nextAttemptAt: new Date() } }, { upsert: true, ...(session ? { session } : {}) });
  return Boolean(result.upsertedCount);
}

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]!)); }
function contentFor(job: { kind: string; locale: string; payload: Record<string, unknown> }) {
  const hi = job.locale === "hi";
  const eventName = escapeHtml(String(job.payload.eventName ?? "Wedding event"));
  const link = escapeHtml(String(job.payload.link ?? ""));
  if (job.kind === "partner_invitation") return { subject: hi ? "शादी के कार्यक्षेत्र में शामिल हों" : "Join the wedding workspace", html: `<p>${hi ? "आपको साझा शादी के कार्यक्षेत्र में शामिल होने के लिए आमंत्रित किया गया है।" : "You have been invited to join the shared wedding workspace."}</p><p><a href="${link}">${hi ? "आमंत्रण स्वीकारें" : "Accept invitation"}</a></p>` };
  if (job.kind === "workspace_invitation") { const role = escapeHtml(String(job.payload.role ?? "manager")); return { subject: hi ? "शादी की टीम में शामिल होने का निमंत्रण" : "Join the Make My Marriage planning team", html: `<p>${hi ? `आपको Make My Marriage कार्यक्षेत्र में ${role} भूमिका के साथ आमंत्रित किया गया है।` : `You have been invited to the Make My Marriage workspace as a ${role}.`}</p><p><a href="${link}">${hi ? "निमंत्रण स्वीकारें" : "Accept team invitation"}</a></p>` }; }
  if (job.kind === "event_update") return { subject: hi ? `${eventName} की जानकारी अपडेट हुई है` : `An update to ${eventName}`, html: `<p>${hi ? "कार्यक्रम की जानकारी अपडेट हुई है।" : "The event details have changed."}</p><p><a href="${link}">${hi ? "विवरण देखें" : "View details"}</a></p>` };
  if (job.kind === "rsvp_reminder") return { subject: hi ? `${eventName} के लिए RSVP याद दिलाना` : `RSVP reminder: ${eventName}`, html: `<p>${hi ? "कृपया अपनी उपस्थिति की पुष्टि करें।" : "Please let us know whether you can attend."}</p><p><a href="${link}">${hi ? "RSVP करें" : "Respond to invitation"}</a></p>` };
  return { subject: hi ? "आपको शादी में आमंत्रित किया गया है" : "You’re invited", html: `<p>${hi ? "शादी के कार्यक्रम देखने और RSVP करने के लिए लिंक खोलें।" : "Open your private invitation to view events and RSVP."}</p><p><a href="${link}">${hi ? "आमंत्रण खोलें" : "Open invitation"}</a></p>` };
}

export async function processEmailBatch(limit = 50, weddingId?: string, kind?: string) {
  if (!mailer || !config.GMAIL_USER) return { processed: 0, sent: 0, failed: 0, permanent: 0, skipped: true };
  await EmailOutbox.updateMany({ status: "processing", updatedAt: { $lt: new Date(Date.now() - 10 * 60_000) } }, { $set: { status: "queued", nextAttemptAt: new Date() } });
  let processed = 0; let sent = 0; let failed = 0; let permanent = 0;
  for (let i = 0; i < limit; i++) {
    const job = await EmailOutbox.findOneAndUpdate({ ...(weddingId ? { weddingId } : {}), ...(kind ? { kind } : {}), status: "queued", nextAttemptAt: { $lte: new Date() } }, { $set: { status: "processing" }, $inc: { attempts: 1 } }, { sort: { nextAttemptAt: 1 }, new: true });
    if (!job) break;
    try {
      const content = contentFor({ kind: job.kind, locale: job.locale, payload: revealPayload(job.payload as Record<string, unknown>) });
      const result = await mailer.sendMail({ from: { name: config.EMAIL_FROM_NAME, address: config.GMAIL_USER }, to: job.to, ...content });
      const providerMessageId = result.messageId;
      job.status = "sent"; job.lastError = undefined; await job.save(); sent++;
      await EmailEvent.create({ weddingId: job.weddingId, outboxId: job._id, kind: job.kind, providerMessageId, status: "sent" });
    } catch (error) {
      const responseCode = error instanceof Error && "responseCode" in error ? Number(error.responseCode) : 0;
      const errorCode = error instanceof Error && "code" in error ? String(error.code) : "";
      const isPermanent = (responseCode >= 500 && responseCode < 600) || ["EAUTH", "EENVELOPE", "EMESSAGE"].includes(errorCode);
      job.status = isPermanent || job.attempts >= 5 ? "dead" : "queued";
      if (!isPermanent) job.nextAttemptAt = new Date(Date.now() + Math.min(60, 2 ** job.attempts) * 60_000);
      job.lastError = error instanceof Error ? error.message.slice(0, 300) : "Email provider error";
      await job.save();
      await EmailEvent.create({ weddingId: job.weddingId, outboxId: job._id, kind: job.kind, status: "failed", error: job.lastError });
      failed++; if (isPermanent) permanent++;
    }
    processed++;
  }
  return { processed, sent, failed, permanent, skipped: false };
}

export async function queueDueReminders() {
  const reminderDays = appConfig.RSVP_REMINDER_DAYS.split(",").map(Number).filter((value) => Number.isInteger(value) && value > 0);
  const now = new Date(); let queued = 0;
  for (const days of reminderDays) {
    const lower = new Date(now.getTime() + (days - 1) * 86400000);
    const upper = new Date(now.getTime() + days * 86400000);
    const events = await Event.find({ status: "planned", rsvpDeadline: { $gt: lower, $lte: upper }, rsvpReopenedAt: null }).lean();
    for (const event of events) {
      const invitations = await EventInvitation.find({ weddingId: event.weddingId, eventId: event._id, status: "invited", rsvpStatus: "unanswered" }).lean();
      const guestIds = invitations.map((item: any) => item.guestId);
      const guests = await Guest.find({ _id: { $in: guestIds }, email: { $exists: true, $ne: "" }, status: "active" }).lean();
      for (const guest of guests) {
        const dedupeKey = `rsvp-reminder:${event._id}:${guest._id}:${days}`;
        if (await EmailOutbox.exists({ dedupeKey })) continue;
        const token = newInvitationToken();
        await GuestAccessToken.create({ weddingId: event.weddingId, guestId: guest._id, tokenHash: hashToken(token) });
        const link = `${appConfig.WEB_ORIGIN}/en/invite#token=${encodeURIComponent(token)}`;
        if (await queueEmail(String(event.weddingId), { kind: "rsvp_reminder", to: guest.email, locale: guest.preferredLocale, payload: { eventName: event.name, link }, dedupeKey })) queued++;
      }
    }
  }
  return queued;
}

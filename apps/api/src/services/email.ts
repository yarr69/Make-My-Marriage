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
function cleanHeader(value: string) { return value.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 180); }
function emailLayout({ locale, brand, label, title, intro, messageTitle, message, cta, link }: { locale: "en" | "hi"; brand: string; label: string; title: string; intro: string; messageTitle: string; message: string; cta: string; link: string }) {
  const lang = locale === "hi" ? "hi" : "en";
  const safeBrand = escapeHtml(brand);
  const safeLink = escapeHtml(link);
  const preview = escapeHtml(`${title} — ${intro}`);
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:0;background:#fbf7f0;color:#302326;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${preview}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#fbf7f0"><tr><td align="center" style="padding:34px 14px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;border:1px solid #e8ddd2;border-radius:18px;background:#fffdfa;overflow:hidden"><tr><td style="padding:23px 30px;border-bottom:1px solid #eee5db"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" width="36" height="36" style="width:36px;height:36px;border-radius:50%;background:#f7e6e6;color:#5e112f;font-family:Georgia,serif;font-size:19px">♥</td><td style="padding-left:10px;color:#5e112f;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:bold">${safeBrand}</td></tr></table></td></tr><tr><td style="padding:34px 36px 14px"><span style="display:inline-block;padding:7px 11px;border:1px solid #ead5a9;border-radius:99px;background:#fff9ea;color:#795915;font-size:10px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase">${escapeHtml(label)}</span><h1 style="margin:18px 0 10px;color:#5e112f;font-family:Georgia,'Times New Roman',serif;font-size:34px;line-height:1.15;font-weight:normal">${escapeHtml(title)}</h1><p style="margin:0;color:#6f6262;font-size:15px;line-height:1.75">${escapeHtml(intro)}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:23px"><tr><td style="padding:17px 18px;border:1px solid #f0e2c2;border-radius:12px;background:#fff8e8"><p style="margin:0 0 7px;color:#725313;font-size:12px;font-weight:bold">${escapeHtml(messageTitle)}</p><p style="margin:0;color:#594b3f;font-size:13px;line-height:1.7">${escapeHtml(message)}</p></td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:25px 0 14px"><tr><td align="center" bgcolor="#5e112f" style="border-radius:999px"><a href="${safeLink}" style="display:inline-block;padding:14px 23px;border:1px solid #5e112f;border-radius:999px;color:#ffffff;font-size:13px;font-weight:bold;text-decoration:none">${escapeHtml(cta)}</a></td></tr></table><p style="margin:0;color:#897c78;font-size:11px;line-height:1.6">${lang === "hi" ? "यह निजी निमंत्रण लिंक केवल इसके प्राप्तकर्ता के लिए है।" : "This private invitation link is intended for you."}</p></td></tr><tr><td style="padding:18px 30px;border-top:1px solid #eee5db;color:#8b7d79;font-size:11px;line-height:1.6">${lang === "hi" ? `${safeBrand} के माध्यम से भेजा गया।` : `Sent with care by ${safeBrand}.`}</td></tr></table></td></tr></table></body></html>`;
  const text = [brand, label, title, intro, `${messageTitle}:`, message, `${cta}: ${link}`, locale === "hi" ? "यह निजी निमंत्रण लिंक केवल इसके प्राप्तकर्ता के लिए है।" : "This private invitation link is intended for you."].join("\n\n");
  return { html, text };
}
export function renderEmailContent(job: { kind: string; locale: string; payload: Record<string, unknown> }) {
  const hi = job.locale === "hi";
  const locale: "en" | "hi" = hi ? "hi" : "en";
  const brand = cleanHeader(config.EMAIL_FROM_NAME || "Make My Marriage");
  const eventName = cleanHeader(String(job.payload.eventName ?? "").replace(/\s+/g, " ")) || (hi ? "शादी का समारोह" : "the wedding celebration");
  const link = String(job.payload.link ?? "");
  let subject: string;
  let template: Omit<Parameters<typeof emailLayout>[0], "locale" | "brand" | "link">;

  if (job.kind === "partner_invitation") {
    subject = hi ? `साझा शादी के कार्यक्षेत्र का निमंत्रण | ${brand}` : `Join your shared wedding workspace | ${brand}`;
    template = hi ? {
      label: "साथी का निमंत्रण", title: "साथ मिलकर शादी की योजना बनाएँ",
      intro: `${brand} आपको अपने साथी के शादी के कार्यक्षेत्र में शामिल होने के लिए आमंत्रित करता है।`,
      messageTitle: "आपके लिए एक संदेश", message: "निमंत्रण स्वीकारने के लिए आमंत्रित ईमेल पते से साइन इन करें या अपना खाता बनाएँ।",
      cta: "साथी का निमंत्रण स्वीकारें"
    } : {
      label: "Partner invitation", title: "Plan this wedding together",
      intro: `${brand} invites you to join your partner’s wedding planning workspace.`,
      messageTitle: "A message for you", message: "Sign in or create an account with the invited email address to accept and start planning together.",
      cta: "Accept partner invitation"
    };
  } else if (job.kind === "workspace_invitation") {
    const role = String(job.payload.role ?? "manager").toLowerCase() === "admin" ? (hi ? "एडमिन" : "admin") : (hi ? "मैनेजर" : "manager");
    subject = hi ? `शादी की टीम का निमंत्रण | ${brand}` : `Your wedding team invitation | ${brand}`;
    template = hi ? {
      label: "टीम सदस्य का निमंत्रण", title: "शादी की टीम में शामिल हों",
      intro: `${brand} ने आपको शादी के कार्यक्षेत्र में ${role} की भूमिका के लिए आमंत्रित किया है।`,
      messageTitle: "आपके लिए एक संदेश", message: "निमंत्रण स्वीकारने के लिए इसी आमंत्रित ईमेल पते से साइन इन करें या खाता बनाएँ।",
      cta: "टीम का निमंत्रण स्वीकारें"
    } : {
      label: "Team invitation", title: "Join the wedding planning team",
      intro: `${brand} invites you to join a wedding workspace as a ${role}.`,
      messageTitle: "A message for you", message: "Use the invited email address to sign in or create an account and accept your team invitation.",
      cta: "Accept team invitation"
    };
  } else if (job.kind === "event_update") {
    subject = hi ? `${eventName} · कार्यक्रम की जानकारी में बदलाव | ${brand}` : `${eventName} · Event details updated | ${brand}`;
    template = hi ? {
      label: "कार्यक्रम अपडेट", title: "कार्यक्रम की जानकारी अपडेट हुई है",
      intro: `${brand} आपको ${eventName} के बारे में नई जानकारी भेज रहा है।`,
      messageTitle: "कृपया जानकारी देखें", message: "नवीनतम समय, स्थान और अन्य विवरण देखने के लिए अपना निजी निमंत्रण खोलें।",
      cta: "अपडेट देखें"
    } : {
      label: "Event update", title: "There’s an update to your celebration",
      intro: `${brand} is sharing updated information about ${eventName}.`,
      messageTitle: "A note for you", message: "Open your private invitation to review the latest schedule, venue, and event details.",
      cta: "Review event details"
    };
  } else if (job.kind === "rsvp_reminder") {
    subject = hi ? `${eventName} · RSVP का विनम्र अनुरोध | ${brand}` : `${eventName} · RSVP requested | ${brand}`;
    template = hi ? {
      label: "RSVP रिमाइंडर", title: "क्या आप हमारे साथ शामिल होंगे?",
      intro: `${brand} की ओर से ${eventName} के लिए एक विनम्र याद दिलाना।`,
      messageTitle: "आपके जवाब की प्रतीक्षा है", message: "कृपया अपने निजी निमंत्रण में जाकर बताएँ कि आप शामिल हो पाएँगे या नहीं।",
      cta: "RSVP का जवाब दें"
    } : {
      label: "RSVP reminder", title: "Will you be joining us?",
      intro: `A friendly reminder from ${brand} about ${eventName}.`,
      messageTitle: "We’d love to hear from you", message: "Please open your private invitation and let the hosts know whether you can attend.",
      cta: "Share your RSVP"
    };
  } else {
    subject = hi ? `${eventName} · शादी का निमंत्रण | ${brand}` : `You’re invited to ${eventName} | ${brand}`;
    template = hi ? {
      label: "निजी शादी का निमंत्रण", title: "आप सादर आमंत्रित हैं",
      intro: `${brand} आपको ${eventName} के उत्सव में शामिल होने के लिए आमंत्रित करता है।`,
      messageTitle: "आपके मेज़बानों की ओर से संदेश", message: "हम आपके साथ यह खास अवसर मनाना चाहेंगे। कार्यक्रम की जानकारी देखने और RSVP देने के लिए अपना निजी निमंत्रण खोलें।",
      cta: "निमंत्रण देखें और RSVP करें"
    } : {
      label: "Private wedding invitation", title: "You’re warmly invited",
      intro: `${brand} invites you to join the celebration for ${eventName}.`,
      messageTitle: "A message from your hosts", message: "We would be delighted to celebrate with you. Open your private invitation to view the event details and share your RSVP.",
      cta: "View invitation and RSVP"
    };
  }

  const safeSubject = cleanHeader(subject);
  return { subject: safeSubject, ...emailLayout({ locale, brand, link, ...template }) };
}

export async function processEmailBatch(limit = 50, weddingId?: string, kind?: string) {
  if (!mailer || !config.GMAIL_USER) return { processed: 0, sent: 0, failed: 0, permanent: 0, skipped: true };
  await EmailOutbox.updateMany({ status: "processing", updatedAt: { $lt: new Date(Date.now() - 10 * 60_000) } }, { $set: { status: "queued", nextAttemptAt: new Date() } });
  let processed = 0; let sent = 0; let failed = 0; let permanent = 0;
  for (let i = 0; i < limit; i++) {
    const job = await EmailOutbox.findOneAndUpdate({ ...(weddingId ? { weddingId } : {}), ...(kind ? { kind } : {}), status: "queued", nextAttemptAt: { $lte: new Date() } }, { $set: { status: "processing" }, $inc: { attempts: 1 } }, { sort: { nextAttemptAt: 1 }, new: true });
    if (!job) break;
    try {
      const content = renderEmailContent({ kind: job.kind, locale: job.locale, payload: revealPayload(job.payload as Record<string, unknown>) });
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

import { z } from "zod";

export const localeSchema = z.enum(["en", "hi"]);
export const rsvpStatusSchema = z.enum(["unanswered", "attending", "not_attending"]);
export const eventDetailsSchema = z.object({ en: z.string().default(""), hi: z.string().default("") });
const httpsUrlSchema = z.string().url().refine((value) => new URL(value).protocol === "https:", "Use a secure HTTPS URL.");
const youtubeUrlSchema = httpsUrlSchema.refine((value) => { const host = new URL(value).hostname.toLowerCase(); return host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com"); }, "Enter a YouTube link.");
const timeZoneSchema = z.string().min(1).refine((value) => { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } }, "Choose a valid time zone.");

export const createEventSchema = z.object({
  name: z.string().trim().min(1).max(120),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional().nullable(),
  timeZone: timeZoneSchema.default("Asia/Kolkata"),
  venueName: z.string().max(200).optional().default(""),
  address: z.string().max(1000).optional().default(""),
  directionsUrl: httpsUrlSchema.optional().or(z.literal("")),
  details: eventDetailsSchema.default({ en: "", hi: "" }),
  dressCode: eventDetailsSchema.default({ en: "", hi: "" }),
  rsvpDeadline: z.coerce.date().optional().nullable(),
  youtubeUrl: youtubeUrlSchema.optional().or(z.literal("")),
  viewingInstructions: eventDetailsSchema.default({ en: "", hi: "" })
}).refine((event) => !event.endsAt || event.endsAt > event.startsAt, { message: "End time must be after start time", path: ["endsAt"] });

export const guestSchema = z.object({ name: z.string().trim().min(1).max(160), email: z.string().email().optional().or(z.literal("")), group: z.string().max(100).optional(), notes: z.string().max(2000).optional() });
export const rsvpSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("unanswered") }),
  z.object({ status: z.literal("attending"), plusOne: z.boolean() }),
  z.object({ status: z.literal("not_attending") })
]);
export const budgetItemSchema = z.object({ description: z.string().trim().min(1).max(200), category: z.string().trim().min(1).max(100), plannedAmountMinor: z.number().int().nonnegative(), actualAmountMinor: z.number().int().nonnegative().nullable().default(null), vendorId: z.string().optional().nullable(), notes: z.string().max(2000).optional() });
export const taskSchema = z.object({ title: z.string().trim().min(1).max(200), dueAt: z.coerce.date().optional().nullable(), status: z.enum(["open", "in_progress", "done"]).default("open"), notes: z.string().max(2000).optional(), assigneeUserId: z.string().optional().nullable() });
export const vendorSchema = z.object({ name: z.string().trim().min(1).max(200), category: z.string().max(100).optional(), email: z.string().email().optional().or(z.literal("")), phone: z.string().max(40).optional(), notes: z.string().max(2000).optional() });

export type Locale = z.infer<typeof localeSchema>;
export type RsvpStatus = z.infer<typeof rsvpStatusSchema>;

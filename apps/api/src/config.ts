import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
dotenv.config({ path: resolve(projectRoot, ".env") });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  MONGODB_URI: z.string().default("mongodb://127.0.0.1:27017/wedding_app"),
  CLERK_SECRET_KEY: z.string().optional(),
  GUEST_SESSION_SECRET: z.string().optional(),
  EMAIL_PAYLOAD_ENCRYPTION_KEY: z.string().optional(),
  GUEST_SESSION_COOKIE: z.string().default("wedding_guest"),
  GMAIL_USER: z.string().email().optional(),
  GMAIL_APP_PASSWORD: z.string().optional(),
  EMAIL_FROM_NAME: z.string().default("Make My Marriage"),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_UPLOAD_PRESET: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  RSVP_REMINDER_DAYS: z.string().default("7,2"),
  DEFAULT_CURRENCY: z.string().length(3).default("INR")
});

export const config = envSchema.parse(process.env);
export function missingProductionConfiguration() {
  if (config.NODE_ENV !== "production") return [];
  const missing: string[] = [];
  if (!process.env.MONGODB_URI?.trim()) missing.push("MONGODB_URI");
  if (!config.WEB_ORIGIN || config.WEB_ORIGIN === "http://localhost:3000") missing.push("WEB_ORIGIN");
  if (!config.CLERK_SECRET_KEY?.trim()) missing.push("CLERK_SECRET_KEY");
  if (!config.GUEST_SESSION_SECRET || config.GUEST_SESSION_SECRET.trim().length < 32) missing.push("GUEST_SESSION_SECRET (at least 32 characters)");
  if (!config.EMAIL_PAYLOAD_ENCRYPTION_KEY || config.EMAIL_PAYLOAD_ENCRYPTION_KEY.trim().length < 32) missing.push("EMAIL_PAYLOAD_ENCRYPTION_KEY (at least 32 characters)");
  return missing;
}

export function isAllowedWebOrigin(origin: string | undefined) {
  if (!origin) return false;
  if (origin === new URL(config.WEB_ORIGIN).origin) return true;
  if (config.NODE_ENV !== "development") return false;
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}
config.GUEST_SESSION_SECRET ??= config.NODE_ENV === "production" ? "" : "development-only-change-this-secret-123456";

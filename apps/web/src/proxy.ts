import createMiddleware from "next-intl/middleware";
import { clerkMiddleware } from "@clerk/nextjs/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { routing } from "./i18n/routing";
const handleIntlRouting = createMiddleware(routing);
const clerkProxy = clerkMiddleware((_auth, request) => handleIntlRouting(request));
const clerkConfigured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
export function proxy(request: NextRequest, event: NextFetchEvent) {
  return clerkConfigured ? clerkProxy(request, event) : handleIntlRouting(request);
}
export const config = { matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"] };

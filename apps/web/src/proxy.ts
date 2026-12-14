import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
const handleIntlRouting = createMiddleware(routing);
export function proxy(request: NextRequest) { return handleIntlRouting(request); }
export const config = { matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"] };

# Product and project change log

This log records major product and architecture changes. It is a concise project history, not a list of every code edit. Add an entry when a change materially affects user-facing behavior, product scope, architecture, security, or operations. Include the date, what changed, and any important impact or follow-up. Keep the newest entry first.

## 17 December 2026 — Vercel API startup and diagnostics

- Made the Express app an explicit Vercel entrypoint and moved database connection into request handling so a missing or unreachable database no longer crashes the entire API function at module startup.
- Added clear API responses for missing production configuration and unavailable MongoDB. The health route now passes through the same readiness checks as data routes.
- Made production browser API calls use the same-origin `/api/v1` path even if a stale `NEXT_PUBLIC_API_URL` is present; local development keeps its configurable API URL.
- Documented the Vercel environment variables and post-configuration redeploy steps.

## 17 December 2026 — Vercel multi-service deployment setup

- Added root `vercel.json` for separate Express API and Next.js web services in one Vercel deployment.
- Routed `/api/...` requests to the API and all other paths to the web app. The browser uses the same-origin `/api/v1` path in production; local development keeps its API port, and `NEXT_PUBLIC_API_URL` can override either default.
- The API service builds the shared workspace package it imports. No internal service bindings are needed because the browser reaches the API through the public rewrite and the services do not call each other server-side.
- Before deploying, set Vercel environment variables for the database, auth, secrets, email, and photo providers. Set `WEB_ORIGIN` to the deployment's public origin so generated guest links and CORS use the deployed web app.

## 17 December 2026 — Product and implementation guide

- Expanded the product guide with the current feature set, role access, architecture, source-code map, and data flows across the Next.js web app, Express API, shared schemas, MongoDB, Clerk, Gmail SMTP, and Cloudinary.
- Clarified the difference between the Gmail sender display name and the underlying sender address, and documented local MongoDB connectivity, environment setup, production secrets, and the email worker.
- Updated local setup instructions so copying `.env.example` will not overwrite an existing `.env` file.

## 17 December 2026 — Documentation and verification

- Reworked invitation, partner, team, event update, and RSVP reminder emails with clear Make My Marriage branding, a host message, styled action button, and plain-text fallback in English and Hindi.
- Refreshed the workspace overview, events, guests, budget, tasks, vendors, photo moderation, and guest invitation surfaces to follow the connected Stitch wedding design system, with responsive layouts and localized copy.
- Added an All pictures filter to workspace Photos, covering retained pending, approved, and rejected uploads; rejecting now retains the private image for workspace review, while Remove deletes an approved image.
- Updated setup and troubleshooting docs for Gmail SMTP, Google App Passwords, and partner invite email mismatches; removed stale Resend provider setup references.
- Configured the local Cloudinary account with a signed guest-photo upload preset; invited guests can submit photos for partner, admin, or manager review.
- Added signed photo uploads from the workspace Photos section for partners, admins, and managers; workspace uploads join the same private moderation queue as guest photos.
- Verified shared/API/web type checks and production builds, exercised API health/auth guards and shared validation edge cases, and confirmed SMTP authentication without sending a message.
- Full browser workflows for signed-in users and real invitation delivery still require a dedicated test workspace and recipient; the repository has no automated end-to-end suite.

## 16 December 2026 — Guest invitations, team roles, and photo uploads

- Replaced Resend with Gmail SMTP via Nodemailer for invitation, reminder, and event update emails; configure a Gmail account and Google App Password in server environment variables.
- Fixed guest invitation redemption for the active local web origin and generate new links from that origin, so the API no longer reports valid local invitation links as expired when Next.js uses a different port.
- Read invitation tokens from the URL fragment after hydration to avoid server/client markup mismatches on guest invitation pages.
- Send invitation emails when a guest list is saved; show sent, failed, or unconfigured delivery state and keep retryable failures in the outbox.
- Added workspace Admin and Manager memberships with verified-email acceptance, role changes, removal, audit events, and role-gated team management. Partner 1 and partner 2 remain the couple accounts.
- Documented how to configure the Make My Marriage email sender and Cloudinary photo uploads, and how guests submit photos for review.

## 16 December 2026 — Wedding day run sheet

- Added an event-based wedding day timeline with editable schedule items, event-time-zone-aware editing, assigned leads, optional vendor contacts, locations, notes, and completion status.
- Added authenticated API endpoints and workspace-scoped storage for run sheet entries, with English and Hindi UI copy.
- Improved recovery and setup flow with a schedule refresh control and a direct event-creation action when the workspace has no events.

## 15 December 2026 — Couple account entry and workspace access

- Added dedicated localized Clerk sign-in and sign-up pages and connected homepage actions to the matching account flow.
- Refreshed sign-in, sign-up, signed-out dashboard, sign-out transition, and partner invitation screens using the Stitch Keepsake design system; added English and Hindi copy for the new account-entry surfaces.
- Switched Clerk flows to Next.js path routing with optional catch-all routes so email verification and multi-step sign-in pages resolve correctly.
- Added an explicit account creation path for invited partners while preserving the private invitation token in the URL fragment.
- Preserved partner invitation tokens across Clerk hash-based sign-in, verification, and account creation redirects, then cleared them after acceptance.
- Added clear signed-out dashboard actions and return to the localized homepage after sign-out.
- Added server-side sign-in redirection for the dashboard. The API independently requires an authenticated active workspace member and rejects archived workspaces.
- Documented the account route and Clerk redirect setup.

## 14 December 2026 — Public marketing home page

- Replaced the localized root page’s direct dashboard rendering with a public marketing page for **Make My Marriage**, in English and Hindi.
- Added product overview sections for features and the planning flow, with calls to action leading to the couple dashboard. The dashboard remains available at `/{locale}/dashboard`.
- Updated the app brand and page metadata, added translated marketing copy, and introduced responsive landing-page styling.
- Adjusted Mongoose model lookup to use `mongoose.models`.


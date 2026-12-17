# Wedding Management App

Responsive wedding-planning workspace for a couple and their invited guests. The repository is an npm workspaces monorepo with a Next.js client, Express API, and shared TypeScript validation schemas.

## Local development

Requirements: Node.js 22 or newer, npm 10 or newer, and a MongoDB replica set (MongoDB Atlas works). Copy `.env.example` to `.env`, then configure the values below. The defaults support a local replica set and the web/API ports; external provider features stay unavailable until their credentials are set.

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

The web app runs at `http://localhost:3000`; the API runs at `http://localhost:4000`. `npm run typecheck` performs the TypeScript checks. The API requires a reachable `MONGODB_URI` before it starts.

## Required provider setup

- **Managed couple sign-in:** Configure a Clerk development application. Set `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` for the API, and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` plus `CLERK_SECRET_KEY` for the web app. Configure the Clerk application’s allowed origin and redirect URLs for the web origin. The localized sign-in and sign-up pages are `/{locale}/sign-in` and `/{locale}/sign-up`; successful account access continues to `/{locale}/dashboard`. With both web Clerk keys configured, the dashboard redirects signed-out visitors to sign-in. The API independently checks the Clerk session and active wedding membership before returning planning data.
- **MongoDB:** Set `MONGODB_URI` to local MongoDB or a development Atlas connection. Production and preview environments should use separate databases/projects.
- **Email:** Set `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and optionally `EMAIL_FROM_NAME` to enable invitations, partner invites, event updates, and reminders through Gmail SMTP. Use a Google App Password with 2-Step Verification enabled; never use or commit your regular account password. See the [product guide](docs/PRODUCT_GUIDE.md) for setup and troubleshooting.
- **Photos:** Set Cloudinary credentials and `CLOUDINARY_UPLOAD_PRESET`. Configure that signed-upload preset to use authenticated delivery, accept only supported image formats, and enforce a 10 MB maximum. The API verifies the asset after upload as a second check. Confirm the Cloudinary plan’s access-control and deletion behavior before production use.
- **Guest sessions and email links:** Set `GUEST_SESSION_SECRET` and `EMAIL_PAYLOAD_ENCRYPTION_KEY` to separate unique random values of at least 32 characters in every non-development environment. Redeemed sessions last seven days and are invalidated if their invitation token is revoked. Private guest and partner links are encrypted while queued in MongoDB’s email outbox.
- **Scheduled work:** Run `npm run worker -w @wedding/api` from a scheduler every few minutes. It checks reminder windows and drains the durable email outbox. `RSVP_REMINDER_DAYS` defaults to `7,2` and can be changed. A `CRON_SECRET` protects the optional HTTP outbox endpoint.

## Vercel deployment

The root [`vercel.json`](vercel.json) deploys the Next.js web app and Express API as Vercel services on one domain. `/api/*` routes to the API; the browser calls `/api/v1` on that same domain. Leave `NEXT_PUBLIC_API_URL` unset in Vercel; production builds always use the same-origin route. The local `.env.example` value is for local development only.

In Vercel Project Settings → Environment Variables, configure these values and make sure they are available to the API service:

- `MONGODB_URI`: a production MongoDB Atlas connection string. Allow Vercel function connections in the Atlas network access rules.
- `WEB_ORIGIN`: the exact public origin, for example `https://make-my-marriage-pearl.vercel.app` (no path).
- `CLERK_SECRET_KEY`: the production Clerk secret key, available to both API and web services. Also set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` for the web service and allow the Vercel origin in Clerk.
- `GUEST_SESSION_SECRET` and `EMAIL_PAYLOAD_ENCRYPTION_KEY`: separate random secrets, each at least 32 characters.
- `GMAIL_USER` and `GMAIL_APP_PASSWORD` to enable email delivery; Cloudinary credentials and upload preset to enable photo uploads.

After changing environment variables, redeploy so the web build and API service use the updated values. The API health route `/api/v1/health` returns a configuration or database error if the backend is not ready, which helps distinguish deployment setup problems from an empty wedding workspace.

## Implemented surfaces

- Couple workspace setup, one or two partner accounts, Admin and Manager team roles, dashboard, events, per-event email invitations, guest directory, budget items, tasks, vendors, wedding-day run sheet, and pending-photo moderation.
- Guest invitation redemption, event-specific event details, RSVP and plus-one responses, photo upload submission, and approved-photo gallery.
- English and Hindi interface strings, with untranslated event content shown in its source language.
- MongoDB models and shared Zod validation for the main records and requests.

See the [product guide](docs/PRODUCT_GUIDE.md) for the guest invitation and email workflow, team roles, photo upload steps, and provider configuration.

## Project history

Major product and project changes are recorded in [docs/CHANGELOG.md](docs/CHANGELOG.md). Add an entry for changes that materially affect user-facing behavior, product scope, architecture, security, or operations; routine fixes do not need individual entries.

## Product/security notes

- The couple’s second partner must accept a seven-day email invitation while signed in with the verified invited email.
- Guest links are bearer credentials. They are stored as hashes, appear in URL fragments so the browser does not send them in the initial HTTP request, and can be rotated from the couple’s guest list.
- The proposed reminder schedule is configurable. Reminder worker windows are based on the event’s stored UTC deadline.
- Cloudinary authenticated delivery URLs are signed but can be shared while valid. Confirm account-level expiry/access controls and acceptable gallery-link sharing risk before production.
- Data and photo retention, photo downloads, partner account recovery, and production hosting selection remain open decisions.
- No production credentials, deployment, or external service connections are included in this repository setup.

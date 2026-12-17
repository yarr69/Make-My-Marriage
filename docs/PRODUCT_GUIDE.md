# Make My Marriage product guide

This guide explains the current product, how its main parts fit together, and how to use and configure the implemented features. The draft architecture documents in this folder are planning references; this guide and the source code describe the current behavior.

## What the product does

Make My Marriage is a shared wedding-planning workspace for a couple and their invited team. Partners plan events, manage guests and budgets, assign tasks, coordinate vendors and the wedding-day schedule, and review guest photos. Guests use private invitations to view event information, respond to RSVPs, and submit photos.

The interface supports English and Hindi. It is responsive and includes a public product home page, localized sign-in and sign-up pages, a couple workspace, team invitation pages, and guest invitation pages.

## How the product is built

The repository is an npm workspaces monorepo:

| Part | Location | Responsibility |
| --- | --- | --- |
| Web application | `apps/web` | Next.js App Router and React UI, localized with `next-intl`; Clerk provides couple and team sign-in. |
| API | `apps/api` | Express API at `/api/v1`; authenticates workspace requests, enforces roles, validates input, and coordinates database and provider operations. |
| Shared contracts | `packages/shared` | TypeScript and Zod schemas shared by the web app and API for validated product data. |
| Product docs | `docs` | Usage and setup guidance, product history, and earlier draft planning documents. |

MongoDB stores wedding workspaces, memberships, events, guests, event invitations, RSVPs, planning records, photo submissions, audit events, and queued email. Mongoose models scope records to a wedding workspace. The API checks the signed-in member and role before accessing workspace data.

The web UI calls the API; it does not connect directly to MongoDB. Clerk identifies couple and team accounts. Guests use a separate invitation-token flow: token hashes are stored in MongoDB, the raw token is placed in the URL fragment, and successful redemption creates a seven-day guest session cookie. Gmail SMTP through Nodemailer sends invitation and update emails. Cloudinary stores photo assets; the API signs upload requests and verifies uploaded assets before recording submissions.

Email uses the configured Gmail mailbox as the actual sender address. `EMAIL_FROM_NAME` changes the friendly display name shown by mail clients, but Gmail may still show the mailbox address in sender details. A custom organization-domain address requires a domain and an email provider authorized to send for it.

### Main source areas

- `apps/web/src/app/[locale]`: localized home, dashboard, authentication, guest invite, partner invite, and team invite routes.
- `apps/web/src/components/couple-dashboard.tsx`: workspace overview and primary planning sections.
- `apps/web/src/components/workspace-team.tsx` and `run-sheet.tsx`: team access and wedding-day schedule UI.
- `apps/api/src/app.ts`: REST routes, middleware, role checks, and workspace workflows.
- `apps/api/src/models.ts`: MongoDB schemas and indexes.
- `apps/api/src/auth.ts`: workspace and guest authentication helpers.
- `apps/api/src/services/email.ts` and `services/cloudinary.ts`: email delivery/outbox and photo-storage integrations.
- `packages/shared/src`: shared request schemas and types.

## Current feature set

- **Workspace and dashboard:** create a wedding workspace; see planning overview, counts, upcoming events, and budget summary.
- **Partners and team:** one or two partner accounts, plus Admin and Manager workspace members invited by email.
- **Events and invitations:** maintain event details, localized descriptions, schedules, venues, RSVP deadlines, invitee lists, and RSVP availability.
- **Guests and RSVP:** maintain guest records, send event invitations, rotate a guest's private link, and collect attendance and plus-one responses.
- **Planning:** track budget items and totals, tasks, vendors, and a wedding-day run sheet grouped by event.
- **Photos:** accept event guest submissions and workspace-member uploads; review pending photos; approve, reject, or remove approved images; view the All pictures filter.
- **Email:** send partner, team, guest, event-update, and RSVP-reminder messages with organization branding and English/Hindi content. Failed messages are retained for retry.
- **Localization:** English and Hindi UI strings; user-authored event text is retained in the language it was entered.

## Roles and access

| Role | Workspace access |
| --- | --- |
| Partner | Couple account; can plan and manage team access. Two partner accounts maximum. |
| Admin | Can plan and manage team access. |
| Manager | Can help manage workspace planning and photos; cannot invite, change roles, or remove team members. |
| Guest | Can view events covered by their private invitation, respond to RSVP, and submit photos for invited events. Guests do not access the workspace dashboard. |

Workspace data is queried within the authenticated wedding ID. API role checks are authoritative; hiding a control in the UI is not the access boundary. Guest operations use their redeemed guest session and active invitation permissions.

## Couple accounts and workspace access

1. Create an account at `/{locale}/sign-up`, then open `/{locale}/dashboard` and create the wedding workspace.
2. The workspace creator is partner 1. From the overview, invite the other partner by email. They must sign in with the verified email address that received the invitation. This creates partner 2; the workspace supports one or two partner accounts.
3. Both partners have planning access. Use separate accounts so each person has their own sign-in and audit identity.

## Invite guests and email invitations

1. Add guests in **Guests**, including their email addresses.
2. Create an occasion in **Events**, open its invitation list, select guests, and save. Each selected guest receives a private link. If email is configured, the app sends an invitation email immediately; it also shows the delivery result and leaves failed messages in the outbox for retry.
3. Guests without email still get a private link that a partner can copy and share. From the guest list, use **Copy invite link** to create a replacement link for a guest who was already invited.
4. Guest links are bearer links stored as hashes. They remain valid until revoked or all of that guest’s event invitations are revoked. Redeeming a link creates a guest browser session that lasts seven days.

### Configure Gmail invitation email

Set these API environment variables:

```env
GMAIL_USER=your-account@gmail.com
GMAIL_APP_PASSWORD=your-16-character-app-password
EMAIL_FROM_NAME="Make My Marriage"
```

Create an App Password in your Google Account security settings. Google requires 2-Step Verification to be enabled before App Passwords are available. Use the App Password in `GMAIL_APP_PASSWORD`; do not use your regular Google password. Keep `.env` private and never commit or share the App Password.

Invitations are sent from the configured Gmail mailbox to guest, partner, admin, and manager email addresses. `EMAIL_FROM_NAME` supplies the display name; it does not hide or replace the Gmail sender address. Configure `WEB_ORIGIN` to the public web app origin and `NEXT_PUBLIC_API_URL` to the API base URL in each environment.

Invitations are sent when they are created if Gmail SMTP is configured. Run `npm run worker -w @wedding/api` from a scheduler every few minutes to retry queued messages and process RSVP reminders. If the sender is not configured, the UI still provides private links and reports that email delivery is unavailable; queued mail can be delivered after Gmail is configured and the worker runs.

### Partner invitation troubleshooting

If the invitation page says to sign in with the verified email that received the invitation, email delivery succeeded but the signed-in account does not match the invitation. Sign out, reopen the invitation email, and sign in or create an account with the exact invited address, then complete its email verification. If the invitation was sent to the wrong address, send a new invitation to the correct address; creating a new partner invitation revokes the previous pending link.

## Admins and managers

Open **Team** in the couple workspace. A partner or admin can invite a person by email and choose **Admin** or **Manager**. The invited person must accept using that exact verified email address and can create an account from the invitation page.

- **Partners** are the couple accounts and can manage team access.
- **Admins** can plan and manage team access.
- **Managers** can help with planning and workspace data, but cannot invite, change roles, or remove team members.

Invitations expire after seven days. Partners remain limited to two accounts; admin and manager accounts are additional workspace members.

## Guest photo uploads

Any guest with an active private invitation to an event can open that invitation and use **Upload photos** for the event. Partners, admins, and managers can also upload from the workspace **Photos** section and optionally associate an event. Uploads are restricted to invited guests and signed-in workspace members; there is no anonymous public upload endpoint. The browser accepts images under 10 MB, and the API verifies each uploaded asset before saving a submission. All submissions remain pending until a partner, admin, or manager approves or rejects them in **Photos**. Only approved photos appear in the guest gallery. Workspace members can filter **Photos** by All pictures, Pending review, Approved, or Rejected. All pictures includes retained images in the first three review states; rejected pictures stay private to the workspace. **Remove** permanently deletes an approved image, so removed images do not appear in All pictures.

Configure these API environment variables:

```env
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
CLOUDINARY_UPLOAD_PRESET=your-signed-preset
```

For the configured Make My Marriage Cloudinary account, the signed preset is `make_my_marriage_guest_photos_signed_v1`. Create a signed preset for other Cloudinary accounts, restrict it to `jpg`, `jpeg`, `png`, `webp`, and `heic`, and keep the API secret on the server. Cloudinary presets do not enforce a per-preset file-size cap, so the app checks the 10 MB limit in the browser and validates uploaded asset size on the API. Without these credentials, the guest page reports that photo storage is unavailable.

## Other planning areas

- **Overview:** workspace counts, upcoming events, budget summary, and partner invitation.
- **Run sheet:** an event-grouped wedding-day timeline with event-time-zone-aware editing, assigned leads, vendor contacts, locations, notes, and completion status.
- **Events:** event details, RSVP deadlines, invitation lists, and RSVP reopening.
- **Guests:** guest directory and private invitation-link replacement.
- **Budget, Tasks, Vendors:** shared planning records for both partners and authorized team members.
- **Photos:** approve or reject guest uploads, and remove a previously approved image from the gallery.

## Configuration and deployment

The API loads the repository-root `.env`; the web app also loads that file through its Next.js configuration. `.env.example` lists the supported settings. Keep credentials in environment configuration and out of source control. Required operational services are MongoDB, Clerk for account sign-in, Gmail SMTP for email, and Cloudinary for photos. Email and photo features report unavailable when their provider settings are missing.

For local development, MongoDB must be reachable from the machine running the API. For MongoDB Atlas, check the connection string, DNS/network access, and the Atlas network access list if startup reports a MongoDB SRV/DNS or connection error. The API waits for MongoDB before it listens on its port.

In production, use distinct provider projects and databases from development, set an exact `WEB_ORIGIN`, and use unique random `GUEST_SESSION_SECRET` and `EMAIL_PAYLOAD_ENCRYPTION_KEY` values of at least 32 characters. Host the web app and API under the same registrable domain so guest session cookies can be sent to the API. Schedule the API email worker every few minutes for outbox retries and RSVP reminders; protect the optional HTTP job endpoint with `CRON_SECRET`.

## Local development

Requirements: Node.js 22 or newer, npm 10 or newer, and a reachable MongoDB instance. From the repository root, copy `.env.example` to `.env`, configure Clerk and MongoDB, install dependencies, and start both apps:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm install
npm run dev
```

The web app listens on port 3000 and the API on port 4000 by default. Check the API with `http://localhost:4000/api/v1/health`. Run `npm run typecheck` from the root to check the shared package, API, and web app. Development API CORS accepts local loopback origins; production CORS accepts only the exact `WEB_ORIGIN`.

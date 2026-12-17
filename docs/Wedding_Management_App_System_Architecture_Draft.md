# Wedding Management Web App
## System Architecture — Discussion Draft

**Status:** Draft for discussion  
**Version:** 0.1  
**Date:** 13 December 2026  
**Related document:** Wedding Management App PRD Draft

## 1. Architecture goals

- Support one wedding workspace at a time, with multiple events and event-specific guest lists.
- Keep the couple’s planning area separate from guest pages.
- Enforce invitation access on the server for guest event pages, RSVP, livestream links, and photo sharing.
- Keep pending photo uploads private until approved.
- Use the agreed Node.js-centered stack and managed services where useful.
- Keep the initial deployment simple while preserving clear boundaries between the web app and API.

## 2. Proposed technology choices

| Layer | Proposed technology | Responsibility |
|---|---|---|
| Web frontend | Next.js, TypeScript | Couple dashboard, event/guest/budget/task screens, invitation and RSVP pages, photo gallery |
| API backend | Node.js, Express, TypeScript | Authentication checks, authorization, business rules, persistence, email and Cloudinary coordination |
| Data store | MongoDB Atlas, Mongoose | Wedding, partner, event, guest, RSVP, budget, task, vendor, photo, and audit data |
| Input validation | Zod | Validate request payloads and shared form/API schemas |
| Email | Nodemailer with Gmail SMTP | Invitations, RSVP reminders, and event update messages |
| Photos | Cloudinary Node.js SDK | Authorized photo upload, moderation workflow, and approved photo delivery |
| Localization | next-intl | English and Hindi interface strings and locale-aware routes |
| Web hosting | Vercel proposed | Next.js frontend deployment |
| API hosting | Node.js-capable application host, undecided | Run the Express API and scheduled jobs |

This architecture keeps the API as a separate Node.js service, even though Next.js can also run server-side code. The separation gives the API one place to enforce permissions and coordinate database, email, and image operations.

## 3. High-level architecture

```mermaid
flowchart LR
  Couple[Couple / optional helper] --> Browser[Web browser]
  Guest[Invited guest] --> Browser
  Browser --> Web[Next.js web app\nTypeScript + next-intl]
  Web -->|HTTPS JSON API| API[Node.js + Express API]
  API --> Auth[Session / invitation access checks]
  API --> DB[(MongoDB Atlas\nMongoose)]
  API --> Mail[Gmail SMTP]
  API --> Media[Cloudinary]
  Scheduler[Scheduled job runner] --> API
  API --> YouTube[YouTube link\nshown after event access check]
```

**Important:** YouTube is not a media-processing service in this architecture. The app stores the event URL and reveals it only after checking guest access. Anyone who later obtains an Unlisted YouTube URL may be able to share it outside the app.

## 4. Application boundaries

### Next.js web app

- Renders responsive pages for the couple and guests.
- Handles the visual experience and language selection.
- Sends user actions to the Express API over HTTPS.
- Does not connect directly to MongoDB or hold server secrets in browser code.
- Shows only data returned by the API after authorization.

### Express API

- Owns business rules and access checks.
- Verifies couple sessions and guest invitation tokens.
- Checks event-level invitation membership for all guest actions.
- Validates requests before updating data.
- Communicates with MongoDB, Gmail SMTP, and Cloudinary.
- Returns only fields needed by the current user or guest.

### MongoDB

- Stores application records and relationships using ObjectIds.
- Stores media metadata and moderation state, not the image bytes themselves.
- Uses indexes for wedding ownership, event membership, token lookup, RSVP status, and scheduled reminders.

### Cloudinary

- Holds original and delivered image assets.
- Uploads are authorized by the API using short-lived signed upload parameters.
- New uploads enter a pending moderation state and are not shown in the guest gallery.
- The API only creates delivery access for approved images and authorized guests.

### Gmail SMTP

- Nodemailer sends invitations, reminders, and event-change emails using a Google App Password stored in server environment configuration.
- Receives only the data needed to deliver each message.
- Email send results are written to the application’s delivery log for retry and support visibility.

## 5. Identity and access model

### Couple and helpers

- Couple members authenticate with accounts and secure sessions.
- Each member has a membership record tied to the wedding workspace.
- Both partners receive equal permissions in the first release.
- Helper roles are not included until the product specifies whether helpers can view, edit, or approve photos.

### Guests

- Guests do not need a couple planning account.
- Each guest invitation is associated with a high-entropy, revocable token. Store only a hash of the token in MongoDB.
- The browser exchanges the token for a limited guest session, or sends it on each request; the exact mechanism is an open decision.
- The API resolves the guest identity and allowed event IDs from the invitation record.
- Guest requests are scoped to those event IDs. The API must not trust event IDs supplied by the browser alone.
- RSVP changes apply only to the guest’s own record and plus-one response.

### Authorization rule

Every API route checks the caller’s identity and scope. For guest calls, access is constrained to the guest’s invitation. For couple calls, access is constrained to the wedding associated with their membership. Do not rely on unguessable URLs as the only check for protected data after link redemption.

## 6. Domain model and MongoDB collections

Keep high-level wedding records separate from potentially growing event attendance and media records. The following is a starting model, not a final schema.

| Collection | Main fields | Notes |
|---|---|---|
| `weddings` | `_id`, `name`, `slug`, `defaultLocale`, `overallBudget`, `createdAt` | One workspace in the initial product experience |
| `users` | `_id`, `email`, `name`, `authProviderId`, `createdAt` | Couple accounts; passwords are not stored if using managed auth |
| `weddingMembers` | `weddingId`, `userId`, `role`, `status` | Couple membership; helper roles can be added later |
| `events` | `weddingId`, `name`, `startsAt`, `endsAt`, `timezone`, `venue`, `directions`, `details`, `youtubeUrl`, `status` | Event details and optional livestream link |
| `guests` | `weddingId`, `name`, `email`, `group`, `notes`, `status` | Guest directory; do not collect unnecessary personal data |
| `eventInvitations` | `weddingId`, `eventId`, `guestId`, `tokenHash`, `tokenStatus`, `sentAt`, `rsvpStatus`, `plusOne`, `respondedAt` | One invitation membership per guest/event; allows different lists |
| `budgetItems` | `weddingId`, `category`, `description`, `plannedAmount`, `actualAmount`, `vendorId`, `notes` | No payment transactions |
| `tasks` | `weddingId`, `title`, `assigneeUserId`, `dueAt`, `status`, `notes` | Assigned between partners |
| `vendors` | `weddingId`, `name`, `category`, `email`, `phone`, `notes` | Contact reference for budget items |
| `photoSubmissions` | `weddingId`, `eventId`, `guestId`, `cloudinaryPublicId`, `status`, `submittedAt`, `reviewedBy`, `reviewedAt` | Status: pending, approved, rejected, removed |
| `emailEvents` | `weddingId`, `eventId`, `guestId`, `kind`, `providerMessageId`, `status`, `sentAt`, `attemptCount` | Avoid duplicate messages and support troubleshooting |
| `auditEvents` | `weddingId`, `actorType`, `actorId`, `action`, `targetType`, `targetId`, `createdAt` | Record sensitive changes such as invite revocation and photo moderation |

### Modeling notes

- Store one `eventInvitations` record per guest per event. This makes event-specific RSVP status and plus-one response explicit.
- Create a unique compound index on `(eventId, guestId)` to prevent duplicate invitation records.
- Add indexes to support common lookups such as `(weddingId, startsAt)`, `(weddingId, email)`, `(eventId, rsvpStatus)`, and token hash.
- Store timestamps in UTC and keep each event’s time zone so guest pages display local event time correctly.
- Save monetary values in a consistent currency and smallest currency unit, or use MongoDB Decimal128. Currency selection and rounding rules remain open.
- Consider separating guest contact records from guest invitation tokens so an invitation can be revoked or reissued without changing guest data.

## 7. Key request and event flows

### 7.1 Guest invitation and RSVP

1. Couple creates an event, adds guests, and selects invitees.
2. API creates invitation records and random access tokens; it stores token hashes.
3. API queues or sends an email through Gmail SMTP, or returns a shareable link for the couple to copy.
4. Guest opens link. API validates the token and establishes limited guest access.
5. Guest event page loads only events listed in that invitation scope.
6. Guest submits their own attendance and plus-one response.
7. API validates scope and input, updates that guest-event invitation, and records the response time.
8. Couple dashboard reflects the updated event RSVP counts.

### 7.2 RSVP reminders

1. A scheduled process finds invitations with no response and a valid email address.
2. It checks the event RSVP deadline and reminder policy.
3. It checks the email log to prevent duplicates or exceeding the reminder limit.
4. It sends localized reminder email through Gmail SMTP.
5. It stores the provider result and attempt metadata.

The reminder schedule, deadlines, and whether a couple can manually trigger reminders remain undecided.

### 7.3 Event changes

1. Couple updates an event through the planning UI.
2. API compares changed fields with the previous version.
3. If only excluded dress-code information changed, no guest email is sent.
4. Otherwise, API identifies invited guests with valid email addresses and sends a localized change notice.
5. The API records the change and email delivery results.

Whether updates should be sent automatically or require couple review is undecided.

### 7.4 Photo upload, review, and gallery

1. Invited guest requests upload authorization from the API.
2. API verifies invitation access and returns a short-lived signed Cloudinary upload authorization.
3. Guest uploads directly to Cloudinary; browser never receives Cloudinary account secrets.
4. Guest submits the Cloudinary asset ID to the API.
5. API creates a `pending` photo submission tied to that guest and wedding.
6. Couple reviews it; approval updates the status and makes it eligible for gallery display.
7. Guest gallery API checks invitation access and returns approved images only.

Pending images should not have public delivery URLs. Cloudinary access mode and delivery strategy need to be confirmed against the selected Cloudinary configuration.

### 7.5 Livestream link access

1. Couple saves a YouTube URL on an event.
2. Guest requests the event page.
3. API confirms the guest’s invitation includes that event.
4. API returns the livestream link only to that authorized guest.

The YouTube URL is still shareable after reveal. If stronger access control is required for the video itself, the streaming provider may need to change in a later phase.

## 8. API surface (initial proposal)

Use versioned JSON routes under `/api/v1`. These names are illustrative and can change.

### Couple routes

- `POST /auth/session` and `DELETE /auth/session`
- `GET /wedding` and `PATCH /wedding`
- `GET /events`, `POST /events`, `GET /events/:eventId`, `PATCH /events/:eventId`, `DELETE /events/:eventId`
- `GET /guests`, `POST /guests`, `PATCH /guests/:guestId`, `DELETE /guests/:guestId`
- `PUT /events/:eventId/invitations` to set the event invite list
- `GET /events/:eventId/rsvps`
- `GET /budget-items`, `POST /budget-items`, `PATCH /budget-items/:id`, `DELETE /budget-items/:id`
- `GET /tasks`, `POST /tasks`, `PATCH /tasks/:id`, `DELETE /tasks/:id`
- `GET /vendors`, `POST /vendors`, `PATCH /vendors/:id`, `DELETE /vendors/:id`
- `GET /photo-submissions`, `POST /photo-submissions/:id/approve`, `POST /photo-submissions/:id/reject`

### Guest routes

- `POST /guest-access/redeem` to exchange an invitation token for limited guest access (if using redemption)
- `GET /guest/events`
- `GET /guest/events/:eventId`
- `PUT /guest/events/:eventId/rsvp`
- `POST /guest/events/:eventId/photo-upload-authorization`
- `POST /guest/photo-submissions`
- `GET /guest/photo-gallery`

### Operational routes

- `POST /webhooks/cloudinary` only if the chosen upload workflow requires provider callbacks
- Scheduled job entry point for RSVP reminder processing, protected from public callers

## 9. Security, privacy, and reliability

- Require HTTPS for all application traffic.
- Keep database credentials, email API keys, Cloudinary API secrets, and session-signing secrets in server-side environment configuration.
- Store only hashes of guest invitation tokens; support expiration and revocation.
- Use secure, HTTP-only, same-site cookies for browser sessions when using cookie-based auth.
- Validate request bodies, query parameters, and uploaded file metadata on the server.
- Apply rate limits to guest token redemption, RSVP updates, email-triggering routes, and uploads.
- Limit upload type and file size; consider malware scanning or image moderation controls before gallery approval.
- Use least-privilege credentials for external services and separate development and production credentials.
- Record sensitive administrative actions and relevant email delivery results.
- Back up MongoDB and define a recovery process before launch.
- Avoid logging invitation tokens, session cookies, private image URLs, or unnecessary guest personal details.
- Set a data retention and deletion policy for wedding information and uploaded media.

## 10. Deployment shape

```mermaid
flowchart TB
  User[Browser] --> Edge[Vercel / Next.js]
  Edge -->|HTTPS API requests| API[Node.js Express service]
  API --> DB[(MongoDB Atlas)]
  API --> Cloudinary[Cloudinary]
  API --> Gmail[Gmail SMTP]
  Cron[Scheduled trigger] -->|Protected job request| API
```

- Deploy frontend and API independently so each can be released and scaled separately.
- Use separate development, preview, and production environments.
- Keep environment secrets out of source control and client-side bundles.
- Run database migrations or controlled index setup as part of release management.
- Use health checks and structured server logs for the API.
- Deployment host for the API and scheduled job runner is still to be chosen.

## 11. Failure handling

- **Email provider failure:** keep the wedding data change; record failed delivery and allow a safe retry without sending duplicates.
- **Cloudinary upload failure:** do not create an approved photo record; let the guest retry and clean up abandoned assets as a maintenance task.
- **Database unavailable:** return a clear temporary error; do not claim an RSVP, event update, or photo review succeeded unless persisted.
- **Expired/revoked guest link:** show a clear access-expired page with instructions to contact the couple.
- **Invalid or unauthorized event ID:** return a generic not-found/unauthorized response without disclosing private event data.
- **Scheduled job runs twice:** make reminder processing idempotent using reminder keys or email-event records.

## 12. Open architecture decisions

1. **API framework:** Is Express the selected framework, or should we compare NestJS and Fastify before locking it?
2. **Authentication:** Use a managed authentication service, or implement Node.js sessions and account flows in the app?
3. **Guest links:** Redeem a long-lived invite link into a limited session, or require the invite token on each visit? Should email OTP be required?
4. **API hosting:** Which Node.js host should run Express and scheduled jobs?
5. **Cloudinary privacy:** Which upload and delivery mode will prevent pending photos from being publicly accessible?
6. **Email scheduling:** Which reminder timings, limits, and RSVP deadline behavior should the job enforce?
7. **Event notifications:** Should the couple review and confirm emails before they are sent?
8. **Currency:** What currency/currencies should budget values support?
9. **Data retention:** How long should guest data and photos remain after the wedding?
10. **Expected scale:** What maximum guest count, event count, and photo upload volume should the first release plan for?

## 13. Current agreed direction

- Node.js-centered JavaScript/TypeScript ecosystem.
- Next.js frontend and separate Node.js API are proposed.
- Express is the current proposed API framework.
- MongoDB is selected; MongoDB Atlas is proposed as the managed service.
- Cloudinary is selected for photo handling.
- Gmail SMTP through Nodemailer is used for email; Vercel is proposed for the frontend.
- One wedding workspace, event-specific guests, RSVP, budget tracking without payment processing, private guest access, event livestream links, and approved photo sharing.

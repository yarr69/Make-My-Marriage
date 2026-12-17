# Wedding Management Web App
## MongoDB Database Architecture — Discussion Draft

**Status:** Draft for discussion  
**Version:** 0.1  
**Date:** 13 December 2026  
**Database:** MongoDB, with MongoDB Atlas proposed  
**ODM:** Mongoose proposed for the Node.js API

## 1. Purpose and design goals

This document defines a first-pass data architecture for the wedding management application. The design supports one wedding workspace per couple, many occasions per wedding, different invited guests for each occasion, private RSVP access, budget and task tracking, and moderated photo sharing.

The design uses separate collections for records that can grow independently or need their own access and lifecycle. Small, bounded settings may be embedded inside the wedding document. The API will be the only application component that reads or writes MongoDB.

## 2. Core modeling decisions

- Every wedding-owned record contains a `weddingId` field. The API derives or verifies it from the authenticated couple membership; it never trusts a client-supplied `weddingId` by itself.
- Events and guests are separate documents. Event-specific invitations and responses are represented by a join-like `eventInvitations` collection.
- Photos are stored in Cloudinary. MongoDB stores Cloudinary identifiers, uploader, event association, moderation status, and timestamps, but not image binaries.
- Guest invitation tokens are random secrets. MongoDB stores only a cryptographic hash of each token.
- Dates are stored as BSON Dates in UTC. Each event also stores an IANA time zone for local display.
- Budget values use a consistent currency per wedding in the first release. Store amounts as integer minor units (for example, cents/paise) to avoid floating-point rounding.
- Deletion should usually be soft deletion or archival where history is useful. The policy for full wedding deletion and data retention remains open.

## 3. Collection map

```mermaid
erDiagram
  WEDDINGS ||--o{ WEDDING_MEMBERS : has
  USERS ||--o{ WEDDING_MEMBERS : joins
  WEDDINGS ||--o{ EVENTS : contains
  WEDDINGS ||--o{ GUESTS : maintains
  EVENTS ||--o{ EVENT_INVITATIONS : invites
  GUESTS ||--o{ EVENT_INVITATIONS : receives
  WEDDINGS ||--o{ BUDGET_ITEMS : tracks
  VENDORS o|--o{ BUDGET_ITEMS : associated
  WEDDINGS ||--o{ TASKS : plans
  USERS o|--o{ TASKS : assigned
  WEDDINGS ||--o{ PHOTO_SUBMISSIONS : collects
  EVENTS o|--o{ PHOTO_SUBMISSIONS : groups
  GUESTS o|--o{ PHOTO_SUBMISSIONS : uploads
  WEDDINGS ||--o{ EMAIL_EVENTS : logs
  WEDDINGS ||--o{ AUDIT_EVENTS : records
```

References use MongoDB `ObjectId` values. Avoid embedding unbounded arrays such as all guests, invitations, RSVP history, photos, email attempts, or audit events inside a wedding document.

## 4. Collection definitions

### 4.1 `weddings`

One workspace-level record. Keep global settings and basic summaries here; event, guest, and finance detail belong in their own collections.

```js
{
  _id: ObjectId,
  name: "Asha & Rohan",
  slug: "asha-rohan-2027",
  defaultLocale: "en",        // en | hi
  currency: "INR",             // one currency per wedding in v1 (proposed)
  overallBudgetMinor: 25000000, // optional; paise for INR
  status: "active",            // active | archived
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- Unique `{ slug: 1 }` if wedding slugs are used in URLs.
- `{ status: 1, updatedAt: -1 }` only if the product later needs workspace listing/admin queries.

### 4.2 `users`

Couple account profile and authentication-provider mapping. If a managed identity provider is selected, store its stable subject identifier and do not store the password in this collection.

```js
{
  _id: ObjectId,
  email: "person@example.com",
  emailNormalized: "person@example.com",
  name: "Asha",
  authProvider: "chosen-provider",
  authSubject: "provider-user-id",
  preferredLocale: "en",
  status: "active",
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- Unique `{ emailNormalized: 1 }` if one account per normalized email is required.
- Unique `{ authProvider: 1, authSubject: 1 }` for external identity mapping.

Authentication provider choice is not yet finalized.

### 4.3 `weddingMembers`

Connects couple accounts to a wedding. The first release supports two equal partners. A role field leaves room for controlled helper roles later, but helper permissions must be designed before enabling them.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  userId: ObjectId,
  role: "partner",             // partner in v1
  status: "active",            // invited | active | revoked
  invitedAt: Date,
  joinedAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- Unique `{ weddingId: 1, userId: 1 }`.
- `{ userId: 1, status: 1 }` for loading the signed-in user's workspace.

### 4.4 `events`

One document per occasion. Event-specific guest membership is not embedded here.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  name: "Mehndi",
  startsAt: Date,
  endsAt: Date,                 // optional
  timeZone: "Asia/Kolkata",
  venue: {
    name: "Garden Hall",
    address: "...",
    directionsUrl: "..."
  },
  details: {
    en: "...",
    hi: "..."
  },
  youtubeUrl: "https://www.youtube.com/watch?v=...", // optional
  rsvpDeadline: Date,           // optional; policy open
  status: "planned",           // planned | cancelled | completed | archived
  createdAt: Date,
  updatedAt: Date,
  archivedAt: Date              // optional
}
```

**Indexes**

- `{ weddingId: 1, startsAt: 1 }` for event lists and dashboard.
- `{ weddingId: 1, status: 1, startsAt: 1 }` if event status filtering is frequent.

The `youtubeUrl` is returned only after guest invitation authorization. It is not a guarantee that a YouTube Unlisted link cannot be reshared.

### 4.5 `guests`

A reusable guest directory. Guest contact data is not included in guest-facing responses.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  name: "Ravi Sharma",
  email: "ravi@example.com",   // optional
  emailNormalized: "ravi@example.com", // optional, normalized for matching
  group: "Groom family",       // optional label
  notes: "...",                // couple-only
  status: "active",            // active | archived
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- `{ weddingId: 1, status: 1, name: 1 }` for guest list browsing.
- `{ weddingId: 1, emailNormalized: 1 }` for lookup and duplicate warnings; uniqueness should be decided because multiple guests may share an email address.

### 4.6 `eventInvitations`

One document per guest per event. It combines invitation delivery state and that guest's response for the event. This collection is central to event-specific access and RSVP.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,
  guestId: ObjectId,
  invitationStatus: "created",  // created | sent | revoked
  rsvpStatus: "no_response",   // no_response | attending | not_attending
  plusOne: false,
  tokenHash: "sha256-or-stronger-hash",
  tokenExpiresAt: Date,         // optional
  tokenRevokedAt: Date,         // optional
  invitedAt: Date,
  lastSentAt: Date,
  respondedAt: Date,
  reminderCount: 0,
  lastReminderAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- Unique `{ eventId: 1, guestId: 1 }` to prevent duplicate invitations for one event.
- `{ weddingId: 1, eventId: 1, rsvpStatus: 1 }` for RSVP counts and no-response lists.
- Unique sparse `{ tokenHash: 1 }` for guest-link lookup.
- `{ invitationStatus: 1, rsvpStatus: 1, lastReminderAt: 1 }` for reminder candidate selection.
- TTL index on `tokenExpiresAt` only if expired token records may be removed. Prefer retaining revoked invitation records for history and auditing; token expiry need not delete the RSVP record.

**Plus-one representation:** v1 records a boolean because a name is not required and the current assumption is at most one plus-one. If guest-specific allowances or multiple plus-ones are introduced, replace this with an allowed count and response count.

**Invitation link design:** Generate a cryptographically random token, show it only in the link, store its hash, and support revocation/rotation. The API must verify that the invitation is active and that the token maps to the requested guest/event scope.

### 4.7 `budgetItems`

One document per cost line. Keep planned and actual values independent; payment status is not included unless the couple selects it later.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  category: "Catering",
  description: "Mehndi lunch",
  plannedAmountMinor: 1800000,
  actualAmountMinor: 1750000,
  vendorId: ObjectId,            // optional reference
  notes: "...",
  status: "active",             // active | archived
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- `{ weddingId: 1, status: 1, category: 1 }` for budget views.
- `{ weddingId: 1, vendorId: 1 }` if vendor-linked cost queries are needed.

All amounts use the wedding's currency and smallest unit. The currency code lives on `weddings`; changing it after budget entries exist should be restricted or require conversion handling.

### 4.8 `vendors`

Contact and notes only in v1. Payment processing and contract management are out of scope.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  name: "Lotus Catering",
  category: "Caterer",
  email: "contact@example.com",
  phone: "+91...",
  notes: "...",
  status: "active",             // active | archived
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- `{ weddingId: 1, status: 1, name: 1 }`.

### 4.9 `tasks`

Planning work assigned between the partners.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  title: "Confirm photographer",
  description: "...",
  assigneeUserId: ObjectId,       // optional
  dueAt: Date,                    // optional
  status: "todo",                // todo | in_progress | done | cancelled
  createdByUserId: ObjectId,
  completedAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- `{ weddingId: 1, status: 1, dueAt: 1 }` for task dashboard.
- `{ weddingId: 1, assigneeUserId: 1, status: 1 }` for assigned work.

### 4.10 `photoSubmissions`

Photo metadata and moderation state. The binary asset lives in Cloudinary.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,              // optional
  guestId: ObjectId,
  cloudinaryAssetId: "asset-id",
  cloudinaryPublicId: "wedding/...",
  resourceType: "image",
  format: "jpg",
  bytes: 1234567,
  width: 1920,
  height: 1080,
  status: "pending",              // pending | approved | rejected | removed
  uploadedAt: Date,
  reviewedByUserId: ObjectId,
  reviewedAt: Date,
  rejectionReason: "...",         // optional, couple-only
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- `{ weddingId: 1, status: 1, uploadedAt: -1 }` for moderation queue.
- `{ weddingId: 1, eventId: 1, status: 1, uploadedAt: -1 }` for event gallery.
- `{ weddingId: 1, guestId: 1, uploadedAt: -1 }` for a guest's uploads.
- Unique `{ cloudinaryAssetId: 1 }` to avoid duplicate asset records.

Only `approved` records can be returned by the guest gallery API. A rejection reason is never returned to guests.

### 4.11 `emailEvents`

Delivery and reminder activity. Avoid putting full email contents or invitation tokens in logs.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  eventId: ObjectId,              // optional
  guestId: ObjectId,              // optional
  invitationId: ObjectId,         // optional
  kind: "invitation",             // invitation | reminder | event_update
  dedupeKey: "...",
  provider: "gmail_smtp",
  providerMessageId: "...",
  status: "sent",                 // queued | sent | delivered | bounced | failed
  attemptCount: 1,
  lastErrorCode: "...",           // optional, sanitized
  createdAt: Date,
  updatedAt: Date
}
```

**Indexes**

- Unique `{ dedupeKey: 1 }` to prevent duplicate sends for the same trigger.
- `{ weddingId: 1, eventId: 1, createdAt: -1 }` for support and audit views.
- `{ status: 1, createdAt: 1 }` if a retry worker polls failed or queued messages.

### 4.12 `auditEvents`

Append-only record of security and moderation actions. Avoid logging secret values or full guest PII.

```js
{
  _id: ObjectId,
  weddingId: ObjectId,
  actorType: "user",              // user | guest | system
  actorId: ObjectId,               // optional
  action: "photo.approved",
  targetType: "photoSubmission",
  targetId: ObjectId,
  metadata: { eventId: ObjectId }, // non-sensitive context only
  createdAt: Date
}
```

**Indexes**

- `{ weddingId: 1, createdAt: -1 }`.
- `{ targetType: 1, targetId: 1, createdAt: -1 }` for a target's audit trail.

## 5. Relationships and authorization scope

- `weddingMembers` proves a couple user's access to a wedding.
- `events.weddingId` and `guests.weddingId` define workspace ownership.
- `eventInvitations` joins one guest to one event and grants guest access to that event.
- `photoSubmissions` references the uploader and optional event, and must match the same wedding.
- `budgetItems.vendorId` may reference a vendor in the same wedding.

The API should verify referenced documents belong to the same wedding on every write. For example, an event ID and guest ID in an invitation must both resolve to the same `weddingId`.

## 6. Mongoose and database validation

- Define Mongoose schemas with required fields, enums, bounds, and immutable ownership fields where practical.
- Validate incoming API payloads with Zod before calling Mongoose; Mongoose validation is a second boundary, not the only request validation.
- Use MongoDB collection validators for critical invariants where the team wants database-level protection across scripts or future services.
- Do not allow clients to write `weddingId`, approval status, token hashes, role, or email delivery state directly.
- Use explicit update allowlists to prevent mass assignment.
- Use transactions only where multiple documents must change together and the deployment supports them. Design ordinary operations to be idempotent and recoverable.

## 7. Query patterns and index plan

| User action | Query pattern | Supporting index |
|---|---|---|
| Load couple dashboard events | Find events by wedding, ordered by start time | `events: { weddingId, startsAt }` |
| Show guest list for an event | Find invitations by event and join guest display fields | `eventInvitations: { weddingId, eventId, rsvpStatus }`, guest `_id` lookup |
| Find unanswered invites | Query event invitations with `rsvpStatus: no_response` | `eventInvitations: { weddingId, eventId, rsvpStatus }` |
| Resolve guest link | Find active invitation by token hash | Unique sparse `tokenHash` |
| Load budget summary | Aggregate active items by wedding and sum planned/actual minor amounts | `budgetItems: { weddingId, status, category }` |
| Load photo moderation queue | Find pending photos by wedding, newest first | `photoSubmissions: { weddingId, status, uploadedAt }` |
| Load approved gallery | Find approved photos by wedding/event, newest first | `photoSubmissions: { weddingId, eventId, status, uploadedAt }` |
| Find reminder candidates | Query unanswered invitations subject to deadline and last reminder | RSVP/reminder compound index; exact fields depend on policy |

Use projections to return only required fields, especially on guest-facing routes. Use pagination for guests, submissions, email history, and audits.

## 8. Consistency and lifecycle

### RSVP writes

Update the relevant `eventInvitations` document atomically. If tracking a separate RSVP history is later required, add an append-only response-history collection rather than embedding an unbounded history array.

### Invitation sending

Create or update the invitation record before sending email. Record provider attempts in `emailEvents`. A retry must use the same deduplication key for one logical send operation.

### Event changes

Update the event record first, then create a durable notification job/outbox record in the same transaction if available. A worker sends emails and updates delivery records. For a small first release, a simpler persisted pending-notification collection may be used; do not depend solely on an in-memory background task that can disappear on restart.

### Photo moderation

The photo record transitions from `pending` to `approved` or `rejected`, and may later move to `removed`. The API must check this state before issuing a delivery URL. If moderation rejects or removes an image, do not serve it in the guest gallery.

### Archival and deletion

Archiving a wedding should block new invitations and uploads while retaining data for the retention period. Hard deletion must also delete or schedule deletion of Cloudinary assets and remove PII. Retention duration and whether a couple can export their data remain open decisions.

## 9. Privacy and security requirements

- Scope every query by `weddingId` for couple operations and by authorized `eventId` for guest operations.
- Never return guest email, internal notes, token hashes, Cloudinary secrets, rejection notes, or other guests' RSVP details in a guest response.
- Generate guest tokens using a cryptographically secure random source; store a one-way hash and support revocation.
- Limit guest-link exposure in logs, analytics, browser referrers, and email tracking.
- Use an allowlist of fields guests can change, limited to their RSVP and plus-one answer.
- Keep pending Cloudinary assets private and use signed upload/delivery mechanisms with short expiry where supported by the chosen configuration.
- Apply rate limits to token redemption, RSVP writes, and upload authorization.
- Use TLS and credentials with minimum required privileges.
- Back up MongoDB and set a recovery objective before production launch.
- Define data retention, account closure, and wedding deletion procedures before launch.

## 10. Environment and operational setup

- Separate MongoDB Atlas projects or databases for development, preview, and production.
- Keep database connection strings in server-side environment variables.
- Apply indexes through a version-controlled setup or migration process; review index changes before production.
- Monitor database availability, query latency, connection pool saturation, storage use, and backup status.
- Use bounded connection pools in the Node.js API and reuse the Mongoose connection rather than connecting per request.
- Avoid large unbounded queries; paginate and project fields.
- Enable automated backups appropriate to the production plan and periodically verify a restore procedure.

## 11. Open decisions

1. Should MongoDB Atlas be the confirmed managed database provider?
2. Is one currency per wedding enough for the first release, and which currency is the default?
3. Can multiple guests share one email address? Should duplicate emails be blocked or only flagged?
4. Should invite links expire automatically, or remain active until revoked?
5. Do we want email verification or one-time codes before a guest can RSVP?
6. Is one plus-one the limit, or should the couple set an allowance for each invitation?
7. Should event-change notifications use an outbox/worker from the first release, or a simpler persisted queue?
8. How long should guest records, invitation records, and photos be retained after the wedding?
9. Should couples be able to export their wedding data before deletion?
10. What guest, event, and photo volume should the initial design target?

## 12. Decisions already reflected

- MongoDB is the chosen database technology.
- Node.js/TypeScript is the chosen application ecosystem; Mongoose is proposed for MongoDB access.
- One wedding workspace is supported in the first release.
- Guest invitations and RSVP responses are per event.
- Guest RSVP is self-service, with an optional plus-one response and no required plus-one name.
- Budget tracking is included without payment processing.
- Cloudinary is selected for photos; uploads remain pending until couple approval.
- Only invited guests can access guest event and photo experiences.

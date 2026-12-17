# Wedding Management Web App
## API Design Architecture — Discussion Draft

**Status:** Draft for discussion  
**Version:** 0.1  
**Date:** 13 December 2026  
**Runtime:** Node.js and TypeScript  
**API framework:** Express proposed  
**Database:** MongoDB with Mongoose proposed

## 1. Purpose

This document defines the first-pass HTTP API for the wedding management application. The API is the security and business-rule boundary between the Next.js web app, MongoDB, Gmail SMTP, and Cloudinary.

Couple routes manage one wedding workspace. Guest routes are scoped to the invitation used to access them. The browser never connects directly to MongoDB and never receives provider secrets.

## 2. API principles

- Use HTTPS and JSON for application endpoints.
- Prefix application routes with `/api/v1`.
- Use resource-oriented paths and standard HTTP methods.
- Validate every request on the server using shared TypeScript/Zod schemas.
- Authenticate the caller and authorize wedding/event scope on every protected request.
- Return only fields needed by the caller; guest responses must not expose other guests' details.
- Use ISO 8601 UTC timestamps in API responses; event records include an IANA time zone for display.
- Use integer minor currency units for budget amounts, paired with a currency code.
- Paginate list endpoints that may grow; do not return unbounded guest, email, or photo lists.
- Make retryable actions idempotent where possible, especially email jobs and invitation operations.

## 3. Base URL and conventions

Example base path:

```text
https://api.example.com/api/v1
```

The deployed host is still undecided. In local development, the web app may proxy `/api/*` to the API service.

### Request headers

```text
Content-Type: application/json
Accept: application/json
Authorization: Bearer <session-or-guest-token>  // only if bearer auth is chosen
Idempotency-Key: <opaque-client-generated-key> // for selected mutation requests
```

If cookie sessions are selected, use secure, HTTP-only, same-site cookies and CSRF protection for state-changing browser requests instead of browser-managed bearer tokens.

### Response envelope

Successful responses return the resource or result directly, with a request ID header for support and logs. Lists include pagination metadata.

```json
{
  "data": {
    "id": "...",
    "name": "Mehndi"
  }
}
```

Paginated response:

```json
{
  "data": [],
  "page": {
    "limit": 25,
    "nextCursor": "opaque-cursor-or-null"
  }
}
```

### Error format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields need attention.",
    "fieldErrors": {
      "startsAt": "Choose a valid event time."
    },
    "requestId": "req_..."
  }
}
```

Do not return stack traces, database errors, secrets, token values, or private resource existence details in production responses.

## 4. Authentication and authorization

### Couple access

- Couple members authenticate using the selected account/session solution.
- The API resolves the user and their active `weddingMembers` record.
- The API determines `weddingId` from membership, rather than trusting a body or query parameter.
- Both partners have equal permissions in v1.

### Guest access

- A guest invitation link contains a high-entropy secret token.
- The API hashes and looks up the token, checks invitation status, expiry, and revocation state, then issues a limited guest session or scopes the request to the invitation.
- A guest can access only events attached to their active invitations.
- Guest endpoints allow only that guest’s own RSVP and photo upload actions.
- Guest routes must not permit arbitrary `guestId`, `weddingId`, or `eventId` changes to expand access.

### Authorization middleware

Proposed Express middleware layers:

1. Request ID, logging context, and security headers.
2. Rate limit and parse request.
3. Authenticate couple or guest session.
4. Resolve wedding or invitation scope.
5. Validate request schema.
6. Run route handler and domain service.
7. Map domain errors to stable API errors.

## 5. Route groups

All endpoints below are proposals. IDs are MongoDB ObjectIds serialized as strings.

### 5.1 Authentication and account

| Method | Path | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/session` | Public | Sign in, if app-managed authentication is chosen |
| `DELETE` | `/auth/session` | Couple | End current session |
| `GET` | `/auth/me` | Couple | Return current user and wedding membership |
| `POST` | `/auth/invitations` | Couple | Invite second partner to the wedding workspace |
| `POST` | `/guest-access/redeem` | Public with invitation token | Redeem guest link for a limited guest session, if using redemption |
| `DELETE` | `/guest-access/session` | Guest | End guest session |

If a managed identity provider is selected, the login endpoint may be replaced with provider callback/token verification routes.

### 5.2 Wedding workspace

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/wedding` | Couple | Get wedding settings and summary |
| `PATCH` | `/wedding` | Couple | Update wedding name, locale, currency, and overall budget |
| `GET` | `/dashboard` | Couple | Get upcoming events, RSVP summary, budget totals, and open tasks |

The API should calculate dashboard summaries from authorized records and return only data needed for the dashboard.

### 5.3 Events

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/events` | Couple | List wedding events |
| `POST` | `/events` | Couple | Create event |
| `GET` | `/events/:eventId` | Couple | Get event details |
| `PATCH` | `/events/:eventId` | Couple | Update event; trigger or queue guest update emails per policy |
| `DELETE` | `/events/:eventId` | Couple | Archive/cancel event; hard deletion policy TBD |
| `GET` | `/events/:eventId/invitations` | Couple | List invited guests and RSVP status |
| `PUT` | `/events/:eventId/invitations` | Couple | Replace or reconcile invite list for an event |
| `POST` | `/events/:eventId/invitations/:guestId/resend` | Couple | Resend invitation email |
| `POST` | `/events/:eventId/reminders` | Couple | Send reminders or enqueue them, if manual reminders are supported |

`PUT` invitation-list behavior needs agreement: replace the complete list, or accept a set of add/remove operations. The latter reduces accidental removal risk.

### 5.4 Guests

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/guests` | Couple | Search and paginate guest directory |
| `POST` | `/guests` | Couple | Add guest |
| `GET` | `/guests/:guestId` | Couple | Get guest profile and event invitation summary |
| `PATCH` | `/guests/:guestId` | Couple | Update guest details |
| `DELETE` | `/guests/:guestId` | Couple | Archive guest or remove future invitations |
| `POST` | `/guests/import` | Couple (future) | Import guest list from spreadsheet; not committed for v1 |

### 5.5 Guest event pages and RSVPs

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/guest/events` | Guest | List only events the guest is invited to |
| `GET` | `/guest/events/:eventId` | Guest | Get authorized event details and livestream link if configured |
| `PUT` | `/guest/events/:eventId/rsvp` | Guest | Set own attendance and plus-one response |
| `GET` | `/guest/rsvp` | Guest | Get own RSVP state across invited events |

Example RSVP request:

```json
{
  "status": "attending",
  "plusOne": true
}
```

Example response:

```json
{
  "data": {
    "eventId": "...",
    "status": "attending",
    "plusOne": true,
    "respondedAt": "2026-12-13T10:30:00.000Z"
  }
}
```

The guest cannot submit another guest’s response or attendee names. The API checks whether RSVP edits are still allowed under the event deadline policy.

### 5.6 Budget

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/budget/summary` | Couple | Totals by planned/actual and category |
| `GET` | `/budget/items` | Couple | List budget items |
| `POST` | `/budget/items` | Couple | Create budget item |
| `GET` | `/budget/items/:itemId` | Couple | Get item |
| `PATCH` | `/budget/items/:itemId` | Couple | Update item |
| `DELETE` | `/budget/items/:itemId` | Couple | Archive/delete item per policy |

Example create request:

```json
{
  "category": "Catering",
  "description": "Mehndi lunch",
  "plannedAmountMinor": 1800000,
  "actualAmountMinor": null,
  "vendorId": null,
  "notes": ""
}
```

The wedding currency is returned with amounts. No payment action or payment credentials are accepted.

### 5.7 Tasks and vendors

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/tasks` | Couple | Filter and paginate tasks |
| `POST` | `/tasks` | Couple | Create task |
| `PATCH` | `/tasks/:taskId` | Couple | Update task or mark complete |
| `DELETE` | `/tasks/:taskId` | Couple | Archive/delete task |
| `GET` | `/vendors` | Couple | List vendors |
| `POST` | `/vendors` | Couple | Add vendor |
| `PATCH` | `/vendors/:vendorId` | Couple | Update vendor contact and notes |
| `DELETE` | `/vendors/:vendorId` | Couple | Archive vendor |

### 5.8 Photo uploads, moderation, and gallery

| Method | Path | Access | Purpose |
|---|---|---|---|
| `POST` | `/guest/events/:eventId/photo-upload-authorizations` | Invited guest | Get short-lived Cloudinary upload authorization |
| `POST` | `/guest/photo-submissions` | Invited guest | Register uploaded asset as pending |
| `GET` | `/guest/photo-gallery` | Invited guest | List approved photos only |
| `GET` | `/photo-submissions` | Couple | List pending/approved/rejected submissions with filters |
| `POST` | `/photo-submissions/:photoId/approve` | Couple | Approve photo for gallery |
| `POST` | `/photo-submissions/:photoId/reject` | Couple | Reject photo |
| `POST` | `/photo-submissions/:photoId/remove` | Couple | Remove previously approved photo from gallery |

Upload authorization response should contain only short-lived upload parameters and the allowed target folder/preset. It must never expose the Cloudinary API secret.

### 5.9 Provider webhooks

| Method | Path | Access | Purpose |
|---|---|---|---|
| `POST` | `/webhooks/cloudinary` | Provider signature | Only if the selected upload flow requires callbacks |

The current Gmail SMTP email flow does not use provider webhooks. If a future provider integration adds callbacks, handlers must verify provider signatures, reject replayed or invalid events, and process events idempotently.

## 6. Filtering, sorting, and pagination

Use consistent query parameters:

```text
?limit=25&cursor=<opaque>&status=no_response&search=...&sort=startsAt
```

- Default page size: proposed 25; maximum: proposed 100.
- Prefer cursor pagination for guest lists, invitations, photos, email records, and audit events.
- Whitelist filters and sort keys; never pass arbitrary client fields into MongoDB queries.
- Search should be bounded and scoped to the active wedding.
- Return `nextCursor: null` when no further page exists.

## 7. Validation and domain rules

- Use Zod schemas for request bodies, path IDs, and query parameters.
- Reject unknown or read-only fields rather than silently persisting them.
- Event end time must be after start time if present.
- RSVP status must be one of `attending`, `not_attending`, or `no_response` for couple-side views. Guest updates should generally accept only attending/not attending; clearing a response can be a separate supported behavior.
- Plus-one response must be boolean while the v1 rule is at most one.
- Budget amounts must be non-negative integer minor units.
- Photo approval routes must accept no client-supplied Cloudinary URL or status value; the server changes the status.
- Referenced event, guest, vendor, and task assignee records must belong to the active wedding.
- Event change notifications compare changed fields to the previous record and omit dress-code-only changes per product requirement.

## 8. Idempotency, concurrency, and asynchronous work

- Support `Idempotency-Key` on invitation sends, manual reminders, photo submission registration, and other operations that may be retried.
- Persist email jobs/results so a process restart does not lose reminder or event-update work.
- Use a unique deduplication key for each logical email notification.
- Use conditional updates or document version fields for couple edits where lost updates are possible.
- For a photo moderation request, only allow valid transitions such as `pending → approved`, `pending → rejected`, and `approved → removed`.
- Reminder job runs must be idempotent and check the latest RSVP before sending.

## 9. Rate limits and abuse controls

Proposed limits should be tuned after expected usage is known:

- Guest token redemption: strict per-IP and per-token limits.
- RSVP writes: per guest invitation and IP limits.
- Upload authorization: per guest and wedding limits, plus file type/size restrictions.
- Email-triggering operations: per wedding and recipient limits to prevent accidental bulk sends.
- Login and password reset, if app-managed: standard account abuse protections.

Return `429 TOO_MANY_REQUESTS` with a retry hint where appropriate. Avoid revealing whether a guest email or invitation token exists in public endpoints.

## 10. Error codes

| HTTP status | Example code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Malformed or invalid request |
| `401` | `UNAUTHENTICATED` | Missing or invalid session/token |
| `403` | `FORBIDDEN` | Authenticated but action is not allowed |
| `404` | `NOT_FOUND` | Resource not found or intentionally concealed |
| `409` | `CONFLICT` | Duplicate invite, invalid state transition, or version conflict |
| `410` | `INVITATION_EXPIRED` | Invitation token expired or revoked |
| `413` | `UPLOAD_TOO_LARGE` | File exceeds configured maximum |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | File or request type not allowed |
| `429` | `TOO_MANY_REQUESTS` | Rate limit reached |
| `500` | `INTERNAL_ERROR` | Unexpected server error |
| `503` | `DEPENDENCY_UNAVAILABLE` | Temporary database or provider outage |

## 11. Open API decisions

1. Use cookie sessions, bearer tokens, or managed identity provider sessions for the couple?
2. Should a guest invitation link be exchanged for a limited session, and should email OTP be required?
3. Should invitation-list updates be replace-all or explicit add/remove operations?
4. Should event change emails send automatically or require couple confirmation?
5. Do couples need a manual “send reminder” action as well as scheduled reminders?
6. Should guest RSVP remain editable after the event deadline, and by whom?
7. Should file uploads use direct signed Cloudinary uploads or pass through the API server?
8. What is the maximum photo file size and allowed image format list?
9. Which API host will run Express and scheduled jobs?
10. What pagination defaults and guest/email search behavior are preferred?

## 12. Decisions already reflected

- Node.js and TypeScript are the selected application ecosystem.
- Express is the proposed API framework.
- MongoDB is the selected database technology; Mongoose is proposed.
- Cloudinary is selected for photo management; Gmail SMTP via Nodemailer is used for email.
- Couple and guest APIs are separated by scope.
- Guest access is limited to invited events; RSVP is self-service with optional plus-one.
- Budget endpoints track amounts only and do not process payments.
- Pending photo uploads are hidden until couple approval.
- Event-change emails exclude dress-code-only changes.

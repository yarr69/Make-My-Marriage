# Make My Marriage product guide

This guide describes the working couple, team, and guest flows in the current product.

## Couple accounts and workspace access

1. Create an account at `/{locale}/sign-up`, then open `/{locale}/dashboard` and create the wedding workspace.
2. The workspace creator is partner 1. From the overview, invite the other partner by email. They must sign in with the verified email address that received the invitation. This creates partner 2; the workspace supports one or two partner accounts.
3. Both partners have planning access. You can also share one partner login, but separate accounts provide separate sign-in and audit identities.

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

Invitations are sent from the configured Gmail account to guest, partner, admin, and manager email addresses. Configure `WEB_ORIGIN` to the public web app origin and `NEXT_PUBLIC_API_URL` to the API base URL in each environment.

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

Guests open their private invitation link, choose an event, and use **Upload photos**. Uploads must be images under 10 MB. Each submission stays private and pending until a partner or manager reviews it in **Photos**. Approved photos appear in the guest gallery.

To enable uploads, configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `CLOUDINARY_UPLOAD_PRESET`. The preset must support signed authenticated uploads, supported image formats, and a 10 MB limit. The API verifies the uploaded asset before accepting it. Without these credentials, the guest page reports that photo storage is unavailable.

## Other planning areas

- **Overview:** workspace counts, upcoming events, budget summary, and partner invitation.
- **Run sheet:** an event-grouped wedding-day timeline with event-time-zone-aware editing, assigned leads, vendor contacts, locations, notes, and completion status.
- **Events:** event details, RSVP deadlines, invitation lists, and RSVP reopening.
- **Guests:** guest directory and private invitation-link replacement.
- **Budget, Tasks, Vendors:** shared planning records for both partners and authorized team members.
- **Photos:** approve or reject guest uploads, and remove a previously approved image from the gallery.

## Local development

Copy `.env.example` to `.env`, set the Clerk and MongoDB values, then run `npm run dev`. The web app uses port 3000 when available; Next.js can fall back to another local port. Development API CORS accepts local loopback ports. Production CORS accepts only the exact `WEB_ORIGIN`.

# Wedding Management Web App
## Product Requirements Document — Discussion Draft

**Status:** Draft for discussion  
**Version:** 0.1  
**Date:** 13 December 2026

## 1. Product summary

A mobile-friendly web application that helps a couple plan one wedding, coordinate multiple occasions with different guest lists, track the budget, and share event information with invited guests. The couple is the primary user. Guests can view the events they are invited to, RSVP, access an event livestream link, and contribute photos after the wedding.

The first release focuses on planning and coordination. It tracks budget amounts but does not collect or process payments.

## 2. Goals

- Give both partners one shared place to organize wedding events and planning work.
- Make it easy to maintain a different invite list for every occasion.
- Let invited guests see relevant event information and respond without needing a planning account.
- Track planned and actual wedding costs without payment processing.
- Support English and Hindi across planning and guest experiences.
- Offer private-by-default guest pages and photo submissions, with couple approval before photos are displayed.

## 3. Users and access

### Couple
Both partners have equal access to the wedding workspace. They can manage events, guests, budget, tasks, vendors, livestream links, event updates, and photo approvals.

### Optional helpers
Family members or a planner may help, but their exact permissions are undecided. A role-based helper account is a potential feature; it is not required for the first release until permissions are agreed.

### Invited guests
Guests use private invitation links or email links to view the events they are invited to. They do not need access to the couple’s planning workspace. A guest can RSVP for themselves and indicate whether they are bringing a plus-one; a plus-one’s name is not required.

## 4. Product scope

### In scope for the first release

- One wedding per workspace.
- Multiple occasions, each with its own event details and invite list.
- Guest directory and event-specific invitations.
- Shareable private links and email invitations.
- Guest RSVP and plus-one response.
- RSVP follow-up reminders.
- Wedding budget tracking, without payment processing.
- Basic task and vendor management.
- Email notifications for event detail changes, excluding dress-code changes.
- Per-event private YouTube livestream link.
- Guest photo uploads, restricted to invited guests, with couple approval before publication.
- English and Hindi language switching.
- Responsive web experience, designed for phone use as well as desktop.

### Out of scope for the first release

- Payment collection, invoicing, or payment processing.
- Detailed seating charts and table assignments.
- A native iOS or Android application.
- Multiple weddings managed in one workspace.
- Guest dietary or accessibility preference collection.
- Dress-code change notifications.
- Automatic messaging through WhatsApp or SMS.

## 5. Core user journeys

### Couple setup and planning
1. One partner creates a wedding workspace and invites the other partner.
2. The couple adds occasions and enters dates, times, venues, directions, and event details.
3. They add guests and select invitees separately for each event.
4. They share event links or send email invitations.
5. They review RSVPs, send reminders, and update event information as needed.
6. They track budget items, tasks, and vendor details in the workspace.
7. After the wedding, they review photo submissions and approve selected photos for the guest gallery.

### Guest invitation and RSVP
1. A guest opens a private invitation link.
2. The page shows only the event or events associated with that invitation.
3. The guest selects attendance for each invited event and indicates whether they will bring a plus-one.
4. The guest can return to the link to review event details and updates.
5. If the guest has not responded, the app may send a reminder email.

### Livestream viewing
1. The couple adds a YouTube link to an event.
2. An invited guest opens that event page and sees a “Watch live” action when the link is available.
3. The link is shown only after the guest passes the app’s invitation access check.

**Known limitation for discussion:** if the stream is configured as YouTube Unlisted, anyone who obtains the YouTube URL may share it outside the app. The app can restrict where it displays the link, but YouTube’s link itself may not enforce the wedding guest list.

### Photo sharing
1. An invited guest opens the wedding’s private photo-sharing area.
2. The guest uploads photos and associates them with an event where appropriate.
3. Submissions remain pending and are not shown in the guest gallery.
4. Either partner reviews and approves or rejects each submission.
5. Approved photos appear to invited guests; rejected photos remain hidden.

## 6. Functional requirements

### 6.1 Wedding workspace and partner access
- The product shall support one wedding per workspace in the first release.
- Both partners shall be able to access and edit the same wedding workspace.
- The product shall provide a wedding overview with upcoming events, RSVP progress, budget summary, and outstanding tasks.
- The couple shall be able to select English or Hindi.

### 6.2 Event management
- The couple shall be able to create, edit, and archive events.
- Each event shall support a name, date, start time, optional end time, venue, address or directions, general details, and optional YouTube livestream URL.
- Common event types may include haldi, mehndi, sangeet, ceremony, and reception; the couple shall also be able to enter a custom event name.
- The couple shall be able to select guests independently for each event.
- Changes to event details shall trigger email updates to the guests invited to that event, except changes limited to dress-code information.

### 6.3 Guest management and invitations
- The couple shall be able to add, edit, and remove guest records.
- Guest records should support name, email address when available, and optional grouping or notes.
- The couple shall be able to invite a guest to one or more events independently.
- The product shall create private, shareable invitation links.
- The couple shall be able to send invitations by email.
- Private links shall be revocable or replaceable if shared unintentionally.
- Guests shall see only events attached to their invitation access.

### 6.4 RSVP and plus-ones
- A guest shall be able to respond for themselves, not for an entire household.
- A guest shall be able to choose attendance separately for each event they are invited to.
- A guest shall be able to indicate whether they are bringing a plus-one.
- A plus-one name shall not be required in the first release.
- The couple shall be able to see response status by event, including invited, attending, not attending, and no response.
- The product shall support email reminders to guests who have not responded. Reminder timing and limits remain to be decided.

### 6.5 Budget
- The couple shall be able to create budget categories and budget items.
- Budget items shall support a description, category, planned amount, actual amount, optional vendor, and notes.
- The dashboard shall summarize planned and actual totals and remaining budget, where an overall budget has been set.
- The product shall not process, receive, or transmit payments.
- Whether to track paid/unpaid status or due dates is an open decision.

### 6.6 Tasks and vendors
- The couple shall be able to create tasks with a title, due date, status, notes, and assigned partner.
- The couple shall be able to save vendor name, category, contact information, and notes.
- Vendor payments or contract management are not included unless later agreed.

### 6.7 Email notifications
- The product shall support invitation emails, RSVP reminders, and event detail update emails.
- Update emails shall exclude changes that only concern dress code.
- The product should record email send status and avoid duplicate reminders.
- Email templates shall support English and Hindi.
- Exact reminder schedule, email sender identity, and delivery-failure behavior remain open decisions.

### 6.8 Livestream
- The couple shall be able to add one YouTube URL per event.
- The app shall show the livestream action only to guests invited to that event.
- The couple shall be able to add optional viewing instructions.
- Whether the link appears immediately or only near the event time remains open.

### 6.9 Photo sharing
- Only invited guests shall be allowed to access photo submission and gallery pages.
- Uploaded photos shall be private and pending review by default.
- Either partner shall be able to approve or reject a submission.
- Only approved photos shall appear in the guest gallery.
- The couple shall be able to remove an approved photo later.
- Upload limits, supported file types, storage retention, and whether guests can download images remain open decisions.

### 6.10 Language and responsive experience
- The user shall be able to switch between English and Hindi.
- Language switching shall be available on couple and guest pages.
- Guest invitation, RSVP, and event details shall be usable on mobile browsers.
- User-entered event content may need separate English and Hindi versions; the editing approach remains open.

## 7. Proposed Node.js-centered technology stack

The product will use JavaScript and TypeScript across the application, with Node.js as the server runtime. TypeScript is proposed for both frontend and backend code so the team can share types and validation rules.

- **Web application:** Next.js with TypeScript for the responsive couple dashboard and guest pages.
- **API backend:** Node.js with Express and TypeScript. The API will handle authentication and authorization, wedding and guest data, RSVP operations, reminders, photo approval, and integrations.
- **Database:** MongoDB Atlas with Mongoose for schemas, data models, and database access.
- **Validation:** Zod for validating API inputs and form data, with shared schemas where practical.
- **Photo management:** Cloudinary Node.js SDK. Uploads should use server-authorized signed upload parameters; pending photos must not be publicly visible until approved.
- **Email:** Nodemailer with Gmail SMTP for invitations, RSVP reminders, and event updates.
- **Language support:** `next-intl` for English and Hindi in the Next.js app; email templates will have English and Hindi versions.
- **Hosting:** Vercel is proposed for the Next.js app. The Node.js API can run as a Node service on a hosting provider that supports long-running Express applications. The provider and deployment arrangement are open choices.
- **Authentication:** Couple accounts will use secure server-managed sessions or an equivalent token approach. The specific authentication library and guest-link verification method remain open decisions.

The expected flow is: browser pages call the Node.js API; the API checks the user's session or guest invitation token; the API reads and writes MongoDB; it sends emails through Gmail SMTP and authorizes Cloudinary uploads. Secrets for MongoDB, Gmail, and Cloudinary stay on the server.

This is the proposed stack direction. Node.js-centered development is selected; specific framework and provider choices can still be adjusted during discussion.
## 8. Privacy and access requirements

- Planning data shall be accessible only to the couple and any helpers explicitly authorized later.
- Guest links shall use hard-to-guess tokens and shall be revocable.
- A guest invitation shall not expose another guest’s contact details or RSVP.
- A guest shall only see events they are invited to.
- Photo uploads shall remain private until approved.
- Livestream URLs shall only be displayed to invited guests in the app, subject to the YouTube link-sharing limitation above.
- The product shall collect only the guest information needed for invitations and planning.

## 9. Success measures

Initial measures to evaluate whether the first release is useful:

- A couple can create events and assign different invite lists without assistance.
- Guests can open an invitation and submit an RSVP on a phone without creating a planning account.
- The couple can quickly identify who has not responded to each event.
- The couple can compare planned and actual spending from the budget view.
- Guest event pages do not reveal uninvited events or other guests’ details.
- Photo uploads stay hidden until approved.

Numeric targets and analytics requirements are open decisions.

## 10. Open questions for discussion

1. **Who can edit?** Should family or a planner be invited as a viewer, editor, or not at all in the first release?
2. **Guest link protection:** Should guests open a link directly, or should the link also require an email verification or one-time code?
3. **Plus-one rules:** Can every invitee bring one guest, or should the couple set the allowance per guest or event?
4. **RSVP deadline:** Should each event have its own RSVP deadline, and should reminders stop at that deadline?
5. **Budget detail:** Do you want paid/unpaid status, due dates, and who is responsible for a cost?
6. **Event updates:** Should an update email be sent for every detail change, or should the couple preview and send it?
7. **Livestream timing:** Should the Watch Live link appear immediately, on a scheduled date/time, or only when the couple activates it?
8. **Photo gallery:** Can guests download approved photos? How long should uploads and approved photos remain available?
9. **Hindi content:** Should event details be entered separately in each language, or should the couple enter one language and provide translations themselves?
10. **Backend and hosting:** The proposed Node.js API uses Express. Confirm whether this is the framework and hosting arrangement you want.
11. **Authentication and database hosting:** Confirm MongoDB Atlas, and choose how the couple signs in and how guest invitation links are verified.
11. **Launch and scale:** What is the expected maximum guest count and number of events for a typical wedding?
12. **Success targets:** What would make the first version successful for you after one wedding uses it?

## 11. Decisions already agreed

- The product is primarily for the couple, with possible helper participation.
- The first version handles one wedding at a time.
- Guests differ by event; each occasion has its own invite list.
- Invitations use shareable links and email in the first release.
- Guests RSVP for themselves and can choose events separately.
- Plus-ones are allowed; a plus-one name is not required.
- No dietary or accessibility questionnaire is needed.
- Budget tracking is required, but payment processing is not.
- Detailed seating plans are not part of the first release.
- Guests receive event change emails, excluding dress-code-only changes.
- Each event may have its own YouTube livestream link.
- Invited guests can share photos; the couple approves before publication.
- Both partners have equal planning access.
- English and Hindi language switching is required.
- The application is web-based, with mobile usability as a priority.
- MongoDB is the selected database technology.
- Cloudinary is selected for photo management.





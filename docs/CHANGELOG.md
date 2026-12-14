# Product and project change log

This log records major product and architecture changes. It is a concise project history, not a list of every code edit. Add an entry when a change materially affects user-facing behavior, product scope, architecture, security, or operations. Include the date, what changed, and any important impact or follow-up. Keep the newest entry first.

## 14 December 2026 — Public marketing home page

- Replaced the localized root page’s direct dashboard rendering with a public marketing page for **Make My Marriage**, in English and Hindi.
- Added product overview sections for features and the planning flow, with calls to action leading to the couple dashboard. The dashboard remains available at `/{locale}/dashboard`.
- Updated the app brand and page metadata, added translated marketing copy, and introduced responsive landing-page styling.
- Adjusted Mongoose model lookup to use `mongoose.models`.


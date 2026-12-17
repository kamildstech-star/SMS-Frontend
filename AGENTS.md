# SMS frontend guidance

This repository is the Vue/Vite SPA for the School Management System. Work in the requested phase only. Phase 1 covers staff access and the school workspace. Phase 2 adds academic setup and school profile. Phase 3 adds admission workflows, student and guardian records, enrollment history, CSV intake and private document downloads. Phase 4 adds only fees, collections and reconciliation. Phase 5 adds student attendance registers, leave, corrections and reporting. Phase 6 adds staff exam setup, marks, approval, private report cards, and promotions. Do not add Phase 7+ modules (timetable, payroll, portals or transport) without a separate request.

- Keep UI labels in English, with keyboard-operable navigation, readable contrast, labelled controls and sensible phone layouts.
- Use the Laravel API as the source of truth. Use cookie-based Sanctum sessions and never store credentials, reset tokens, or auth tokens in browser persistence. Keep client navigation checks and server authorization complementary.
- Keep auth POST requests and SPA GET routes distinguishable, preferably on one origin. Do not broaden the proxy to unrelated backend routes.
- Keep real school data, credentials, reset links, and .env out of version control. Use fictional data in tests and docs.
- Before handoff, run `npm test` and `npm run build`, and tell the parent which Laravel/SPA flows you actually verified. Use live dev mode for local browser verification.

- Treat the backend fee ledger as authoritative. PKR amounts cross the API as integer paisa; do not round or compute authoritative balances on the client. Keep retries tied to the same approved payload, require explicit billing cutoffs and show preview before invoice posting. Refund and bank settlement actions only record money verified outside the app.

- Never persist student marks, notes or attendance reasons in browser storage. Use the school date and dated enrollments returned by Laravel. Official attendance requires explicit submission; changes use a reason and independent approval. On a version conflict or an unconfirmed write, reload server state instead of replaying automatically.

- Keep exams, result previews, and report cards staff-only. Reset obsolete results on student or exam identity changes and never store exam marks in browser persistence. Send integer hundredths for marks and exact basis points for threshold; rendering must not decide grades or promotions.
- Promotion preview is read-only. Apply only after confirmation and keep the same request and idempotency key if the response is lost.

- Phase 7 explicitly permits the Timetable, Homework and Teacher workspace modules. Keep student self-service, parent access and communication channels out of scope until Phase 8. Homework receipts here are recorded and clearly labelled as staff entries. Use school-local calendar dates and server-confirmed scoped state; never auto-replay teaching writes.

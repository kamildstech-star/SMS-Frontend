# SMS frontend guidance

This repository is the Vue/Vite SPA for the School Management System. Work in the requested phase only. Phase 1 covers staff access and the school workspace. Phase 2 adds academic setup and school profile. Phase 3 adds admission workflows, student and guardian records, enrollment history, CSV intake and private document downloads. Phase 4 adds only fees, collections and reconciliation. Phase 5 adds student attendance registers, leave, corrections and reporting. Phase 6 adds staff exam setup, marks, approval, private report cards, and promotions. Phase 7 adds staff timetable and homework. Phase 8 adds verified family portals and school communication. Phase 9 adds internal HR, employee attendance and leave, and tightly scoped payroll. Do not start Phase 10+ without a separate request.

- Keep UI labels in English, with keyboard-operable navigation, readable contrast, labelled controls and sensible phone layouts.
- Use the Laravel API as the source of truth. Use cookie-based Sanctum sessions and never store credentials, reset tokens, or auth tokens in browser persistence. Keep client navigation checks and server authorization complementary.
- Keep auth POST requests and SPA GET routes distinguishable, preferably on one origin. Do not broaden the proxy to unrelated backend routes.
- Keep real school data, credentials, reset links, and .env out of version control. Use fictional data in tests and docs.
- Before handoff, run `npm test` and `npm run build`, and tell the parent which Laravel/SPA flows you actually verified. Use live dev mode for local browser verification.

- Treat the backend fee ledger as authoritative. PKR amounts cross the API as integer paisa; do not round or compute authoritative balances on the client. Keep retries tied to the same approved payload, require explicit billing cutoffs and show preview before invoice posting. Refund and bank settlement actions only record money verified outside the app.

- Never persist student marks, notes or attendance reasons in browser storage. Use the school date and dated enrollments returned by Laravel. Official attendance requires explicit submission; changes use a reason and independent approval. On a version conflict or an unconfirmed write, reload server state instead of replaying automatically.

- Keep exam drafts and staff previews staff-only. Families may access approved publications only through the scoped Phase 8 portal endpoints. Reset obsolete results on student or exam identity changes and never store exam marks in browser persistence. Send integer hundredths for marks and exact basis points for threshold; rendering must not decide grades or promotions.
- Promotion preview is read-only. Apply only after confirmation and keep the same request and idempotency key if the response is lost.

- Phase 7 explicitly permits the Timetable, Homework and Teacher workspace modules. Treat Phase 7 receipts as staff entries and distinguish them from Phase 8 verified student uploads. They use one authoritative completion record. Use school-local calendar dates and server-confirmed scoped state; never auto-replay teaching writes.

- Never cache private family snapshots, reports or homework uploads in browser storage. Clear obsolete pupil data on context changes. Only the backend verifies access. External notification providers remain disabled.

- Phase 9 uses the same authenticated Laravel origin, a distinct authorized reviewer for leave and payroll, and read-only finalized pay facts. Keep salary, leave reasons, receipts and PDFs out of browser storage. Payslips are private downloads; recording external payroll payment never initiates a transfer. School config owns rates, with no default tax rules or implicit attendance deductions.

- Phase 9 completion: preserve finalized original salary and payslip snapshots. Use the payroll ledger to show independently approved corrections, advance recoveries and externally completed settlements; keep unconfirmed financial write keys in memory until resolved. Leave rules require explicit effective dates, paid/unpaid treatment and a school-configured divisor when unpaid. Do not introduce defaults, live payments or Phase 10.


- Phase 10 operations include Library, Transport, Inventory and School Operations. Use the API and permission-aware navigation for each module, including a separate discipline view boundary. Keep source-of-truth stock, fines and reconciled monetary totals on the backend; do not infer financial amounts from display labels or store youth/financial data in browser persistence.

- Phase 11 public admissions runs separately from Stripe testing. Never put an applicant tracking key in URLs, logs, or browser storage. Show only receipt/status information publicly, and use the existing staff approval workflow for placement and student conversion.

- Phase 12 reporting consumes authoritative academic and finance APIs. Preserve filters from the completed preview when queuing an export. Never persist private report data, export results or student documents in browser storage. Staff navigation and file download checks do not replace API authorization.

- Phase 13 validates paired backend/frontend releases with synthetic data. Distinguish dev/Vite integration from built staging, and do not deploy, import school data, or start live providers without separate authorization. See docs/phase-13/browser-release-checks.md.

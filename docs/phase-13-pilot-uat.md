# Phase 13 staff and family pilot UAT

## Fast local smoke

The deterministic browser check uses two isolated cookie sessions and moves one fictional applicant through enrolled pupil, official attendance, partial fee settlement, authoritative reports, and the verified family portal. It records a synthetic bank reference in the local database; it never contacts a bank, Stripe, mail, SMS, WhatsApp, or a real student. The browser creates and approves the admission and downloads the family receipt; academic setup, attendance and payment writes use the same production API endpoints with the browser’s same-origin test session. The harness verifies receipt format, link isolation, a denied staff reports request, and sign-out.

1. Prepare a **separate disposable backend checkout** with dependencies, a clean environment, `APP_ENV=local`, opt-in `SMS_SYNTHETIC_QA=1`, a random test-only `APP_KEY`, and fresh absolute `DB_DATABASE` for a uniquely named file such as `/tmp/sms-qa-journey.sqlite`. Set `DB_CONNECTION=sqlite` and no `DB_URL`. Disable Stripe, public intake, mail and external notification transports; configure the synthetic school with no required upload checklist for this smoke. Do not copy any real configuration or records.
2. Set one ephemeral `SMS_QA_PASSWORD` (minimum 16 characters) in the shared command environment. Create the SQLite file and run `php artisan migrate` in the disposable backend. Then, from that backend checkout, run `php /absolute/path/to/frontend/qa/phase-13-fixtures.php`. This helper refuses a nonlocal database, nonempty school/user tables, or an unintended DB path.
3. Run Laravel bound to `127.0.0.1:8000` and the Vite dev server bound to `127.0.0.1:5173`. Set backend `APP_URL`, `FRONTEND_URL` and `SANCTUM_STATEFUL_DOMAINS` for Vite’s exact loopback origin; use the app’s ordinary same-origin dev proxy `SMS_BACKEND_URL`. Do not bind these servers publicly. Never reuse the same database for another run.
4. Use a Playwright installation with compatible Chromium, isolated from production dependencies, e.g. install `playwright` in a disposable qa tooling directory and run that installation’s `playwright install chromium`. Set `SMS_PLAYWRIGHT_MODULE` to its absolute module path if it is not normally discoverable. Optional `SMS_CHROMIUM_EXECUTABLE` selects an existing Chromium binary. From the frontend checkout, run:

   ```sh
   SMS_QA_ORIGIN=http://127.0.0.1:5173 node qa/phase-13-journey.cjs
   ```

5. Archive only synthetic result lines and repository SHAs. Stop the servers and discard the fixture database, keys and files. Do not seed sample accounts on hosting or use the fixture script as a deployment seeder.

## School pilot acceptance checklist

Record tester, environment and exact frontend/backend commit, date, browser/viewport, synthetic fixture identifiers, result (**Pass / Fail / Blocked / Not tested**), evidence, and retest owner for each item.

| Who | Pilot check | Expected evidence |
| --- | --- | --- |
| Registrar and school reviewer | Required documents, submitted and reviewed applications, rejection reason, a single approved conversion, duplicate and transfer history | One student per approved application; no inaccessible/private attachment exposure; immutable enrollment history |
| Teacher | Own section register, present/absent/leave, submit/lock, authorized correction; disallowed section denied | Official totals match records and exclude drafts; audit/approver trace complete |
| Accountant | Collections, partial and split payments, refunds/reversals, receipts/challans; report/date/year reconciliation; no sandbox money in finance | Source-ledger arithmetic, one receipt per recorded collection, preserved prior transactions |
| Exam and school reviewers | Publish approved results, successful and failed boundary examples, corrections, progression/repeat | Family sees approved revision only; promotion retains original records |
| Parent and student | Verified access, unrelated child not disclosed, fee/attendance/report card and PDF, link revocation and logout | Correct linked records; unrelated request rejected; private artifact and expired session verified |
| HR/operations | Payroll permission separation, library due/returns, inventory movement, transport changes and expenses | Domain totals match source records; prohibited roles do not see aggregated or itemized payroll/discipline |
| Reporting and receiving user | Correct filter, row counts and PKR totals; print/export on desktop and mobile; denied files after grant revoked | Report/export data agree; job expiration and request ownership respected; no hardcoded business counts |
| School owner and operator | HTTPS/proxy/cookie checks, staging queue and scheduler, backup restore, provider and data-retention policy, separately approved production cutover | Written sign-off plus rollback instructions; all previous gates reviewed; no real transactions or releases initiated by this test |

Run the complete UAT on isolated synthetic staging before any approved real-data pilot. This local smoke does not establish TLS/secure-cookie flags, workload size, production storage or notifications, MySQL concurrency, restore, payment-provider readiness, legal forms, or school approval. Existing release-gate blockers remain open until resolved and approved.

# Phase 8 frontend: parent and student portals

Run the matched SMS-Backend branch, migrate the database, then start the
existing same-origin Vite frontend using `npm ci` and `npm run dev`.
Keep the existing application key. Use fictional accounts and files only.

- Staff create isolated Parent and Student accounts, then **Portal identities**
  records a separately school-verified link. The **Family portal** separates the
  staff and family shells and shows only server-confirmed linked children.
  Choosing a different child clears the former context immediately.
- The family overview shows recorded attendance, current-week timetable,
  read-only PKR fee balances and published exam results with private downloads.
  A verified student uploads homework from the Homework tab. Teachers review
  online work from the original staff Homework workspace. Staff-offline and
  online receipts are visibly distinct and use a single completion count.
- Family **Requests** are a note, leave proposal or parent–teacher meeting
  proposal. Use the staff **Family communications** page to reply. These are
  in-app responses, not changes to attendance or bookings on a calendar.
- **School notices** are separately scoped. Staff can manage announcement
  audiences, in-app template and attempt history. The family **Notifications**
  tab supports read status and an inbox preference. No email, SMS or messaging
  provider is active.

Run `npm test`, `npm run typecheck` and `npm run build`. Verify a student upload,
teacher review, sibling switch and identity revocation against real Laravel
with a disposable school, not merely a frontend fixture.

### Verification follow-up
The student overview includes a school-month attendance selector, official daily status history and private invoice/receipt downloads. The fee balance includes all months; the dashboard shows the latest 24 invoices and receipts. Printouts are supplied by the scoped Laravel API, not generated from client totals.

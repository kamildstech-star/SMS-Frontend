# School Management System · Frontend

An English-language Vue 3 / TypeScript school staff workspace. Phase 1 includes the sign-in and recovery flows, a permission-aware dashboard and sidebar, profile editing, staff account management, roles and permissions. Phase 2 adds school profile, academic years and terms, class offerings and sections, subjects, staff assignments, grading versions, and the academic calendar. Phase 3 adds admissions, student and guardian records, enrollment history, CSV import and private documents. Phase 4 adds fees, collections and reconciliation. Phase 5 adds daily attendance, corrections, leave and reports. Phase 6 adds staff exam setup, marks, published results, private report cards and promotion batches. Phase 7 adds timetable, homework and teacher workspace; Phase 8 adds verified family portals and internal communications; Phase 9 adds HR, staff attendance, leave and payroll. External notification delivery and payroll transfers are not included.

## Local development

Requirements: Node 24 LTS (a supported Node 22.13+ release also works), npm, and the matching [SMS-Backend](https://github.com/kamildstech-star/SMS-Backend) checkout with the latest migrations applied.

1. Follow SMS-Backend's local instructions for PHP, the database, migrations and creating the first administrator. Start Laravel on `127.0.0.1:8000`.
2. In a separate terminal, run:

   ```sh
   npm ci
   npm run dev
   ```

   On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.
3. Visit **http://127.0.0.1:5173/login**. Use that exact origin for local Sanctum configuration, not `localhost` mixed with `127.0.0.1`. No frontend .env is needed for these defaults. For a different Laravel host, set `SMS_BACKEND_URL` in your environment or a local `.env` as shown in `.env.example`.

There is no bundled administrator password, fixture account, or frontend API token. Password-reset delivery is supplied by Laravel. Configure a local mail catcher for synthetic recovery tests or an authorized mail service before enabling it for real accounts.

## API and routing

- Browser routes are `/login`, `/forgot-password`, `/reset-password`, `/dashboard`, `/profile`, `/users`, `/users/new`, `/users/:id`, `/roles`, `/settings`, `/academics`, `/admissions`, `/students`, `/guardians`, `/fees`, and `/attendance`. Links into an authenticated page prompt staff to sign in first.
- Vite forwards `/api/*` and `/sanctum/*`; only **POST** requests to login, logout, forgot-password and reset-password are forwarded. The reset email opens the Vue reset page with its token and email; the form submits both back to Laravel. Auth state and CSRF are browser cookies, not tokens stored by the SPA.
- The API client accepts Laravel's JSON envelope, pagination and validation errors. Navigation refreshes staff access on entry into a different protected screen. An active page does not poll for account changes. The API enforces access and protected account rules on every call; a rejected CSRF write is never replayed automatically.
- Delegated managers see read-only controls for accounts and roles outside their own access. Server-origin settings and assignable roles come from Laravel.
- To deploy, serve `dist/` on the **same HTTPS origin** as the API using a reverse proxy. Route `/api/*`, `/sanctum/*` and the same auth POSTs to Laravel. Use SPA fallback for browser GET routes only and configure Laravel cookie domain/stateful origin, HTTPS, trusted proxies and the reset URL for that origin; Vite dev/preview are not production reverse proxies. Redact reset query strings from access logs. See the backend API and deployment documentation.

## Academic setup

After upgrading the backend and signing in as School Admin, open **Academic setup**. Add a year, select it under **Academic year to view**, and configure an active term. Add a class to the Class catalog, then create a Class offering and an active Section in the selected year. From **Academic years**, choose **Activate** and review both the current year and the new default. You can prepare another year without changing the default. Close the previous year separately when it no longer needs ordinary edits.

Use Academic staff for teacher assignments. An active, teaching-eligible staff record can be assigned without a login. For a subject teaching assignment, first map the subject to its class offering. A linked login alone does not grant permissions. Grading bands must run from 0 to 100 without gaps; to revise a saved scale, create another version under its code.

The editor binds a new or edited record to the year shown when it opened. A changed current year never retargets that record. An activation conflict requires refreshing and explicitly confirming again. Closed years remain available for authorized read-only review.

## Admissions and student records

- Use **Admissions** to log an enquiry or create a draft, then submit, review and approve or reject it as your permissions allow. Approval creates the student and their first enrollment together. Year, class and section are explicit.
- Use **Student records** to find the profile and see personal information, guardians, dated enrollment history and private documents. Transfers do not rewrite the old placement; withdrawals and graduation retain history. Guardian verification records a staff decision, not portal access.
- Use **Import CSV** to download the header template, choose academic IDs, and preview row errors before confirming. A preview never creates students. Import work should use fictional fixtures until the school approves its policy for real records.
- Attachments are downloaded only from authorized record views, not previewed inline. Hosted data policy, operator training and release sign-off are separate.

## Fees and collections

Open **Fees & collections** with a matching Phase 4 backend and finance permissions. Use **Fee setup** for fee heads and effective-dated class structure revisions, then **Student fees** for individual assignments and concessions. The **Monthly billing** preview uses the selected year, month, roster cutoff and due date; verify the preview before issuing. Changed rates and transfers do not rewrite issued invoices. **Challans** opens the protected printable document in a new tab.

Record received cash only after opening a cash shift. Authorized bank staff record externally verified entries, not transfers. Allocate one student’s payment to one or more of that student’s invoices, review the exact amount, then post it. If the response is uncertain, retry the same confirmation in that dialog or check Payment history before starting a replacement attempt. Receipts, adjustments, refunds and reversals preserve the original posting. A refund must be requested, separately approved and recorded as settled after it actually happened outside the application.

Use the dashboard, student ledger, overdue report and daily collection/reconciliation tabs for posted activity. Confirm the school’s cutoff, late-charge, access and approval policy with its finance staff before using real school records. No nationwide bank/payment gateway or automatic disbursement is included. See [backend Phase 4 workflow](https://github.com/kamildstech-star/SMS-Backend/blob/phase-4-fees-collections/docs/phase-4-delivery.md).

## Student attendance

Open **Student attendance** with the Phase 5 backend and attendance access. Choose the school date, academic year and class/section in **Daily register**. An authorized staff member opens a draft and marks each student present, absent, late or on leave. The bulk-present shortcut only marks unmarked students without approved leave. Individual leave without approval needs a note. Save draft changes, then submit explicitly; authorized staff may lock the official register. These actions do not send external messages.

Use **Register history** for saved drafts and official records. If an enrollment change makes a draft stale, review the server message and explicitly refresh the roster. If another account or tab changed the version, or the connection failed during a write, reload and inspect the register before retrying. Unsaved changes never queue offline and are not stored in the browser. A holiday override requires permission and a recorded reason.

Use **Student leave** to request or review leave. Approved leave is a suggested mark, not an update to submitted attendance. Use a submitted or locked register to request a correction with a reason. Another authorized staff member reviews it under **Corrections**, and approval preserves the original attendance. **Reports** shows official class and individual attendance by month or date range. The rate counts late as attended, excludes leave, and never treats missing registers as absences. Use the roster date selector to look up past sections and students separately from the reporting period.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Tests exercise routing, session and CSRF behavior, year-scoped payloads and transitions, teacher choices, grading range validation, byte-safe fee print routes, exact paisa parsing, split allocations, retry keys, attendance dates, and draft edits and bulk-mark rules. Browser integration requires both servers running and a fictional school staff account.

## Phase 6 · Exams, results and promotions

Pair the matching Phase 6 frontend and [backend](https://github.com/kamildstech-star/SMS-Backend/tree/phase-6-exams-results-promotions). Keep your existing backend .env and app key, install locked dependencies, then run backend migrations. Sign in through Vite with an authorized staff account.

- **Exams and results** supports exam types, scoped terms and sections, scheduling, mark entry, a separate approval step, and publication. Published report cards remain staff-only and are served through authenticated private PDF endpoints.
- **Promotions** previews explicit promote, repeat, or graduate decisions based on published results. Saving cannot activate a year or change historical attendance, fees, or marks.
- Choose the school’s passing threshold; the backend owns grading and preserves the published revision. Do not grant a parent/student portal or send external notifications from these screens.

## Phase 9 · HR, staff attendance and payroll

Use the matching Phase 9 Laravel backend and apply its migrations. The sidebar displays the following routes only when the account has the corresponding permission; the backend enforces every access.

- **Human resources** (`/hr`): create or edit existing staff, teaching eligibility, hire date, department and designation. For academic login linkage and teacher assignments continue to use Academic setup.
- **Staff attendance** (`/staff-attendance`): pick a school-local date, choose a staff member and record present, absent, late or approved leave. Corrections use a reason and the loaded record version. A leave decision does not silently create attendance, and staff attendance never modifies fees or pay.
- **Staff leave** (`/staff-leave`): configure types, open a request for inclusive dates and have a different authorized account review it. Staff can filter saved requests without sharing details with families.
- **Payroll** (`/payroll`): configure components and effective monthly salary structures; prepare an employee's draft, submit for separate review, return or finalize, and view the finalized monthly totals. Review immutable payslips through authorized private downloads. Record only a payment already completed outside the system. On an uncertain operation check the latest state before retrying.
- The browser uses integer paisa in all payroll API requests and displays server-calculated totals. No employee pay, attendance notes or private PDFs are cached by the app. School-approved allowances, deductions, statutory treatment and operating policy must be configured and verified independently. Use fictional data only during development.

### Phase 9 · Leave policy and payroll reconciliation

- **Leave policy & balances** (`/staff-leave-policy`, `hr.leave.policy`): publish dated rules with explicit tracking and paid/unpaid choices. No policy or unpaid divisor is chosen by default. View a versioned grant for one staff member, leave type and calendar year, including pending reservations and remaining days. Valid, approved unpaid leave follows the school-configured divisor and appears as frozen deduction lines in new payroll snapshots; already-finalized snapshots are preserved.
- **Payroll ledger** (`/payroll-ledger`, `payroll.ledger.view`): distinguish original finalized amounts, approved adjustments, advance recoveries, salary cash entries, outstanding payable and credits. Leave the original payslip unchanged. A separate authorized reviewer must decide adjustment requests. Independently recorded advances and partial settlements refer to the chosen staff member or finalized obligation; they never transfer funds. Scope/filter controls use authenticated API reads.
- For an unconfirmed entry, retry its exact payload with the same in-memory key or inspect the latest record before starting a new entry. Never use real payment data in development. The monthly reconciliation is a payroll operational record, not a general accounting ledger or a statutory ruling.


## Phase 10 school operations

Pair this branch with the matching `phase-10-school-operations` SMS-Backend branch.
The Operations navigation includes Library, Transport, Inventory & assets, and
School operations for staff with the corresponding grants. Confidential discipline
screens require a separately delegated role, including for School Admin accounts.
Run `npm ci` then `npm run dev` for a local synthetic rehearsal; existing
same-origin Sanctum setup remains unchanged.

## Phase 13 browser and pilot checks

Use the [isolated browser smoke and pilot checklist](docs/phase-13-pilot-uat.md)
and [built staging checks](docs/phase-13/browser-release-checks.md).
The smoke must use a disposable loopback backend and synthetic records. A test pass is not go-live approval.

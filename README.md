# School Management System · Frontend

An English-language Vue 3 / TypeScript school staff workspace. Phase 1 includes the sign-in and recovery flows, a permission-aware dashboard and sidebar, profile editing, staff account management, roles and permissions. Phase 2 adds school profile, academic years and terms, class offerings and sections, subjects, staff assignments, grading versions, and the academic calendar. Phase 3 adds admissions, student and guardian records, enrollment history, CSV import and private documents. It does not implement fees, attendance, results or other later modules.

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

- Browser routes are `/login`, `/forgot-password`, `/reset-password`, `/dashboard`, `/profile`, `/users`, `/users/new`, `/users/:id`, `/roles`, `/settings`, and `/academics`. Links into an authenticated page prompt staff to sign in first.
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

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Tests exercise routing, session and CSRF behavior, year-scoped payloads and transitions, teacher choices and grading range validation. Browser integration requires both servers running and a fictional school staff account.

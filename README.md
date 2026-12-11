# School Management System · Frontend

An English-language Vue 3 / TypeScript school staff workspace. Phase 1 includes the sign-in and recovery flows, a permission-aware dashboard and sidebar, profile editing, staff account management, roles and permissions, and school defaults. Academic and financial modules are not included in this phase.

## Local development

Requirements: Node 24 LTS (a supported Node 22.13+ release also works), npm, and the matching [SMS-Backend](https://github.com/kamildstech-star/SMS-Backend) Phase 1 checkout.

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

- Browser routes are `/login`, `/forgot-password`, `/reset-password`, `/dashboard`, `/profile`, `/users`, `/users/new`, `/users/:id`, `/roles` and `/settings`. Links into an authenticated page prompt staff to sign in first.
- Vite forwards `/api/*` and `/sanctum/*`; only **POST** requests to login, logout, forgot-password and reset-password are forwarded. The reset email opens the Vue reset page with its token and email; the form submits both back to Laravel. Auth state and CSRF are browser cookies, not tokens stored by the SPA.
- The API client accepts Laravel's JSON envelope, pagination and validation errors. Navigation refreshes staff access on entry into a different protected screen. An active page does not poll for account changes. The API enforces access and protected account rules on every call; a rejected CSRF write is never replayed automatically.
- Delegated managers see read-only controls for accounts and roles outside their own access. Server-origin settings and assignable roles come from Laravel.
- To deploy, serve `dist/` on the **same HTTPS origin** as the API using a reverse proxy. Route `/api/*`, `/sanctum/*` and the same auth POSTs to Laravel. Use SPA fallback for browser GET routes only and configure Laravel cookie domain/stateful origin, HTTPS, trusted proxies and the reset URL for that origin; Vite dev/preview are not production reverse proxies. Redact reset query strings from access logs. See the backend API and deployment documentation.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Tests exercise redirection safety, session expiry, CSRF initialization and rejected-write behavior, and safe interpretation of backend errors. Browser integration requires both servers running and a fictional school staff account.

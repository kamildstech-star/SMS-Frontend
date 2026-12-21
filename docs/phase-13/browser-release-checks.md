# Frontend release checks

Pair the deployed Vue build with the approved backend commit and schema. Record the bundle digest, browser versions, viewport, API origin, non-secret fixture, and observed result. Test a built bundle behind the staging origin; a Vite only smoke checks source integration, not production routing or headers.

- Check desktop, phone and keyboard-only operation. Load a fresh login, direct protected route, protected download, forgotten-password route and refresh/deep links. Verify intentional loading/error/expired-session responses, not just the happy path.
- Check that login/reset GETs render Vue, auth POSTs go to Laravel, and Sanctum state changes use the application's real first-party session/CSRF flow. Revoke a role or guardian link and confirm neither stale page navigation nor direct UI downloads reveal later data. Do not place credentials/learner data in frontend env files, browser persistence, terminal logs or posted screenshots.
- Exercise admissions/enrollment, fee posting/receipt reconciliation, teacher attendance/correction, published marks, timetables/homework, portal roles, HR/payroll and library/inventory/transport where enabled. Reconcile report counts to synthetic source facts; an apparent success message or fixture state is not persistence proof.
- Public intake and live payment providers remain off. A local Stripe test or mock does not establish a working production provider, and synthetic portal notifications are not permission to send external messages.
- If a staging endpoint, authorized staff tester or configuration is not ready, mark the relevant result BLOCKED, not PASS. Do not replace absent evidence by assuming that a local or prior run is equivalent.

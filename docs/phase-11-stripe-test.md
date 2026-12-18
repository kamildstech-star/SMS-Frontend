# Phase 11: Stripe test checkout UI

Only verified parent accounts see the Stripe sandbox controls in **Family portal → Student overview → School fees**. The server supplies the list of eligible invoices; the UI does not infer payment eligibility from an invoice balance or establish access by itself. Parent and finance state remains in memory and is retrieved with the existing same-origin Sanctum session.

- Prepare a test checkout, then explicitly continue to Stripe’s hosted checkout. The SPA accepts only HTTPS URLs on `checkout.stripe.com` with a `cs_test_` checkout session path. It never renders card inputs, accepts a requested destination, stores hosted links or writes payment keys to browser storage. Use sandbox test details only.
- Confirm eligibility and status with the school server. A neutral return flag triggers a status refresh and bounded polling; it never marks a payment verified. The UI does not auto-repeat a checkout POST. An unconfirmed request can reuse the same in-memory key on a deliberate retry of that invoice. Refresh obtains any available resumable checkout from the school API.
- Verified simulation may show a **TEST receipt**. The school invoice balance and actual receipt register stay unchanged. Unapplied, failed and expired results remain distinct.
- Staff with `stripe.testing.view` can open **Stripe test reconciliation**. The read-only report separates simulated and unapplied amounts from the pending-attempt count and never shows a checkout link. Nothing in this UI enables a live Stripe account or initiates disbursements.

Frontend contract and URL guard tests: `npm test`; run `npm run typecheck` and `npm run build`. Real Stripe test evidence, if available, should be checked separately from a mocked/browser scenario. No synthetic run is proof of live provider readiness.

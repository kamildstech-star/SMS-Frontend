# SMS frontend guidance

This repository is the Vue/Vite SPA for the School Management System. Work in the requested phase only. Phase 1 comprises staff access and school workspace foundations; do not add academic, student, fee, payroll, parent portal, or transport placeholders.

- Keep UI labels in English, with keyboard-operable navigation, readable contrast, labelled controls and sensible phone layouts.
- Use the Laravel API as the source of truth. Use cookie-based Sanctum sessions and never store credentials, reset tokens, or auth tokens in browser persistence. Keep client navigation checks and server authorization complementary.
- Keep auth POST requests and SPA GET routes distinguishable, preferably on one origin. Do not broaden the proxy to unrelated backend routes.
- Keep real school data, credentials, reset links, and .env out of version control. Use fictional data in tests and docs.
- Before handoff, run `npm test` and `npm run build`, and tell the parent which Laravel/SPA flows you actually verified. Use live dev mode for local browser verification.

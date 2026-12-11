# Phase 2 | Academic configuration

Use the matching Phase 2 Laravel backend, with its migrations installed. For Windows, run `npm.cmd ci` and `npm.cmd run dev`. Open `http://127.0.0.1:5173/login`; the Laravel API still runs at port 8000 through the same-origin Vite proxy. There is no frontend build or .env requirement for local development.

Sign in with a School Admin account you provisioned. Go to **Academics** for yearly setup and **School profile** for school office contact, name, time zone, and currency. Keep both dev terminals open. The academic controls use the backend; there are no sample staff, default accounts or fake metrics.

1. Add a year and enter its local start and exclusive end date. Configure terms, reusable classes and subjects, annual class offerings, sections and class-subject links.
2. Add eligible staff. Linking a login is optional. Make the relevant teacher assignments, calendar items and versioned grading configuration.
3. Review the Current badge and year status. Preparing a future year does not set it Current. Use the explicit confirmation dialog to change the default. Closing the former year is separate; closed years remain readable without ordinary edit controls. An existing form stays tied to the year it was opened for.
4. Use viewer/staff accounts to verify that restricted actions stay hidden and that missing permissions cannot be replaced by direct navigation.

CI uses unit tests, type checking and a build. A CI build is verification only; no deployment is implied. Students, enrollment, attendance, fees, payroll and promotion are outside Phase 2.

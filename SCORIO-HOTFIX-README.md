# Scorio — repair and verification notes (2026-12-24)
Baseline: uploaded tournamentlive-main ZIP, GitHub main 5ad32ca6cbb25bffe70c2f222845375d33921ce7. Existing Scorio dashboards, visual identity, layout and scoring interfaces are retained. The organizer Website Settings editor is the intentionally redesigned interface.

## Repairs
- Cricket free-hit, innings limits/chase, validation, score and result corrections; atomic regular-event scoring, own goals, undo; realtime snapshot refresh.
- Null-safe admin authorization, inactive-account and tournament assignment restrictions; protected billing/profile fields, rental activation and durations, private contact storage separated from public player records. In the existing live database, two legacy contact rows were copied, verified and the redundant public columns removed after the production release was ready.
- Organizer/manager management permissions separated from scorekeepers/commentators. Expired/archived/suspended tournaments are not editable through the new guarded paths.
- Website builder includes desktop/mobile preview, theme and content controls; saves three setting tables atomically. Tournament creation writes all configuration rows in one transaction. Location/registration fields are persisted. Public URL and slug are synchronized.
- Public navigation includes published custom pages and valid external URLs, and honors the gallery/news visibility flags. Active stream configuration, public stream embedding, anonymous page-view tracking, tournament analytics, notification inbox, and statistics dashboards replace placeholder organizer routes.
- Admin tax/payment/blog/FAQ/ad routes activated. Organizer tournament selection and authentication callback fixed.
- Invalid or unavailable matches show an error rather than an indefinite spinner. Public timelines are read-only, stale clocks display an unavailable state, and home page statistics no longer display misleading zero counts while fetching.

## Deployment
Existing livedata uses staged migrations applied through Supabase MCP; do not replay historical migrations or apply 0049–0052 blindly against that database. The player contact copy was staged before removing deprecated public columns. Fresh databases can apply the SQL files in order from 0001 through 0052. Vercel runs npm install/build remotely; the user does not need local npm. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel; VITE_APP_BASE_URL is optional. Never use service role keys in frontend environment variables.

## Verification 
TypeScript + Vite build succeeds locally. 52 migrations and seed loaded in PGlite with auth/storage/realtime stubs; 37 regression checks verified. This is not a full end-to-end or penetration test. Run the suite in a temporary Node project with @electric-sql/pglite: copy tests/hotfix-regression.mjs there and run node hotfix-regression.mjs /absolute/path/to/project.

## Scope limitations / remaining work
Custom domain DNS/TLS provisioning, full PWA/offline sync, external email/push/WhatsApp automation, white-label entitlement enforcement, advanced branding controls beyond basic theme and theme mode, true double-elimination/custom bracket automation, complete sport-specific scoring/statistics rules, cross-device load/concurrency testing, performance tuning and larger-bundle warnings remain follow-up work. Analytics is client-side, approximate and not a bot-resistant visitor count. External stream providers may disallow embeds. Do not claim production is bug-free merely because the regression suite passes.

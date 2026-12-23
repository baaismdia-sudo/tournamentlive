# Scorio — first targeted repair release (2026-12-23)
Baseline: baaismdia-sudo/tournamentlive main, verified against the 358 files in the uploaded ZIP. Existing visual design, Tailwind theme, pages, navigation and components are preserved. Production: the emergency admin authorization subset of 0049 has been applied and verified on livedata. No other migration or frontend changes were deployed.
## Changes
- Safe React rendering of commentary (no user HTML injection).
- Live changes including commentary edits and deletes refresh a match snapshot; stale requests and disconnected state are handled.
- Own goals award the opponent; regular event undo reverses the score exactly once.
- Cricket: add missing scoring columns, correct roster count, validate delivery and wicket inputs, preserve free hits through wides, mark a winning chase complete, render ties correctly.
- RLS/RPC: null-safe super-admin checks, inactive-account restrictions for helper-authorized actions, restrict staff to assigned tournaments, safeguard profile fields, disable client-created payment/subscription rows, remove anonymous grants from privileged RPCs.
- Rental: correct extended/custom durations, prevent repeat activation and cross-organizer activation, reject direct client billing changes and publication without rental.
- Private player contact fields moved to RLS-protected table; existing organizer form uses the private table, retaining its look and fields.
## Deployment order — do not merge blindly
1. Back up the live database and inspect live schema/migration differences. Check staff assignments, existing subscriptions and rental status. Run the new migrations on a staging clone first. The privacy migration copies private contact values and then removes the original columns. Deploy the corresponding application update at the same time; an older player editor is incompatible with migration 0050.
2. The new SQL files are 0049, 0050 and 0051. The emergency migration already applied to live Supabase is an idempotent subset of 0049; full 0049 remains pending. Do not replay all old migrations on the existing live database. Do not overwrite actual live function definitions without comparison. Test organizer/admin/staff sign-in, scoring, public score refresh, contacts and the WhatsApp rental flow on staging.
3. Upload the corrected source to a branch, review the diff, merge after staging tests. Vercel can run npm installation/build remotely; no local npm is required for deployment. Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_APP_URL and VITE_APP_BASE_DOMAIN in Vercel. No service-role keys belong in the browser environment.
4. Verify deployment and rollback readiness. Never apply the privacy migration without a backup and coordinated application release.
## Verification
Frontend: npm run build (TypeScript + Vite). Vite still reports a large bundle warning.
Database: all 51 migrations and seed loaded into PGlite (PostgreSQL-compatible local engine), with mock auth/storage/realtime scaffolding. 24 regression checks passed. See tests/hotfix-regression.mjs and hotfix-test-results.txt. This is not a substitute for live Supabase testing, browser tests, concurrent user tests, or security penetration testing.
Run the test in a temporary Node project with @electric-sql/pglite installed: copy the .mjs file into that project and run node hotfix-regression.mjs /absolute/path/to/this/project.
## Not fixed / verified yet
- Live GitHub write permission was denied. Supabase restored successfully; emergency migration scorio_emergency_admin_auth_guard was applied. Verified is_super_admin() returns false for anonymous callers and anon has EXECUTE on 0 of 20 privileged admin RPCs. All other fixes remain staged locally.
- Full role-specific policy audit (assigned staff still have certain broad write privileges), restrictions on every expired/archived tournament child table, automatic expiration scheduling, legacy rental cleanup, full user deletion.
- Full scoring rules for every sport including remaining cricket dismissal/lineup/innings cases, full standings/net run rate, sport-specific validation, concurrent/idempotent writes, offline scoring queue.
- Missing dashboards and modules currently labeled coming soon; custom domain provisioning, full PWA, browser/accessibility/device testing, full bundle and dependency optimization.
- Other public personal data fields, team contacts, and custom CMS content still require a privacy/security review.

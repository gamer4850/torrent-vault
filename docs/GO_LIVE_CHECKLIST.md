# TORRENT VAULT — Production release checklist

## Current verified state (26 December 2026)

- Backend automated integration tests: **6 passed, 0 failed**.
- Local HTTP smoke tests: `/` homepage, `/pages/admin.html`, and `/api/health` all returned HTTP 200.
- JavaScript syntax audit: **all frontend/backend JavaScript files checked, 0 syntax errors**.
- Backend dependency audit: **0 known vulnerabilities** after upgrading Zod to 4.6.7; all 6 integration tests still pass.
- `.env` is confirmed ignored by Git and is not tracked.
- GitHub repository is reachable: `gamer4850/torrent-vault`, branch `main`.
- Supabase production project is reachable: `tgndlueykaysuarachfs`.
- Production database currently reports 3 published games and 15 active categories.
- The first administrator account has been provisioned and verified with role `admin`.
- Frontend source scan found no Supabase service-role key or server secret references in frontend files.
- `.env` is not tracked by Git; keep it that way.
- Render API authentication returned HTTP 401. No Render service or public deployment URL has been verified.

## Release blockers — resolve before public launch

1. **Rotate exposed Supabase credentials.** A server-side Supabase secret/service-role credential was previously shared in chat. Revoke/rotate it in Supabase, then update the backend's secret environment variable in the hosting provider. Never put it in browser code, Git, screenshots, or chat.
2. **Restore valid hosting access.** The Render API credential configured in the local environment returned 401. Re-authorize the Render integration or use the Render dashboard with the repository owner's account.
3. **Create/verify the production service.** Use the repository's `render.yaml` Blueprint. Required backend environment variables:
   - `NODE_ENV=production`
   - `DATA_MODE=supabase`
   - `FRONTEND_ORIGIN` set to the exact HTTPS origin assigned to the service
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (rotated, server-side only)
4. **Verify health after deployment.** `/api/health` must return HTTP 200 and report `dataMode: supabase`.
5. **Run production smoke tests:** homepage, registration, login, password recovery, catalogue, categories, game detail, user favorites, admin access, uploads, report submission, and moderation.
6. Configure Supabase Auth site URL and redirect URLs for the final HTTPS domain; confirm email delivery and recovery links.
7. Confirm backups, monitoring, rate limits, HTTPS, and provider free-tier limits before announcing launch.

## Content and distribution policy

Only publish game files, torrent references, or magnet URIs when the site owner has documented ownership, permission, or an explicit open licence authorizing redistribution. A magnet URI or a publicly reachable torrent is not evidence of distribution rights. Keep new submissions private until reviewed; promptly remove infringing or unsafe material.

## Deployment architecture

The Render Blueprint in `render.yaml` runs the Node.js backend from `backend/`. Express serves both `/api/*` and the static frontend from the same service, with Supabase providing Auth, PostgreSQL, and Storage.

## Current release decision

**Not yet publicly released.** Code tests and Supabase connectivity are verified, but hosting authorization, credential rotation, a live HTTPS URL, and production smoke tests remain outstanding. Do not announce the site as live until these checks pass.

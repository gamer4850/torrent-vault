# TORRENT VAULT — Go-live checklist

## Current deployment architecture

The repository already contains a Render Blueprint at `render.yaml`. It deploys one Node.js web service from `backend/`; Express serves both the API (`/api/*`) and the existing static frontend. This is the simplest initial production setup and avoids a separate frontend host or cross-origin API configuration.

The service uses:
- Supabase Auth for sign-in.
- Supabase Postgres for catalogue, accounts, releases, and administration data.
- Supabase Storage bucket `game-artwork` for covers, hero art, and screenshots.
- Render for the Node.js web process and static website delivery.

## Verified in the connected project workspace

- Homepage responds successfully at the local server.
- Admin page HTML responds successfully.
- Supabase-backed public game catalogue responds and returns 3 published sample games.
- Supabase categories endpoint responds and returns 15 categories.
- Supabase database tables are reachable.
- Supabase Storage bucket `game-artwork` exists.
- The current database has **zero administrator role assignments**. The admin dashboard therefore cannot yet be used by any account until the first administrator is promoted.
- Local-mode automated API tests pass: 6/6. (These validate local mode, not a full production deployment.)

## Step 1 — Prepare the first administrator

1. Open the deployed or local website and create an account using the email address you want to use as the site administrator.
2. Confirm the email if Supabase Auth requires it.
3. Open Supabase Dashboard → SQL Editor.
4. Open `database/setup/first_admin.sql` from this repository.
5. Replace both occurrences of `REPLACE_WITH_YOUR_SUPABASE_LOGIN_EMAIL` with the exact account email.
6. Run the script.
7. Confirm the verification query returns your email with role `admin`.
8. Sign in at `/pages/auth.html?mode=login`, then open `/pages/admin.html`.

Do not make the first administrator through a public signup field or by exposing the service-role key in browser code. The SQL script is intended for the trusted Supabase SQL Editor only.

## Step 2 — Deploy with Render

1. Sign in to Render using the account that owns or can access the GitHub repository.
2. Choose **New → Blueprint**.
3. Connect the GitHub repository `gamer4850/torrent-vault`.
4. Select the repository's `render.yaml` Blueprint.
5. Before creating the service, set the secret environment values when Render requests them:
   - `SUPABASE_PUBLISHABLE_KEY`: the project's publishable/anon client key.
   - `SUPABASE_SERVICE_ROLE_KEY`: the server-only service role key.
6. Set `FRONTEND_ORIGIN` to the exact HTTPS origin Render assigns to the service, with no trailing slash. For the single-service same-origin deployment, the API and frontend are served by the same host.
7. Confirm `NODE_ENV=production` and `DATA_MODE=supabase`.
8. Create the service and wait for the build and deploy to finish.
9. Visit `https://YOUR-RENDER-SERVICE.onrender.com/api/health`. It must return status `ok` and dataMode `supabase`.
10. Visit the homepage and test registration, login, catalogue, game details, and the admin dashboard.

The free Render web service may sleep after inactivity and have a cold start. Supabase Free may also pause inactive projects. Review current provider limits before relying on this for production traffic.

## Step 3 — Production acceptance tests

- Homepage and all public pages load over HTTPS.
- `/api/health` reports healthy Supabase mode.
- Published catalogue and categories load from Supabase.
- An unauthenticated visitor cannot access admin API endpoints.
- A normal user cannot access admin API endpoints.
- An administrator can add and edit a game.
- Cover, hero, and screenshot uploads appear in Supabase Storage.
- A distribution reference with a documented rights basis can be created and reviewed.
- Only approved/authorized release references are displayed publicly.
- Publishing and unpublishing a game changes the public catalogue.
- Deleting a game behaves correctly.
- No secret or service-role key is present in frontend assets, browser network responses, or Git history.

## Important content and rights rule

Only list game builds, torrent references, and magnet URIs that you own, are authorized to distribute, or that are explicitly open-license. Every release must have a source page and documented rights/authorization notes. The project intentionally queues new references for human review rather than making them public immediately.

## Security before launch

A Supabase server secret/service-role credential was previously pasted into a ChatGPT conversation. Treat any credential shared in chat as exposed: rotate the server-side secret/service-role credential in Supabase, then update the Render environment variable. Do not put the replacement value in source files, README files, screenshots, or chat messages.

Also:
- Keep `.env` out of Git (it is already ignored by `.gitignore`).
- Use a strong, unique administrator password.
- Enable email confirmation and configure password recovery redirect URLs for the production domain.
- Keep Supabase RLS enabled and review policies before launch.
- Use HTTPS only.
- Back up the database before applying future migrations.

## What still requires the owner's account access

A live public deployment cannot be completed from this workspace alone: Render account authorization and a first-admin email are not available here. The repository is prepared for Render Blueprint deployment, but no public production URL has been created or verified yet.

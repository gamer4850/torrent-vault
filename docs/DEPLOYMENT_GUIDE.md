# Production Deployment Guide

## Architecture

Torrent Vault uses one Render Node.js web service for both the Express API and the static frontend. The backend serves the contents of `frontend/` and exposes API routes under `/api/*`. Supabase provides PostgreSQL, Auth, and Storage.

The repository's `render.yaml` is the deployment Blueprint. It sets `backend/` as the service root, installs the backend dependencies, starts the Express server, and checks `/api/health`.

## Deploy with Render

1. Push the release branch to GitHub.
2. Sign in to Render using the account that owns the deployment.
3. Choose **New → Blueprint** and connect `gamer4850/torrent-vault`.
4. Select the `render.yaml` Blueprint and create the service.
5. Configure the environment variables listed below in the Render service dashboard.
6. Wait for the first deployment to finish and copy the assigned HTTPS service URL.
7. Set `FRONTEND_ORIGIN` to that exact HTTPS origin (no trailing slash), save, and redeploy if required.
8. Verify the health endpoint and complete the production smoke tests.

## Required backend environment variables

- `NODE_ENV=production`
- `DATA_MODE=supabase`
- `FRONTEND_ORIGIN=https://<your-render-service>.onrender.com`
- `SUPABASE_URL=https://<your-project-ref>.supabase.co`
- `SUPABASE_PROJECT_REF=<your-project-ref>`
- `SUPABASE_PUBLISHABLE_KEY=<publishable-or-legacy-anon-key>`
- `SUPABASE_SERVICE_ROLE_KEY=<rotated-server-only-secret>`

Keep the service-role key exclusively in Render's server-side environment. Never put it in frontend files, Git, public build variables, screenshots, or chat. Rotate any key that has been exposed and update the Render environment with the replacement.

## Supabase Auth configuration

After the Render URL is assigned, configure the Supabase Auth Site URL and allowed redirect URLs to use the final HTTPS origin. Verify registration, email confirmation, login, password recovery, and sign-out on the deployed domain.

## Health and release verification

- `https://<your-render-service>.onrender.com/api/health` returns HTTP 200 and reports `dataMode: supabase`.
- Homepage and every public HTML route load over HTTPS.
- Registration, login, password recovery, and session persistence work.
- Catalogue, category filters, game details, and favorites work.
- Admin-only routes reject ordinary members and allow the provisioned admin.
- Authorized image uploads, release moderation, and report handling work.
- No secrets appear in browser source, network responses, Git history, or logs.

## Hosting notes

The Render free web-service plan may sleep after inactivity and can have cold-start latency. Confirm current provider limits before launch. Configure monitoring and backups appropriate to the expected usage.

## Content and distribution rights

Only publish game files, torrent references, or magnet URIs when the site owner has documented ownership, permission, or an explicit open licence authorizing redistribution. A publicly reachable torrent or magnet URI is not evidence of distribution rights. Keep new submissions private until reviewed and promptly remove infringing or unsafe material.

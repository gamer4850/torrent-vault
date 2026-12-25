# Deployment Guide (Free-Tier Stack)

## Recommended Free-Tier Architecture
- **Database & Auth**: Supabase Free (note: free projects may pause after inactivity and have database size / bandwidth limits).
- **Static Frontend**: Cloudflare Pages Free (deploy `frontend/`, set `window.TORRENT_VAULT_API_BASE` to your deployed backend `/api` URL).
- **Backend API**: Any free-tier Node.js host (e.g., Render Free or equivalent; note free-tier web services typically sleep after idle periods and may have cold-start latency).

## Environment Variables (Backend)
- `NODE_ENV=production`
- `DATA_MODE=supabase`
- `FRONTEND_ORIGIN=https://your-site.pages.dev`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

## Blocker Disclosure
Live deployment and Supabase SQL execution were not performed in this workspace because no Supabase project credentials, Cloudflare account, or Node.js host credentials were provided.

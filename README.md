# TORRENT VAULT

> **Discover. Explore. Build Your Library.**  
> PC gaming discovery and catalogue platform with manually managed, authorized release listings.

## Quick Start (Local Development — Runs Immediately Without Supabase)

```bash
cd backend
npm install
npm start
```

Open **`http://localhost:3000`** in your browser.

### Local Demo Accounts (Local Dev Mode Only)
- **Admin:** `admin@torrentvault.local` / `ChangeMeAdmin!2026`
- **Member:** `member@torrentvault.local` / `MemberPass!2026`

## Run Automated API Tests

```bash
cd backend
npm test
```

## Production Mode (Supabase PostgreSQL + Supabase Auth)
1. Create a free project at Supabase.
2. Execute `database/migrations/001_initial_schema.sql` and `database/migrations/002_rls_policies.sql` in the SQL Editor.
3. Optionally execute `database/seed/001_sample_data.sql`.
4. Verify policies using `database/tests/verify_rls_manual.sql`.
5. Copy `.env.example` to `.env`, set `DATA_MODE=supabase`, and fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

## Documentation
- [Go-Live Checklist](docs/GO_LIVE_CHECKLIST.md)
- [First Administrator Setup](database/setup/first_admin.sql)
- [Project Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Database Schema & RLS](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Security](docs/SECURITY.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Content & Rights Policy](docs/CONTENT_POLICY.md)

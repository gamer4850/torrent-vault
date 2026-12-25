# Project Architecture

## Layers
- **Frontend (`frontend/`)**: Semantic HTML5, modular CSS design tokens (`tokens.css` → `base.css` → `layout.css` → `components.css` → `pages.css`), Vanilla JavaScript ES modules (`api.js`, `auth.js`, `components.js`, `utils.js`, plus page modules). Zero frontend frameworks.
- **Backend (`backend/`)**: Node.js + Express.js ES module REST API with Zod validation, Helmet headers, CORS origin restrictions, rate limiting, centralized error handling, and structured redacted logging.
- **Database (`database/`)**: Versioned Supabase PostgreSQL migrations (`001_initial_schema.sql`, `002_rls_policies.sql`), safe sample seed, and manual RLS verification script.

## Data Modes
1. **Local Dev Mode (`DATA_MODE=local`)**: Persistent file-backed JSON store (`backend/data/local-db.json`) with Node `scrypt` password hashing and HMAC-SHA256 tokens so the full stack runs and passes tests immediately without external credentials.
2. **Supabase Mode (`DATA_MODE=supabase`)**: Uses Supabase Auth JWT verification and service-role admin client server-side only. Never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code.

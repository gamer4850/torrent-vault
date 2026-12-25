# Security Notes

- **Secrets**: Never commit `.env`. Service-role keys stay strictly server-side.
- **Auth & Roles**: Admin role checks run server-side via `requireAdmin` and in Supabase via `public.is_admin()` reading the isolated `admin_roles` table.
- **Input Validation**: All request payloads are validated with Zod (`backend/src/validators/schemas.js`).
- **Magnet URI Validation**: Enforces BitTorrent `urn:btih:` structure; URI syntax never certifies legal rights or file safety.
- **XSS Protection**: All dynamic strings rendered in frontend templates pass through `escapeHtml()`. External URLs are checked via `isSafeUrl()`.
- **HTTP Hardening**: Helmet headers, CORS origin restrictions, JSON body size cap (`256kb`), and route-specific rate limiting.
- **Logging**: Structured JSON logger redacts sensitive keys (`password`, `token`, `authorization`, `serviceRoleKey`, `secret`).

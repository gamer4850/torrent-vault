# API Documentation

Base URL: `/api` (local default: `http://localhost:3000/api`)

## Public Endpoints
- `GET /api/health` — Service status and active `dataMode`.
- `GET /api/games?q=&genre=&platform=&year=&sort=&featured=&page=&limit=` — Paginated published games.
- `GET /api/games/:slug` — Full published game record, categories, screenshots, requirements, **approved** releases only, reviews, related games.
- `GET /api/categories` — Active categories with published game counts.
- `GET /api/categories/:slug` — Category detail and published games.
- `GET /api/releases` / `GET /api/releases/:id` — Approved public releases only.
- `POST /api/reports` — Submit a content/listing report.
- `POST /api/contact` — Submit a contact inquiry.

## Auth Endpoints
- `POST /api/auth/register` — `{ displayName, email, password }`
- `POST /api/auth/login` — `{ email, password }`
- `POST /api/auth/logout`
- `GET /api/auth/me` *(Bearer token)*
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password`

## Authenticated Member Endpoints (`Bearer <token>`)
- `GET/PATCH /api/profile`
- `GET/POST /api/favorites`, `DELETE /api/favorites/:gameId`
- `GET/POST /api/collections`, `DELETE /api/collections/:gameId`
- `GET/POST/DELETE /api/history`
- `GET /api/reviews/mine`, `POST /api/reviews`, `DELETE /api/reviews/:id`

## Admin Endpoints (`Bearer <admin token>`)
- `GET /api/admin/dashboard`
- `GET/POST/PATCH/DELETE /api/admin/games`
- `GET/POST/PATCH /api/admin/categories`
- `GET/POST/PATCH/DELETE /api/admin/releases`
- `POST /api/admin/releases/:id/review` — `{ decision: "approve" | "reject" | "unpublish" | "pending_review", rejection_reason? }`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id`
- `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`
- `GET /api/admin/audit-logs`

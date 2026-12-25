# Database Schema & RLS

See `database/migrations/001_initial_schema.sql` and `002_rls_policies.sql`.

## Tables (15)
1. `profiles` — User profile metadata extending `auth.users`.
2. `admin_roles` — Isolated role assignments (`user`, `moderator`, `admin`).
3. `categories` — Dynamic genre definitions.
4. `games` — Core catalogue records (`draft`, `published`, `archived`).
5. `game_categories` — Many-to-many join between games and categories.
6. `game_images` — Additional artwork assets per game.
7. `game_screenshots` — Ordered screenshot gallery records.
8. `system_requirements` — `minimum` and `recommended` hardware tiers.
9. `torrent_listings` — Manually entered release records requiring source URL, rights notes, and approval workflow.
10. `favorites` — Per-user favorite games.
11. `user_collections` — Per-user shelves (`backlog`, `playing`, `completed`, `wishlist`).
12. `browsing_history` — Per-user private view history.
13. `reviews` — User reviews and 1–5 ratings.
14. `reports` — Moderation queue for games, releases, and reviews.
15. `audit_logs` — Append-only administrative activity log.

## RLS Status
Policies are written in `002_rls_policies.sql` and cover all 15 tables. **Not yet executed against a live Supabase instance** because no Supabase project credentials were provided in this environment. Run `database/tests/verify_rls_manual.sql` in the Supabase SQL Editor after migrating.

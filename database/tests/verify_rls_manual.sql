-- TORRENT VAULT — Manual RLS Verification Checklist
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

SET LOCAL ROLE anon;
SELECT count(*) AS visible_non_published_games FROM public.games WHERE status <> 'published';
SELECT count(*) AS visible_non_approved_listings FROM public.torrent_listings WHERE status <> 'approved';
SELECT count(*) AS visible_audit_logs FROM public.audit_logs;
RESET ROLE;

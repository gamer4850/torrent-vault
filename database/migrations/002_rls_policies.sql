-- TORRENT VAULT — 002_rls_policies.sql
-- Enables Row Level Security (RLS) on all exposed tables and defines strict least-privilege policies.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_screenshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.torrent_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browsing_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own profile or admin reads all"
  ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users update own editable profile fields"
  ON public.profiles FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND account_status = (SELECT p.account_status FROM public.profiles p WHERE p.id = auth.uid()));
CREATE POLICY "Admins manage all profiles"
  ON public.profiles FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users read own role or admin reads all"
  ON public.admin_roles FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Only admins manage roles"
  ON public.admin_roles FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads active categories"
  ON public.categories FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "Admins manage categories"
  ON public.categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads published games"
  ON public.games FOR SELECT USING (status = 'published' OR public.is_admin());
CREATE POLICY "Admins manage games"
  ON public.games FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads categories of published games"
  ON public.game_categories FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.games g WHERE g.id = game_id AND (g.status = 'published' OR public.is_admin())));
CREATE POLICY "Admins manage game_categories"
  ON public.game_categories FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads images of published games"
  ON public.game_images FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.games g WHERE g.id = game_id AND (g.status = 'published' OR public.is_admin())));
CREATE POLICY "Admins manage game_images"
  ON public.game_images FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads screenshots of published games"
  ON public.game_screenshots FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.games g WHERE g.id = game_id AND (g.status = 'published' OR public.is_admin())));
CREATE POLICY "Admins manage game_screenshots"
  ON public.game_screenshots FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads requirements of published games"
  ON public.system_requirements FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.games g WHERE g.id = game_id AND (g.status = 'published' OR public.is_admin())));
CREATE POLICY "Admins manage system_requirements"
  ON public.system_requirements FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public reads approved listings of published games"
  ON public.torrent_listings FOR SELECT
  USING ((status = 'approved' AND EXISTS (SELECT 1 FROM public.games g WHERE g.id = game_id AND g.status = 'published')) OR public.is_admin());
CREATE POLICY "Admins manage torrent_listings"
  ON public.torrent_listings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Users manage own favorites"
  ON public.favorites FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own collections"
  ON public.user_collections FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own browsing history"
  ON public.browsing_history FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public reads published reviews"
  ON public.reviews FOR SELECT USING (status = 'published' OR auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users insert own reviews"
  ON public.reviews FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'published');
CREATE POLICY "Users update own reviews"
  ON public.reviews FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own reviews"
  ON public.reviews FOR DELETE USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Admins moderate reviews"
  ON public.reviews FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Anyone can submit a report"
  ON public.reports FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admins view and manage reports"
  ON public.reports FOR SELECT USING (public.is_admin() OR auth.uid() = reporter_id);
CREATE POLICY "Admins update reports"
  ON public.reports FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Only admins read audit logs"
  ON public.audit_logs FOR SELECT USING (public.is_admin());

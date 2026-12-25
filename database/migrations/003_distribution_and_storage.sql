-- TORRENT VAULT — 003_distribution_and_storage.sql
-- Additive, non-destructive migration for existing Supabase project (tgndlueykaysuarachfs).
-- Does NOT drop, reset, truncate, or overwrite any existing data.

-- 1. Extend torrent_listings into a flexible authorized distribution-reference table
ALTER TABLE public.torrent_listings
  ADD COLUMN IF NOT EXISTS distribution_type TEXT NOT NULL DEFAULT 'magnet'
    CHECK (distribution_type IN ('magnet', 'authorized_url', 'open_release', 'mirror')),
  ADD COLUMN IF NOT EXISTS external_distribution_url TEXT,
  ADD COLUMN IF NOT EXISTS additional_notes TEXT DEFAULT '';

-- Allow magnet_uri to be optional when an authorized external_distribution_url is provided
ALTER TABLE public.torrent_listings
  ALTER COLUMN magnet_uri DROP NOT NULL;

ALTER TABLE public.torrent_listings
  DROP CONSTRAINT IF EXISTS chk_distribution_reference_present;

ALTER TABLE public.torrent_listings
  ADD CONSTRAINT chk_distribution_reference_present CHECK (
    (magnet_uri IS NOT NULL AND magnet_uri <> '')
    OR (external_distribution_url IS NOT NULL AND external_distribution_url <> '')
  );

-- 2. Supabase Storage bucket for game cover, hero, and screenshot artwork
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'game-artwork',
  'game-artwork',
  TRUE,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Public read access for published artwork
DROP POLICY IF EXISTS "Public reads game artwork" ON storage.objects;
CREATE POLICY "Public reads game artwork"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'game-artwork');

-- Only administrators may upload, update, or delete artwork
DROP POLICY IF EXISTS "Admins manage game artwork" ON storage.objects;
CREATE POLICY "Admins manage game artwork"
  ON storage.objects FOR ALL
  USING (bucket_id = 'game-artwork' AND public.is_admin())
  WITH CHECK (bucket_id = 'game-artwork' AND public.is_admin());

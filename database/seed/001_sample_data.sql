-- TORRENT VAULT — 001_sample_data.sql
-- Clearly identified sample catalogue entries ONLY. No unauthorized download links.

INSERT INTO public.categories (name, slug, description, sort_order) VALUES
  ('Action', 'action', 'Fast-paced combat, movement, and reflex-driven PC experiences.', 1),
  ('Adventure', 'adventure', 'Exploration, storytelling, and discovery-led journeys.', 2),
  ('RPG', 'rpg', 'Role-playing games focused on character growth and world-building.', 3),
  ('First-Person Shooter', 'first-person-shooter', 'Precision gunplay and tactical first-person action.', 4),
  ('Third-Person Shooter', 'third-person-shooter', 'Over-the-shoulder action and cover-based combat.', 5),
  ('Racing', 'racing', 'High-speed arcade and simulation motorsport titles.', 6),
  ('Sports', 'sports', 'Competitive athletics and team management games.', 7),
  ('Strategy', 'strategy', 'Real-time and turn-based tactical planning experiences.', 8),
  ('Simulation', 'simulation', 'Systems, colony, and sandbox management simulations.', 9),
  ('Horror', 'horror', 'Atmospheric tension, survival suspense, and psychological thrills.', 10),
  ('Survival', 'survival', 'Resource gathering, crafting, and environmental endurance.', 11),
  ('Indie', 'indie', 'Independent studio projects and open-license community builds.', 12),
  ('Open World', 'open-world', 'Expansive interconnected maps designed for free exploration.', 13),
  ('Fighting', 'fighting', 'Head-to-head competitive martial and arena combat.', 14),
  ('Puzzle', 'puzzle', 'Logic, physics, and pattern-solving challenges.', 15)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.games (
  title, slug, short_description, full_description,
  cover_image_url, hero_image_url, developer, publisher,
  release_date, platforms, tags, official_website_url, status, is_featured
) VALUES
(
  'Aether Drift (Sample)', 'aether-drift',
  'Open-license anti-gravity racer sample entry with clean modular track tools.',
  'Sample catalogue record demonstrating how TORRENT VAULT displays indie and open-license PC games, system requirements, screenshots, and manually reviewed release records.',
  '/assets/images/aether-drift-cover.svg', '/assets/images/aether-drift-hero.svg',
  'Northwind Interactive (Sample)', 'Vault Open Catalogue', '2026-08-14',
  ARRAY['Windows', 'Linux'], ARRAY['sample', 'open-license', 'sci-fi'],
  'https://example.org/aether-drift', 'published', TRUE
),
(
  'Ironhold Chronicles (Sample)', 'ironhold-chronicles',
  'Party-based tactical RPG sample record built for catalogue demonstration.',
  'Sample RPG listing showcasing rich game details, dual-tier system requirements, community reviews, and release-status workflows.',
  '/assets/images/ironhold-chronicles-cover.svg', '/assets/images/ironhold-chronicles-hero.svg',
  'Obsidian Hearth Studio (Sample)', 'Vault Open Catalogue', '2026-05-02',
  ARRAY['Windows'], ARRAY['sample', 'tactical', 'turn-based'],
  'https://example.org/ironhold-chronicles', 'published', TRUE
),
(
  'Signal Zero (Sample)', 'signal-zero',
  'Turn-based orbital infiltration tactics sample with mod-friendly data files.',
  'Sample entry illustrating genre filtering, related-game matching, and authorized open-build release references.',
  '/assets/images/signal-zero-cover.svg', '/assets/images/signal-zero-hero.svg',
  'Vectorline Works (Sample)', 'Vault Open Catalogue', '2026-10-19',
  ARRAY['Windows', 'Linux', 'macOS'], ARRAY['sample', 'sci-fi', 'tactics'],
  'https://example.org/signal-zero', 'published', TRUE
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.game_categories (game_id, category_id)
SELECT g.id, c.id FROM public.games g, public.categories c
WHERE (g.slug = 'aether-drift' AND c.slug IN ('racing', 'indie', 'action'))
   OR (g.slug = 'ironhold-chronicles' AND c.slug IN ('rpg', 'strategy', 'adventure'))
   OR (g.slug = 'signal-zero' AND c.slug IN ('strategy', 'indie', 'action'))
ON CONFLICT DO NOTHING;

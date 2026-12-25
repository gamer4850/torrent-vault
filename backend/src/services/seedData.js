import crypto from "node:crypto";
import { hashPassword } from "../utils/security.js";
import { env } from "../config/env.js";

const id = () => crypto.randomUUID();

export function createInitialSeed() {
  const now = new Date().toISOString();
  const adminId = id();
  const demoUserId = id();

  const categories = [
    ["Action", "action", "Fast-paced combat, movement, and reflex-driven PC experiences."],
    ["Adventure", "adventure", "Exploration, storytelling, and discovery-led journeys."],
    ["RPG", "rpg", "Role-playing games focused on character growth and world-building."],
    ["First-Person Shooter", "first-person-shooter", "Precision gunplay and tactical first-person action."],
    ["Third-Person Shooter", "third-person-shooter", "Over-the-shoulder action and cover-based combat."],
    ["Racing", "racing", "High-speed arcade and simulation motorsport titles."],
    ["Sports", "sports", "Competitive athletics and team management games."],
    ["Strategy", "strategy", "Real-time and turn-based tactical planning experiences."],
    ["Simulation", "simulation", "Systems, colony, and sandbox management simulations."],
    ["Horror", "horror", "Atmospheric tension, survival suspense, and psychological thrills."],
    ["Survival", "survival", "Resource gathering, crafting, and environmental endurance."],
    ["Indie", "indie", "Independent studio projects and open-license community builds."],
    ["Open World", "open-world", "Expansive interconnected maps designed for free exploration."],
    ["Fighting", "fighting", "Head-to-head competitive martial and arena combat."],
    ["Puzzle", "puzzle", "Logic, physics, and pattern-solving challenges."]
  ].map(([name, slug, description], idx) => ({
    id: id(), name, slug, description, artwork_url: null, is_active: true, sort_order: idx + 1, created_at: now, updated_at: now
  }));

  const rawGames = [
    { slug: "aether-drift", title: "Aether Drift", short_description: "Open-license anti-gravity racer sample entry with clean modular track tools.", full_description: "Aether Drift is a clearly labeled sample catalogue record built to demonstrate how TORRENT VAULT displays indie and open-license PC games, system requirements, screenshots, and manually reviewed release records.", developer: "Northwind Interactive", publisher: "Vault Open Catalogue", release_date: "2026-08-14", platforms: ["Windows", "Linux"], tags: ["sample", "open-license", "sci-fi", "singleplayer"], categories: ["racing", "indie", "action"], is_featured: true },
    { slug: "ironhold-chronicles", title: "Ironhold Chronicles", short_description: "Party-based tactical RPG sample showcasing dual-tier hardware specs and reviews.", full_description: "Ironhold Chronicles is a sample RPG record illustrating rich detail pages, party strategy tagging, user ratings from real reviews, and curated release workflows inside TORRENT VAULT.", developer: "Obsidian Hearth Studio", publisher: "Vault Open Catalogue", release_date: "2026-05-02", platforms: ["Windows"], tags: ["sample", "tactical", "story-rich", "turn-based"], categories: ["rpg", "strategy", "adventure"], is_featured: true },
    { slug: "signal-zero", title: "Signal Zero", short_description: "Turn-based orbital infiltration tactics sample with mod-friendly data files.", full_description: "Signal Zero is a fictional sample catalogue entry demonstrating genre filtering, related-game matching via shared categories, and authorized open-build release references.", developer: "Vectorline Works", publisher: "Vault Open Catalogue", release_date: "2026-10-19", platforms: ["Windows", "Linux", "macOS"], tags: ["sample", "stealth", "sci-fi", "tactics"], categories: ["strategy", "indie", "action"], is_featured: true },
    { slug: "redline-horizon", title: "Redline Horizon", short_description: "Arcade coastal motorsport sample with split-screen metadata and crisp visuals.", full_description: "Redline Horizon is a sample catalogue item demonstrating high-contrast racing artwork, release-year filtering, and platform badges. No commercial copyrighted files are linked.", developer: "Apex Meridian", publisher: "Vault Open Catalogue", release_date: "2025-11-22", platforms: ["Windows", "Linux"], tags: ["sample", "arcade", "split-screen", "fast-paced"], categories: ["racing", "sports", "action"], is_featured: false },
    { slug: "hollow-signal", title: "Hollow Signal", short_description: "Atmospheric deep-sea research station horror sample entry.", full_description: "Hollow Signal showcases how horror and narrative titles appear in TORRENT VAULT with system requirements, screenshots, community review discussions, and moderation reporting.", developer: "Nightwatch Collective", publisher: "Vault Open Catalogue", release_date: "2025-10-31", platforms: ["Windows"], tags: ["sample", "atmospheric", "story-rich", "horror"], categories: ["horror", "adventure", "survival"], is_featured: false },
    { slug: "terra-architect", title: "Terra Architect", short_description: "Modular colony builder and atmospheric systems simulation sample.", full_description: "Terra Architect demonstrates simulation and sandbox categorization, long-form descriptions, and multi-platform support indicators in the public game library.", developer: "Canopy Digital", publisher: "Vault Open Catalogue", release_date: "2026-03-11", platforms: ["Windows", "Linux", "macOS"], tags: ["sample", "sandbox", "building", "management"], categories: ["simulation", "strategy", "indie"], is_featured: false },
    { slug: "bastion-protocol", title: "Bastion Protocol", short_description: "Co-op tactical first-person shooter sample entry with clean loadout specs.", full_description: "Bastion Protocol is a clearly marked sample FPS entry created for demonstrating catalogue search, multi-genre filtering, and release review queues.", developer: "Kestrel Foundry", publisher: "Vault Open Catalogue", release_date: "2026-07-04", platforms: ["Windows"], tags: ["sample", "co-op", "tactical", "fps"], categories: ["first-person-shooter", "action"], is_featured: false },
    { slug: "solstice-runners", title: "Solstice Runners", short_description: "Stylized open-world courier adventure sample built for discovery testing.", full_description: "Solstice Runners highlights open-world exploration tags, indie studio attribution, and related-game matching across shared categories.", developer: "Sunpath Games", publisher: "Vault Open Catalogue", release_date: "2025-06-18", platforms: ["Windows", "macOS"], tags: ["sample", "exploration", "stylized", "open-world"], categories: ["open-world", "adventure", "indie"], is_featured: false },
    { slug: "orbital-foundry", title: "Orbital Foundry", short_description: "Zero-gravity logistics and orbital manufacturing strategy sample.", full_description: "Orbital Foundry provides a realistic strategy/simulation catalogue entry with structured hardware requirements and clean documentation metadata.", developer: "Canopy Digital", publisher: "Vault Open Catalogue", release_date: "2024-12-09", platforms: ["Windows", "Linux"], tags: ["sample", "automation", "space", "strategy"], categories: ["strategy", "simulation"], is_featured: false },
    { slug: "frostline-outpost", title: "Frostline Outpost", short_description: "Arctic weather endurance and base-repair survival sample record.", full_description: "Frostline Outpost is a fictional sample survival game demonstrating multi-facet filtering across platform, genre, and release year.", developer: "Boreal Works", publisher: "Vault Open Catalogue", release_date: "2024-09-25", platforms: ["Windows"], tags: ["sample", "crafting", "winter", "survival"], categories: ["survival", "open-world", "adventure"], is_featured: false },
    { slug: "prism-circuit", title: "Prism Circuit", short_description: "Minimalist optical routing and logic puzzle sample entry.", full_description: "Prism Circuit is a sample puzzle listing tailored to low-end PC specifications and keyboard-accessible discovery flows.", developer: "Vectorline Works", publisher: "Vault Open Catalogue", release_date: "2026-01-15", platforms: ["Windows", "Linux", "macOS"], tags: ["sample", "minimalist", "logic", "puzzle"], categories: ["puzzle", "indie"], is_featured: false },
    { slug: "iron-ring-arena", title: "Iron Ring Arena", short_description: "Crisp frame-data competitive arena fighter sample entry.", full_description: "Iron Ring Arena is a sample fighting game listing created to complete all major PC genre categories during local testing and review.", developer: "Apex Meridian", publisher: "Vault Open Catalogue", release_date: "2025-04-08", platforms: ["Windows"], tags: ["sample", "competitive", "local-multiplayer", "fighter"], categories: ["fighting", "action", "sports"], is_featured: false }
  ];

  const games = rawGames.map((g, i) => {
    const created = new Date(Date.now() - (rawGames.length - i) * 86400000 * 3).toISOString();
    return {
      id: id(), slug: g.slug, title: g.title, short_description: g.short_description, full_description: g.full_description,
      cover_image_url: `/assets/images/${g.slug}-cover.svg`, hero_image_url: `/assets/images/${g.slug}-hero.svg`,
      developer: g.developer, publisher: g.publisher, release_date: g.release_date, platforms: g.platforms,
      tags: g.tags, category_slugs: g.categories, official_website_url: `https://example.org/${g.slug}`, trailer_url: null,
      status: "published", is_featured: g.is_featured,
      screenshots: [
        { id: id(), image_url: `/assets/images/${g.slug}-hero.svg`, caption: `${g.title} key scene (sample artwork)` },
        { id: id(), image_url: `/assets/images/${g.slug}-cover.svg`, caption: `${g.title} promotional poster (sample artwork)` }
      ],
      system_requirements: {
        minimum: { os: "Windows 10 64-bit / Ubuntu 22.04 LTS", processor: "Quad-core 2.6 GHz", memory: "8 GB RAM", graphics: "DirectX 11 / Vulkan (2 GB VRAM)", storage: "4 GB available space", additional_notes: "Sample hardware profile." },
        recommended: { os: "Windows 11 64-bit / Ubuntu 24.04 LTS", processor: "6-core 3.4 GHz", memory: "16 GB RAM", graphics: "DirectX 12 / Vulkan (6 GB VRAM)", storage: "8 GB SSD available space", additional_notes: "Sample hardware profile." }
      },
      created_by: adminId, created_at: created, updated_at: created
    };
  });

  const bySlug = (slug) => games.find((g) => g.slug === slug)?.id;

  const releases = [
    { id: id(), game_id: bySlug("aether-drift"), display_name: "Aether Drift v1.2.0 — Open-License Demo Build (Sample)", version: "1.2.0", platform: "Multi-Platform", language: "English", file_size_bytes: 1_240_000_000, release_date: "2026-08-14", magnet_uri: "magnet:?xt=urn:btih:1111111111111111111111111111111111111111&dn=AetherDrift-v1.2.0-Sample-Demo", torrent_file_url: null, source_page_url: "https://example.org/aether-drift/releases/1.2.0", rights_notes: "SAMPLE RECORD: Fictional open-license (CC-BY-4.0 style) demo release placeholder for workflow testing.", evidence_notes: "Local dev seed entry — no copyrighted commercial files.", status: "approved", submitted_by: adminId, reviewed_by: adminId, reviewed_at: now, rejection_reason: "", created_at: now, updated_at: now },
    { id: id(), game_id: bySlug("ironhold-chronicles"), display_name: "Ironhold Chronicles v0.9.4 — Public Playtest Sample", version: "0.9.4", platform: "Windows", language: "English", file_size_bytes: 2_850_000_000, release_date: "2026-05-02", magnet_uri: "magnet:?xt=urn:btih:2222222222222222222222222222222222222222&dn=Ironhold-Chronicles-v0.9.4-Sample", torrent_file_url: null, source_page_url: "https://example.org/ironhold-chronicles/playtest", rights_notes: "SAMPLE RECORD: Fictional studio-authorized playtest package for demonstrating approved listing display.", evidence_notes: "Approved in local seed data.", status: "approved", submitted_by: adminId, reviewed_by: adminId, reviewed_at: now, rejection_reason: "", created_at: now, updated_at: now },
    { id: id(), game_id: bySlug("signal-zero"), display_name: "Signal Zero v1.0.1 — Mod SDK Package (Sample)", version: "1.0.1", platform: "Linux", language: "English", file_size_bytes: 640_000_000, release_date: "2026-10-19", magnet_uri: "magnet:?xt=urn:btih:3333333333333333333333333333333333333333&dn=SignalZero-ModSDK-v1.0.1-Sample", torrent_file_url: null, source_page_url: "https://example.org/signal-zero/sdk", rights_notes: "SAMPLE RECORD: Fictional MIT-licensed modding toolkit placeholder.", evidence_notes: "Seeded for UI verification only.", status: "approved", submitted_by: adminId, reviewed_by: adminId, reviewed_at: now, rejection_reason: "", created_at: now, updated_at: now },
    { id: id(), game_id: bySlug("terra-architect"), display_name: "Terra Architect v1.4.0 — Pending Review Sample", version: "1.4.0", platform: "Multi-Platform", language: "English", file_size_bytes: 1_920_000_000, release_date: "2026-03-11", magnet_uri: "magnet:?xt=urn:btih:4444444444444444444444444444444444444444&dn=TerraArchitect-v1.4.0-Pending", torrent_file_url: null, source_page_url: "https://example.org/terra-architect/releases", rights_notes: "Pending human verification of distribution permission letter.", evidence_notes: "Intentionally left pending_review so admins can test approval workflow.", status: "pending_review", submitted_by: adminId, reviewed_by: null, reviewed_at: null, rejection_reason: "", created_at: now, updated_at: now }
  ];

  const users = [
    { id: adminId, email: env.localAdminEmail, password_hash: hashPassword(env.localAdminPassword), username: "vault_admin", display_name: "Vault Administrator", avatar_url: null, bio: "Catalogue administrator (local dev seed account).", role: "admin", account_status: "active", email_verified: true, created_at: now, updated_at: now },
    { id: demoUserId, email: "member@torrentvault.local", password_hash: hashPassword("MemberPass!2026"), username: "alex_gamer", display_name: "Alex Mercer", avatar_url: null, bio: "Indie tactics and colony-sim enthusiast (local dev sample member).", role: "user", account_status: "active", email_verified: true, created_at: now, updated_at: now }
  ];

  const reviews = [
    { id: id(), user_id: demoUserId, game_id: bySlug("aether-drift"), rating: 5, title: "Super clean sample catalogue entry", body: "Great example of how system requirements, artwork, and approved open-license listings fit together cleanly.", status: "published", created_at: now, updated_at: now },
    { id: id(), user_id: adminId, game_id: bySlug("ironhold-chronicles"), rating: 4, title: "Well-structured RPG metadata", body: "Clear hardware specs and thoughtful turn-based tagging make browsing related games effortless.", status: "published", created_at: now, updated_at: now }
  ];

  const reports = [
    { id: id(), entity_type: "release", entity_id: releases[0].id, reporter_id: demoUserId, reporter_email: "member@torrentvault.local", reason: "broken_link", details: "Sample report queued for demonstrating the admin moderation workflow.", status: "open", admin_notes: "", resolved_by: null, resolved_at: null, created_at: now, updated_at: now }
  ];

  return {
    users, categories, games, releases,
    favorites: [{ id: id(), user_id: demoUserId, game_id: bySlug("aether-drift"), created_at: now }],
    collections: [{ id: id(), user_id: demoUserId, game_id: bySlug("ironhold-chronicles"), shelf_status: "playing", personal_notes: "Checking out sample metadata.", created_at: now, updated_at: now }],
    history: [{ id: id(), user_id: demoUserId, game_id: bySlug("signal-zero"), viewed_at: now }],
    reviews, reports,
    audit_logs: [{ id: id(), actor_id: adminId, actor_email: env.localAdminEmail, action: "seed.initialized", entity_type: "system", entity_id: "local-db", summary: "Initialized local development catalogue with 15 categories and 12 sample games.", created_at: now }],
    contact_messages: [],
    reset_tokens: []
  };
}

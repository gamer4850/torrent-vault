import { getDb, hydrateGameSummary } from "../services/localStore.js";
import { AppError } from "../utils/security.js";

function parsePagination(query, defaultLimit = 12, maxLimit = 48) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function listGames(req, res) {
  const db = getDb();
  const { page, limit, offset } = parsePagination(req.query);
  const search = String(req.query.q || "").trim().toLowerCase();
  const genre = String(req.query.genre || req.query.category || "").trim().toLowerCase();
  const platform = String(req.query.platform || "").trim();
  const developer = String(req.query.developer || "").trim().toLowerCase();
  const publisher = String(req.query.publisher || "").trim().toLowerCase();
  const year = String(req.query.year || "").trim();
  const featured = req.query.featured === "true";
  const sort = String(req.query.sort || "recent").toLowerCase();

  let items = db.games.filter((g) => g.status === "published");
  if (featured) items = items.filter((g) => g.is_featured);
  if (search) items = items.filter((g) => g.title.toLowerCase().includes(search) || g.developer.toLowerCase().includes(search) || g.publisher.toLowerCase().includes(search) || g.tags.some((t) => t.toLowerCase().includes(search)));
  if (genre) items = items.filter((g) => g.category_slugs.includes(genre));
  if (platform) items = items.filter((g) => g.platforms.some((p) => p.toLowerCase() === platform.toLowerCase()));
  if (developer) items = items.filter((g) => g.developer.toLowerCase().includes(developer));
  if (publisher) items = items.filter((g) => g.publisher.toLowerCase().includes(publisher));
  if (year && /^\d{4}$/.test(year)) items = items.filter((g) => g.release_date && g.release_date.startsWith(year));

  const hydrated = items.map(hydrateGameSummary);
  if (sort === "title") hydrated.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === "title_desc") hydrated.sort((a, b) => b.title.localeCompare(a.title));
  else if (sort === "release_date") hydrated.sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
  else if (sort === "oldest") hydrated.sort((a, b) => (a.release_date || "9999").localeCompare(b.release_date || "9999"));
  else if (sort === "popular") hydrated.sort((a, b) => (b.review_count - a.review_count) || ((b.average_rating ?? -1) - (a.average_rating ?? -1)));
  else if (sort === "rating") hydrated.sort((a, b) => (b.average_rating ?? -1) - (a.average_rating ?? -1));
  else if (sort === "updated") hydrated.sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
  else hydrated.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

  const total = hydrated.length;
  const allPublished = db.games.filter((g) => g.status === "published");
  const years = [...new Set(allPublished.map((g) => (g.release_date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort((a, b) => b.localeCompare(a));
  const developers = [...new Set(allPublished.map((g) => g.developer).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const publishers = [...new Set(allPublished.map((g) => g.publisher).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  res.json({
    data: hydrated.slice(offset, offset + limit),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    facets: { years, platforms: ["Windows", "Linux", "macOS"], developers, publishers }
  });
}

export function getGameBySlug(req, res, next) {
  const db = getDb();
  const slug = String(req.params.slug || "").toLowerCase();
  const game = db.games.find((g) => g.slug === slug && g.status === "published");
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found in the public catalogue."));

  const summary = hydrateGameSummary(game);
  const categories = db.categories.filter((c) => c.is_active && game.category_slugs.includes(c.slug));
  const approvedReleases = db.releases
    .filter((r) => r.game_id === game.id && r.status === "approved")
    .map(({ id, game_id, display_name, distribution_type, version, platform, language, file_size_bytes, release_date, magnet_uri, external_distribution_url, torrent_file_url, source_page_url, rights_notes, additional_notes, reviewed_at, status }) => ({ id, game_id, display_name, distribution_type: distribution_type || "magnet", version, platform, language, file_size_bytes, release_date, magnet_uri: magnet_uri || null, external_distribution_url: external_distribution_url || null, torrent_file_url, source_page_url, rights_notes, additional_notes: additional_notes || "", reviewed_at, status }));
  const reviews = db.reviews
    .filter((r) => r.game_id === game.id && r.status === "published")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => {
      const author = db.users.find((u) => u.id === r.user_id);
      return { id: r.id, user_id: r.user_id, author_name: author?.display_name || "Vault Member", rating: r.rating, title: r.title, body: r.body, created_at: r.created_at, updated_at: r.updated_at };
    });
  const related = db.games
    .filter((g) => g.id !== game.id && g.status === "published" && g.category_slugs.some((s) => game.category_slugs.includes(s)))
    .slice(0, 4).map(hydrateGameSummary);

  res.json({
    data: {
      ...summary, full_description: game.full_description, official_website_url: game.official_website_url, trailer_url: game.trailer_url,
      categories, screenshots: game.screenshots || [], system_requirements: game.system_requirements || {},
      releases: approvedReleases, reviews, related_games: related,
      viewer_state: {
        is_favorited: req.user ? db.favorites.some((f) => f.user_id === req.user.id && f.game_id === game.id) : false,
        collection_entry: req.user ? db.collections.find((c) => c.user_id === req.user.id && c.game_id === game.id) || null : null
      }
    }
  });
}

export function listCategories(_req, res) {
  const db = getDb();
  const published = db.games.filter((g) => g.status === "published");
  const categories = db.categories.filter((c) => c.is_active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((c) => ({ ...c, game_count: published.filter((g) => g.category_slugs.includes(c.slug)).length }));
  res.json({ data: categories });
}

export function getCategoryBySlug(req, res, next) {
  const db = getDb();
  const slug = String(req.params.slug || "").toLowerCase();
  const category = db.categories.find((c) => c.slug === slug && c.is_active);
  if (!category) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
  const games = db.games.filter((g) => g.status === "published" && g.category_slugs.includes(slug)).map(hydrateGameSummary);
  res.json({ data: { ...category, game_count: games.length, games } });
}

export function listApprovedReleases(req, res) {
  const db = getDb();
  const gameId = req.query.game_id ? String(req.query.game_id) : null;
  const publishedGameIds = new Set(db.games.filter((g) => g.status === "published").map((g) => g.id));
  let releases = db.releases.filter((r) => r.status === "approved" && publishedGameIds.has(r.game_id));
  if (gameId) releases = releases.filter((r) => r.game_id === gameId);
  res.json({ data: releases.map(({ id, game_id, display_name, version, platform, language, file_size_bytes, release_date, magnet_uri, torrent_file_url, source_page_url, rights_notes, reviewed_at }) => ({ id, game_id, display_name, version, platform, language, file_size_bytes, release_date, magnet_uri, torrent_file_url, source_page_url, rights_notes, reviewed_at })) });
}

export function getApprovedReleaseById(req, res, next) {
  const db = getDb();
  const r = db.releases.find((x) => x.id === req.params.id && x.status === "approved");
  if (!r) return next(new AppError(404, "RELEASE_NOT_FOUND", "Approved release not found."));
  const game = db.games.find((g) => g.id === r.game_id && g.status === "published");
  if (!game) return next(new AppError(404, "RELEASE_NOT_FOUND", "Associated game is not publicly available."));
  res.json({ data: { id: r.id, game_id: r.game_id, game_title: game.title, game_slug: game.slug, display_name: r.display_name, version: r.version, platform: r.platform, language: r.language, file_size_bytes: r.file_size_bytes, release_date: r.release_date, magnet_uri: r.magnet_uri, torrent_file_url: r.torrent_file_url, source_page_url: r.source_page_url, rights_notes: r.rights_notes, reviewed_at: r.reviewed_at } });
}

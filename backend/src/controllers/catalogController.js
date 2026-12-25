import { getDb, hydrateGameSummary } from "../services/localStore.js";
import { getSupabaseAdmin } from "../middleware/auth.js";
import { isSupabaseMode, hydrateGamesFromSupabase, loadGameExtras } from "../services/supabaseStore.js";
import { AppError } from "../utils/security.js";

function parsePagination(query, defaultLimit = 12, maxLimit = 48) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

function applyGameFiltersAndSort(items, query) {
  const search = String(query.q || "").trim().toLowerCase();
  const genre = String(query.genre || query.category || "").trim().toLowerCase();
  const platform = String(query.platform || "").trim();
  const developer = String(query.developer || "").trim().toLowerCase();
  const publisher = String(query.publisher || "").trim().toLowerCase();
  const year = String(query.year || "").trim();
  const featured = query.featured === "true";
  const sort = String(query.sort || "recent").toLowerCase();

  let filtered = items.slice();
  if (featured) filtered = filtered.filter((g) => g.is_featured);
  if (search) {
    filtered = filtered.filter((g) =>
      (g.title || "").toLowerCase().includes(search) ||
      (g.developer || "").toLowerCase().includes(search) ||
      (g.publisher || "").toLowerCase().includes(search) ||
      (g.tags || []).some((t) => String(t).toLowerCase().includes(search))
    );
  }
  if (genre) filtered = filtered.filter((g) => (g.category_slugs || []).includes(genre));
  if (platform) filtered = filtered.filter((g) => (g.platforms || []).some((p) => String(p).toLowerCase() === platform.toLowerCase()));
  if (developer) filtered = filtered.filter((g) => (g.developer || "").toLowerCase().includes(developer));
  if (publisher) filtered = filtered.filter((g) => (g.publisher || "").toLowerCase().includes(publisher));
  if (year && /^\d{4}$/.test(year)) filtered = filtered.filter((g) => g.release_date && String(g.release_date).startsWith(year));

  if (sort === "title") filtered.sort((a, b) => a.title.localeCompare(b.title));
  else if (sort === "title_desc") filtered.sort((a, b) => b.title.localeCompare(a.title));
  else if (sort === "release_date") filtered.sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
  else if (sort === "oldest") filtered.sort((a, b) => (a.release_date || "9999").localeCompare(b.release_date || "9999"));
  else if (sort === "popular") filtered.sort((a, b) => (b.review_count - a.review_count) || ((b.average_rating ?? -1) - (a.average_rating ?? -1)));
  else if (sort === "rating") filtered.sort((a, b) => (b.average_rating ?? -1) - (a.average_rating ?? -1));
  else if (sort === "updated") filtered.sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
  else filtered.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

  return filtered;
}

function buildFacets(allPublished) {
  const years = [...new Set(allPublished.map((g) => String(g.release_date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort((a, b) => b.localeCompare(a));
  const developers = [...new Set(allPublished.map((g) => g.developer).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const publishers = [...new Set(allPublished.map((g) => g.publisher).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { years, platforms: ["Windows", "Linux", "macOS"], developers, publishers };
}

export async function listGames(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query);

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: rows, error } = await client
        .from("games")
        .select("*")
        .eq("status", "published")
        .order("created_at", { ascending: false });
      if (error) return next(new AppError(500, "DB_ERROR", error.message));

      const allPublished = await hydrateGamesFromSupabase(client, rows || []);
      const filtered = applyGameFiltersAndSort(allPublished, req.query);
      const total = filtered.length;
      return res.json({
        data: filtered.slice(offset, offset + limit),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        facets: buildFacets(allPublished)
      });
    }

    const db = getDb();
    const allPublished = db.games.filter((g) => g.status === "published").map(hydrateGameSummary);
    const filtered = applyGameFiltersAndSort(allPublished, req.query);
    const total = filtered.length;

    res.json({
      data: filtered.slice(offset, offset + limit),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      facets: buildFacets(allPublished)
    });
  } catch (err) {
    next(err);
  }
}

export async function getGameBySlug(req, res, next) {
  try {
    const slug = String(req.params.slug || "").toLowerCase();

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: game, error } = await client
        .from("games")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found in the public catalogue."));

      const [summary] = await hydrateGamesFromSupabase(client, [game]);
      const extras = await loadGameExtras(client, game.id);

      const [catsRes, releasesRes, reviewsRes, allPubRes] = await Promise.all([
        client.from("game_categories").select("categories(id, name, slug, description, artwork_url, is_active)").eq("game_id", game.id),
        client.from("torrent_listings").select("id, game_id, display_name, distribution_type, version, platform, language, file_size_bytes, release_date, magnet_uri, external_distribution_url, torrent_file_url, source_page_url, rights_notes, additional_notes, reviewed_at, status").eq("game_id", game.id).eq("status", "approved").order("reviewed_at", { ascending: false }),
        client.from("reviews").select("id, user_id, rating, title, body, created_at, updated_at, profiles(display_name)").eq("game_id", game.id).eq("status", "published").order("created_at", { ascending: false }),
        client.from("games").select("*").eq("status", "published").neq("id", game.id).limit(20)
      ]);

      const categories = (catsRes.data || []).map((x) => x.categories).filter((c) => c && c.is_active);
      const reviews = (reviewsRes.data || []).map((r) => ({
        id: r.id,
        user_id: r.user_id,
        author_name: r.profiles?.display_name || "Vault Member",
        rating: r.rating,
        title: r.title,
        body: r.body,
        created_at: r.created_at,
        updated_at: r.updated_at
      }));

      const candidates = await hydrateGamesFromSupabase(client, allPubRes.data || []);
      const related = candidates
        .filter((g) => g.category_slugs.some((s) => summary.category_slugs.includes(s)))
        .slice(0, 4);

      let is_favorited = false;
      let collection_entry = null;
      if (req.user) {
        const [favRes, colRes] = await Promise.all([
          client.from("favorites").select("id").eq("user_id", req.user.id).eq("game_id", game.id).maybeSingle(),
          client.from("user_collections").select("*").eq("user_id", req.user.id).eq("game_id", game.id).maybeSingle()
        ]);
        is_favorited = Boolean(favRes.data);
        collection_entry = colRes.data || null;
      }

      return res.json({
        data: {
          ...summary,
          full_description: game.full_description,
          official_website_url: game.official_website_url,
          trailer_url: game.trailer_url,
          categories,
          screenshots: extras.screenshots,
          system_requirements: extras.system_requirements,
          releases: releasesRes.data || [],
          reviews,
          related_games: related,
          viewer_state: { is_favorited, collection_entry }
        }
      });
    }

    const db = getDb();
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
        ...summary,
        full_description: game.full_description,
        official_website_url: game.official_website_url,
        trailer_url: game.trailer_url,
        categories,
        screenshots: game.screenshots || [],
        system_requirements: game.system_requirements || {},
        releases: approvedReleases,
        reviews,
        related_games: related,
        viewer_state: {
          is_favorited: req.user ? db.favorites.some((f) => f.user_id === req.user.id && f.game_id === game.id) : false,
          collection_entry: req.user ? db.collections.find((c) => c.user_id === req.user.id && c.game_id === game.id) || null : null
        }
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function listCategories(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const [catsRes, linksRes] = await Promise.all([
        client.from("categories").select("*").eq("is_active", true).order("sort_order", { ascending: true }).order("name", { ascending: true }),
        client.from("game_categories").select("category_id, games!inner(status)").eq("games.status", "published")
      ]);
      if (catsRes.error) return next(new AppError(500, "DB_ERROR", catsRes.error.message));

      const counts = new Map();
      for (const row of linksRes.data || []) {
        counts.set(row.category_id, (counts.get(row.category_id) || 0) + 1);
      }
      return res.json({ data: (catsRes.data || []).map((c) => ({ ...c, game_count: counts.get(c.id) || 0 })) });
    }

    const db = getDb();
    const published = db.games.filter((g) => g.status === "published");
    const categories = db.categories
      .filter((c) => c.is_active)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((c) => ({ ...c, game_count: published.filter((g) => g.category_slugs.includes(c.slug)).length }));
    res.json({ data: categories });
  } catch (err) {
    next(err);
  }
}

export async function getCategoryBySlug(req, res, next) {
  try {
    const slug = String(req.params.slug || "").toLowerCase();

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: category, error } = await client
        .from("categories")
        .select("*")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      if (!category) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));

      const { data: links } = await client
        .from("game_categories")
        .select("games!inner(*)")
        .eq("category_id", category.id)
        .eq("games.status", "published");
      const rawGames = (links || []).map((l) => l.games).filter(Boolean);
      const games = await hydrateGamesFromSupabase(client, rawGames);
      return res.json({ data: { ...category, game_count: games.length, games } });
    }

    const db = getDb();
    const category = db.categories.find((c) => c.slug === slug && c.is_active);
    if (!category) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
    const games = db.games.filter((g) => g.status === "published" && g.category_slugs.includes(slug)).map(hydrateGameSummary);
    res.json({ data: { ...category, game_count: games.length, games } });
  } catch (err) {
    next(err);
  }
}

export async function listApprovedReleases(req, res, next) {
  try {
    const gameId = req.query.game_id ? String(req.query.game_id) : null;

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      let q = client
        .from("torrent_listings")
        .select("id, game_id, display_name, distribution_type, version, platform, language, file_size_bytes, release_date, magnet_uri, external_distribution_url, torrent_file_url, source_page_url, rights_notes, additional_notes, reviewed_at, games!inner(status)")
        .eq("status", "approved")
        .eq("games.status", "published");
      if (gameId) q = q.eq("game_id", gameId);
      const { data, error } = await q.order("reviewed_at", { ascending: false });
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      const clean = (data || []).map(({ games: _g, ...rest }) => rest);
      return res.json({ data: clean });
    }

    const db = getDb();
    const publishedGameIds = new Set(db.games.filter((g) => g.status === "published").map((g) => g.id));
    let releases = db.releases.filter((r) => r.status === "approved" && publishedGameIds.has(r.game_id));
    if (gameId) releases = releases.filter((r) => r.game_id === gameId);
    res.json({
      data: releases.map(({ id, game_id, display_name, distribution_type, version, platform, language, file_size_bytes, release_date, magnet_uri, external_distribution_url, torrent_file_url, source_page_url, rights_notes, additional_notes, reviewed_at }) => ({
        id, game_id, display_name, distribution_type: distribution_type || "magnet", version, platform, language, file_size_bytes, release_date, magnet_uri: magnet_uri || null, external_distribution_url: external_distribution_url || null, torrent_file_url, source_page_url, rights_notes, additional_notes: additional_notes || "", reviewed_at
      }))
    });
  } catch (err) {
    next(err);
  }
}

export async function getApprovedReleaseById(req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: r, error } = await client
        .from("torrent_listings")
        .select("id, game_id, display_name, distribution_type, version, platform, language, file_size_bytes, release_date, magnet_uri, external_distribution_url, torrent_file_url, source_page_url, rights_notes, additional_notes, reviewed_at, games!inner(title, slug, status)")
        .eq("id", req.params.id)
        .eq("status", "approved")
        .eq("games.status", "published")
        .maybeSingle();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      if (!r) return next(new AppError(404, "RELEASE_NOT_FOUND", "Approved release not found."));
      const { games, ...rest } = r;
      return res.json({ data: { ...rest, game_title: games?.title || "", game_slug: games?.slug || "" } });
    }

    const db = getDb();
    const r = db.releases.find((x) => x.id === req.params.id && x.status === "approved");
    if (!r) return next(new AppError(404, "RELEASE_NOT_FOUND", "Approved release not found."));
    const game = db.games.find((g) => g.id === r.game_id && g.status === "published");
    if (!game) return next(new AppError(404, "RELEASE_NOT_FOUND", "Associated game is not publicly available."));
    res.json({
      data: {
        id: r.id, game_id: r.game_id, game_title: game.title, game_slug: game.slug, display_name: r.display_name,
        distribution_type: r.distribution_type || "magnet", version: r.version, platform: r.platform, language: r.language,
        file_size_bytes: r.file_size_bytes, release_date: r.release_date, magnet_uri: r.magnet_uri || null,
        external_distribution_url: r.external_distribution_url || null, torrent_file_url: r.torrent_file_url,
        source_page_url: r.source_page_url, rights_notes: r.rights_notes, additional_notes: r.additional_notes || "", reviewed_at: r.reviewed_at
      }
    });
  } catch (err) {
    next(err);
  }
}

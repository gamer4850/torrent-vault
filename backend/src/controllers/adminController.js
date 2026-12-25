import crypto from "node:crypto";
import { getDb, saveDb, logAudit, hydrateGameSummary } from "../services/localStore.js";
import { getSupabaseAdmin } from "../middleware/auth.js";
import {
  isSupabaseMode,
  uploadArtwork,
  deleteArtworkByUrls,
  logSupabaseAudit,
  hydrateGamesFromSupabase,
  syncGameCategories,
  syncGameScreenshots,
  syncSystemRequirements,
  loadGameExtras
} from "../services/supabaseStore.js";
import { AppError, slugify, sanitizeUser } from "../utils/security.js";

export async function adminUploadArtwork(req, res, next) {
  try {
    const { dataBase64, mimeType, fileName, folder } = req.body || {};
    const client = isSupabaseMode() ? getSupabaseAdmin() : null;
    const uploaded = await uploadArtwork({ client, dataBase64, mimeType, fileName, folder });

    if (isSupabaseMode()) {
      await logSupabaseAudit(client, req.user, "media.upload", "storage", uploaded.path, `Uploaded artwork ${uploaded.path} (${uploaded.sizeBytes} bytes).`);
    } else {
      logAudit(req.user, "media.upload", "storage", uploaded.path, `Uploaded artwork ${uploaded.path} (${uploaded.sizeBytes} bytes).`);
    }
    res.status(201).json({ data: uploaded });
  } catch (err) {
    next(err);
  }
}

export async function getDashboard(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const [
        pubGames,
        draftGames,
        categories,
        pubReleases,
        pendingReleases,
        users,
        openReports,
        logsRes
      ] = await Promise.all([
        client.from("games").select("*", { count: "exact", head: true }).eq("status", "published"),
        client.from("games").select("*", { count: "exact", head: true }).eq("status", "draft"),
        client.from("categories").select("*", { count: "exact", head: true }),
        client.from("torrent_listings").select("*", { count: "exact", head: true }).eq("status", "approved"),
        client.from("torrent_listings").select("*", { count: "exact", head: true }).in("status", ["pending_review", "draft"]),
        client.from("profiles").select("*", { count: "exact", head: true }),
        client.from("reports").select("*", { count: "exact", head: true }).in("status", ["open", "in_review"]),
        client.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(12)
      ]);

      return res.json({
        counts: {
          publishedGames: pubGames.count || 0,
          draftGames: draftGames.count || 0,
          categories: categories.count || 0,
          publishedReleases: pubReleases.count || 0,
          pendingReleases: pendingReleases.count || 0,
          registeredUsers: users.count || 0,
          openReports: openReports.count || 0
        },
        recentActivity: logsRes.data || []
      });
    }

    const db = getDb();
    res.json({
      counts: {
        publishedGames: db.games.filter((g) => g.status === "published").length,
        draftGames: db.games.filter((g) => g.status === "draft").length,
        categories: db.categories.length,
        publishedReleases: db.releases.filter((r) => r.status === "approved").length,
        pendingReleases: db.releases.filter((r) => r.status === "pending_review" || r.status === "draft").length,
        registeredUsers: db.users.length,
        openReports: db.reports.filter((r) => r.status === "open" || r.status === "in_review").length
      },
      recentActivity: db.audit_logs.slice(0, 12)
    });
  } catch (err) {
    next(err);
  }
}

export async function adminListGames(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: rows, error } = await client.from("games").select("*").order("updated_at", { ascending: false });
      if (error) return next(new AppError(500, "DB_ERROR", error.message));

      const hydrated = await hydrateGamesFromSupabase(client, rows || []);
      const enriched = await Promise.all(
        hydrated.map(async (g) => {
          const extras = await loadGameExtras(client, g.id);
          return { ...g, ...extras };
        })
      );
      return res.json({ data: enriched });
    }

    const db = getDb();
    res.json({
      data: db.games
        .slice()
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map((g) => ({ ...g, ...hydrateGameSummary(g) }))
    });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateGame(req, res, next) {
  try {
    const input = req.validatedBody;
    const slug = slugify(input.slug || input.title);
    if (!slug) return next(new AppError(400, "INVALID_SLUG", "Could not generate a valid slug."));

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing } = await client.from("games").select("id").eq("slug", slug).maybeSingle();
      if (existing) return next(new AppError(409, "SLUG_EXISTS", `A game with slug "${slug}" already exists.`));

      const { data: created, error } = await client
        .from("games")
        .insert({
          title: input.title,
          slug,
          short_description: input.short_description,
          full_description: input.full_description,
          cover_image_url: input.cover_image_url || "/assets/images/aether-drift-cover.svg",
          hero_image_url: input.hero_image_url || "/assets/images/aether-drift-hero.svg",
          developer: input.developer,
          publisher: input.publisher,
          release_date: input.release_date || null,
          platforms: input.platforms,
          tags: input.tags || [],
          official_website_url: input.official_website_url || null,
          trailer_url: input.trailer_url || null,
          status: input.status || "draft",
          is_featured: Boolean(input.is_featured),
          created_by: req.user.id
        })
        .select("*")
        .single();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));

      await Promise.all([
        syncGameCategories(client, created.id, input.category_slugs || []),
        syncGameScreenshots(client, created.id, input.screenshots || []),
        syncSystemRequirements(client, created.id, input.system_requirements)
      ]);

      await logSupabaseAudit(client, req.user, "game.create", "game", created.id, `Created game "${created.title}" (${created.status}).`);
      const [hydrated] = await hydrateGamesFromSupabase(client, [created]);
      const extras = await loadGameExtras(client, created.id);
      return res.status(201).json({ data: { ...hydrated, ...extras } });
    }

    const db = getDb();
    if (db.games.some((g) => g.slug === slug)) return next(new AppError(409, "SLUG_EXISTS", `A game with slug "${slug}" already exists.`));
    const now = new Date().toISOString();
    const game = {
      id: crypto.randomUUID(),
      title: input.title,
      slug,
      short_description: input.short_description,
      full_description: input.full_description,
      cover_image_url: input.cover_image_url || "/assets/images/aether-drift-cover.svg",
      hero_image_url: input.hero_image_url || "/assets/images/aether-drift-hero.svg",
      developer: input.developer,
      publisher: input.publisher,
      release_date: input.release_date || null,
      platforms: input.platforms,
      tags: input.tags || [],
      category_slugs: input.category_slugs || [],
      official_website_url: input.official_website_url || null,
      trailer_url: input.trailer_url || null,
      status: input.status || "draft",
      is_featured: Boolean(input.is_featured),
      screenshots: (input.screenshots || []).map((s) => ({ id: crypto.randomUUID(), ...s })),
      system_requirements: input.system_requirements || {},
      created_by: req.user.id,
      created_at: now,
      updated_at: now
    };
    db.games.unshift(game);
    saveDb();
    logAudit(req.user, "game.create", "game", game.id, `Created game "${game.title}" (${game.status}).`);
    res.status(201).json({ data: game });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateGame(req, res, next) {
  try {
    const input = req.validatedBody;

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing, error: fetchErr } = await client.from("games").select("*").eq("id", req.params.id).maybeSingle();
      if (fetchErr) return next(new AppError(500, "DB_ERROR", fetchErr.message));
      if (!existing) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));

      let newSlug = existing.slug;
      if (input.slug) {
        newSlug = slugify(input.slug);
        const { data: conflict } = await client.from("games").select("id").eq("slug", newSlug).neq("id", existing.id).maybeSingle();
        if (conflict) return next(new AppError(409, "SLUG_EXISTS", `Slug "${newSlug}" is already in use.`));
      }

      const obsoleteUrls = [];
      const nextCover = input.cover_image_url ?? existing.cover_image_url;
      const nextHero = input.hero_image_url ?? existing.hero_image_url;
      if (existing.cover_image_url && existing.cover_image_url !== nextCover) obsoleteUrls.push(existing.cover_image_url);
      if (existing.hero_image_url && existing.hero_image_url !== nextHero) obsoleteUrls.push(existing.hero_image_url);

      const { data: updated, error: updErr } = await client
        .from("games")
        .update({
          title: input.title,
          slug: newSlug,
          short_description: input.short_description,
          full_description: input.full_description,
          cover_image_url: nextCover,
          hero_image_url: nextHero,
          developer: input.developer,
          publisher: input.publisher,
          release_date: input.release_date ?? existing.release_date,
          platforms: input.platforms,
          tags: input.tags || [],
          official_website_url: input.official_website_url ?? null,
          trailer_url: input.trailer_url ?? null,
          status: input.status,
          is_featured: Boolean(input.is_featured)
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (updErr) return next(new AppError(500, "DB_ERROR", updErr.message));

      if (input.category_slugs !== undefined) {
        await syncGameCategories(client, existing.id, input.category_slugs);
      }
      if (input.screenshots !== undefined) {
        const removedShots = await syncGameScreenshots(client, existing.id, input.screenshots);
        obsoleteUrls.push(...removedShots);
      }
      if (input.system_requirements !== undefined) {
        await syncSystemRequirements(client, existing.id, input.system_requirements);
      }
      if (obsoleteUrls.length) await deleteArtworkByUrls(client, obsoleteUrls);

      await logSupabaseAudit(client, req.user, "game.update", "game", updated.id, `Updated game "${updated.title}" (${updated.status}).`);
      const [hydrated] = await hydrateGamesFromSupabase(client, [updated]);
      const extras = await loadGameExtras(client, updated.id);
      return res.json({ data: { ...hydrated, ...extras } });
    }

    const db = getDb();
    const game = db.games.find((g) => g.id === req.params.id);
    if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
    if (input.slug) {
      const newSlug = slugify(input.slug);
      if (db.games.some((g) => g.id !== game.id && g.slug === newSlug)) return next(new AppError(409, "SLUG_EXISTS", `Slug "${newSlug}" is already in use.`));
      game.slug = newSlug;
    }

    const obsoleteUrls = [];
    const nextCover = input.cover_image_url ?? game.cover_image_url;
    const nextHero = input.hero_image_url ?? game.hero_image_url;
    if (game.cover_image_url && game.cover_image_url !== nextCover) obsoleteUrls.push(game.cover_image_url);
    if (game.hero_image_url && game.hero_image_url !== nextHero) obsoleteUrls.push(game.hero_image_url);

    Object.assign(game, {
      title: input.title,
      short_description: input.short_description,
      full_description: input.full_description,
      cover_image_url: nextCover,
      hero_image_url: nextHero,
      developer: input.developer,
      publisher: input.publisher,
      release_date: input.release_date ?? game.release_date,
      platforms: input.platforms,
      tags: input.tags || [],
      category_slugs: input.category_slugs || [],
      official_website_url: input.official_website_url ?? null,
      trailer_url: input.trailer_url ?? null,
      status: input.status,
      is_featured: Boolean(input.is_featured),
      updated_at: new Date().toISOString()
    });
    if (input.screenshots) {
      const newShotUrls = new Set(input.screenshots.map((s) => s.image_url));
      for (const s of game.screenshots || []) {
        if (!newShotUrls.has(s.image_url)) obsoleteUrls.push(s.image_url);
      }
      game.screenshots = input.screenshots.map((s) => ({ id: crypto.randomUUID(), ...s }));
    }
    if (input.system_requirements) game.system_requirements = input.system_requirements;
    if (obsoleteUrls.length) await deleteArtworkByUrls(null, obsoleteUrls);
    saveDb();
    logAudit(req.user, "game.update", "game", game.id, `Updated game "${game.title}" (${game.status}).`);
    res.json({ data: game });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteGame(req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing, error: fetchErr } = await client.from("games").select("*").eq("id", req.params.id).maybeSingle();
      if (fetchErr) return next(new AppError(500, "DB_ERROR", fetchErr.message));
      if (!existing) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));

      const { data: shots } = await client.from("game_screenshots").select("image_url").eq("game_id", existing.id);
      const urlsToDelete = [
        existing.cover_image_url,
        existing.hero_image_url,
        ...(shots || []).map((s) => s.image_url)
      ].filter(Boolean);

      const { error: delErr } = await client.from("games").delete().eq("id", existing.id);
      if (delErr) return next(new AppError(500, "DB_ERROR", delErr.message));

      if (urlsToDelete.length) await deleteArtworkByUrls(client, urlsToDelete);
      await logSupabaseAudit(client, req.user, "game.delete", "game", existing.id, `Deleted game "${existing.title}" and cleaned linked artwork.`);
      return res.json({ ok: true });
    }

    const db = getDb();
    const idx = db.games.findIndex((g) => g.id === req.params.id);
    if (idx === -1) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
    const [removed] = db.games.splice(idx, 1);
    const urlsToDelete = [
      removed.cover_image_url,
      removed.hero_image_url,
      ...(removed.screenshots || []).map((s) => s.image_url)
    ].filter(Boolean);
    db.releases = db.releases.filter((r) => r.game_id !== removed.id);
    db.favorites = db.favorites.filter((f) => f.game_id !== removed.id);
    db.collections = db.collections.filter((c) => c.game_id !== removed.id);
    db.reviews = db.reviews.filter((r) => r.game_id !== removed.id);
    if (urlsToDelete.length) await deleteArtworkByUrls(null, urlsToDelete);
    saveDb();
    logAudit(req.user, "game.delete", "game", removed.id, `Deleted game "${removed.title}".`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminListCategories(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const [catsRes, linksRes] = await Promise.all([
        client.from("categories").select("*").order("sort_order", { ascending: true }).order("name", { ascending: true }),
        client.from("game_categories").select("category_id")
      ]);
      if (catsRes.error) return next(new AppError(500, "DB_ERROR", catsRes.error.message));
      const counts = new Map();
      for (const l of linksRes.data || []) counts.set(l.category_id, (counts.get(l.category_id) || 0) + 1);
      return res.json({ data: (catsRes.data || []).map((c) => ({ ...c, game_count: counts.get(c.id) || 0 })) });
    }

    const db = getDb();
    res.json({
      data: db.categories
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((c) => ({ ...c, game_count: db.games.filter((g) => g.category_slugs.includes(c.slug)).length }))
    });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateCategory(req, res, next) {
  try {
    const input = req.validatedBody;
    const slug = slugify(input.slug || input.name);

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: conflict } = await client.from("categories").select("id").eq("slug", slug).maybeSingle();
      if (conflict) return next(new AppError(409, "SLUG_EXISTS", `Category slug "${slug}" already exists.`));
      const { data: created, error } = await client
        .from("categories")
        .insert({
          name: input.name,
          slug,
          description: input.description || "",
          artwork_url: input.artwork_url || null,
          is_active: input.is_active !== false,
          sort_order: input.sort_order ?? 0
        })
        .select("*")
        .single();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      await logSupabaseAudit(client, req.user, "category.create", "category", created.id, `Created category "${created.name}".`);
      return res.status(201).json({ data: { ...created, game_count: 0 } });
    }

    const db = getDb();
    if (db.categories.some((c) => c.slug === slug)) return next(new AppError(409, "SLUG_EXISTS", `Category slug "${slug}" already exists.`));
    const now = new Date().toISOString();
    const cat = { id: crypto.randomUUID(), name: input.name, slug, description: input.description || "", artwork_url: input.artwork_url || null, is_active: input.is_active !== false, sort_order: input.sort_order ?? db.categories.length + 1, created_at: now, updated_at: now };
    db.categories.push(cat);
    saveDb();
    logAudit(req.user, "category.create", "category", cat.id, `Created category "${cat.name}".`);
    res.status(201).json({ data: { ...cat, game_count: 0 } });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateCategory(req, res, next) {
  try {
    const input = req.validatedBody;
    const newSlug = slugify(input.slug || input.name);

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing } = await client.from("categories").select("*").eq("id", req.params.id).maybeSingle();
      if (!existing) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
      const { data: conflict } = await client.from("categories").select("id").eq("slug", newSlug).neq("id", existing.id).maybeSingle();
      if (conflict) return next(new AppError(409, "SLUG_EXISTS", `Category slug "${newSlug}" already exists.`));

      const nextArtwork = input.artwork_url ?? existing.artwork_url;
      const { data: updated, error } = await client
        .from("categories")
        .update({
          name: input.name,
          slug: newSlug,
          description: input.description || "",
          artwork_url: nextArtwork,
          is_active: Boolean(input.is_active),
          sort_order: input.sort_order ?? existing.sort_order
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      if (existing.artwork_url && existing.artwork_url !== nextArtwork) {
        await deleteArtworkByUrls(client, [existing.artwork_url]);
      }
      await logSupabaseAudit(client, req.user, "category.update", "category", updated.id, `Updated category "${updated.name}".`);
      return res.json({ data: updated });
    }

    const db = getDb();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
    if (db.categories.some((c) => c.id !== cat.id && c.slug === newSlug)) return next(new AppError(409, "SLUG_EXISTS", `Category slug "${newSlug}" already exists.`));
    const oldSlug = cat.slug;
    Object.assign(cat, { name: input.name, slug: newSlug, description: input.description || "", artwork_url: input.artwork_url ?? cat.artwork_url, is_active: Boolean(input.is_active), sort_order: input.sort_order ?? cat.sort_order, updated_at: new Date().toISOString() });
    if (oldSlug !== newSlug) {
      for (const g of db.games) {
        if (g.category_slugs.includes(oldSlug)) {
          g.category_slugs = g.category_slugs.map((s) => (s === oldSlug ? newSlug : s));
        }
      }
    }
    saveDb();
    logAudit(req.user, "category.update", "category", cat.id, `Updated category "${cat.name}".`);
    res.json({ data: cat });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteCategory(req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing } = await client.from("categories").select("*").eq("id", req.params.id).maybeSingle();
      if (!existing) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
      const { error } = await client.from("categories").delete().eq("id", existing.id);
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      if (existing.artwork_url) await deleteArtworkByUrls(client, [existing.artwork_url]);
      await logSupabaseAudit(client, req.user, "category.delete", "category", existing.id, `Deleted category "${existing.name}".`);
      return res.json({ ok: true });
    }

    const db = getDb();
    const idx = db.categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
    const [removed] = db.categories.splice(idx, 1);
    for (const g of db.games) {
      g.category_slugs = g.category_slugs.filter((s) => s !== removed.slug);
    }
    if (removed.artwork_url) await deleteArtworkByUrls(null, [removed.artwork_url]);
    saveDb();
    logAudit(req.user, "category.delete", "category", removed.id, `Deleted category "${removed.name}".`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminListReleases(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data, error } = await client
        .from("torrent_listings")
        .select("*, games(title)")
        .order("updated_at", { ascending: false });
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      const formatted = (data || []).map(({ games, ...rest }) => ({
        ...rest,
        game_title: games?.title || "Unknown Game"
      }));
      return res.json({ data: formatted });
    }

    const db = getDb();
    res.json({
      data: db.releases
        .slice()
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map((r) => ({ ...r, game_title: db.games.find((g) => g.id === r.game_id)?.title || "Unknown Game" }))
    });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateRelease(req, res, next) {
  try {
    const input = req.validatedBody;
    const initialStatus = input.status === "pending_review" ? "pending_review" : "draft";

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: game } = await client.from("games").select("id, title").eq("id", input.game_id).maybeSingle();
      if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Referenced game not found."));
      const { data: created, error } = await client
        .from("torrent_listings")
        .insert({
          game_id: input.game_id,
          display_name: input.display_name,
          distribution_type: input.distribution_type || "magnet",
          version: input.version,
          platform: input.platform,
          language: input.language,
          file_size_bytes: input.file_size_bytes,
          release_date: input.release_date || null,
          magnet_uri: input.magnet_uri || null,
          external_distribution_url: input.external_distribution_url || null,
          torrent_file_url: input.torrent_file_url || null,
          source_page_url: input.source_page_url,
          rights_notes: input.rights_notes,
          additional_notes: input.additional_notes || "",
          evidence_notes: input.evidence_notes || "",
          status: initialStatus,
          submitted_by: req.user.id
        })
        .select("*")
        .single();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      await logSupabaseAudit(client, req.user, "release.create", "release", created.id, `Created ${initialStatus} release "${created.display_name}".`);
      return res.status(201).json({ data: created });
    }

    const db = getDb();
    const game = db.games.find((g) => g.id === input.game_id);
    if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Referenced game not found."));
    const now = new Date().toISOString();
    const release = {
      id: crypto.randomUUID(),
      game_id: input.game_id,
      display_name: input.display_name,
      distribution_type: input.distribution_type || "magnet",
      version: input.version,
      platform: input.platform,
      language: input.language,
      file_size_bytes: input.file_size_bytes,
      release_date: input.release_date || null,
      magnet_uri: input.magnet_uri || null,
      external_distribution_url: input.external_distribution_url || null,
      torrent_file_url: input.torrent_file_url || null,
      source_page_url: input.source_page_url,
      rights_notes: input.rights_notes,
      additional_notes: input.additional_notes || "",
      evidence_notes: input.evidence_notes || "",
      status: initialStatus,
      submitted_by: req.user.id,
      reviewed_by: null,
      reviewed_at: null,
      rejection_reason: "",
      created_at: now,
      updated_at: now
    };
    db.releases.unshift(release);
    saveDb();
    logAudit(req.user, "release.create", "release", release.id, `Created ${initialStatus} release "${release.display_name}".`);
    res.status(201).json({ data: release });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateRelease(req, res, next) {
  try {
    const input = req.validatedBody;

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing } = await client.from("torrent_listings").select("*").eq("id", req.params.id).maybeSingle();
      if (!existing) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
      const { data: updated, error } = await client
        .from("torrent_listings")
        .update({
          game_id: input.game_id,
          display_name: input.display_name,
          distribution_type: input.distribution_type || "magnet",
          version: input.version,
          platform: input.platform,
          language: input.language,
          file_size_bytes: input.file_size_bytes,
          release_date: input.release_date ?? existing.release_date,
          magnet_uri: input.magnet_uri || null,
          external_distribution_url: input.external_distribution_url || null,
          torrent_file_url: input.torrent_file_url ?? null,
          source_page_url: input.source_page_url,
          rights_notes: input.rights_notes,
          additional_notes: input.additional_notes || "",
          evidence_notes: input.evidence_notes || ""
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      await logSupabaseAudit(client, req.user, "release.update", "release", updated.id, `Updated release "${updated.display_name}".`);
      return res.json({ data: updated });
    }

    const db = getDb();
    const release = db.releases.find((r) => r.id === req.params.id);
    if (!release) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
    Object.assign(release, {
      game_id: input.game_id, display_name: input.display_name, distribution_type: input.distribution_type || "magnet",
      version: input.version, platform: input.platform, language: input.language, file_size_bytes: input.file_size_bytes,
      release_date: input.release_date ?? release.release_date, magnet_uri: input.magnet_uri || null,
      external_distribution_url: input.external_distribution_url || null, torrent_file_url: input.torrent_file_url ?? null,
      source_page_url: input.source_page_url, rights_notes: input.rights_notes, additional_notes: input.additional_notes || "",
      evidence_notes: input.evidence_notes || "", updated_at: new Date().toISOString()
    });
    saveDb();
    logAudit(req.user, "release.update", "release", release.id, `Updated release "${release.display_name}".`);
    res.json({ data: release });
  } catch (err) {
    next(err);
  }
}

export async function adminReviewRelease(req, res, next) {
  try {
    const { decision, rejection_reason } = req.validatedBody;
    const now = new Date().toISOString();

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: release } = await client.from("torrent_listings").select("*").eq("id", req.params.id).maybeSingle();
      if (!release) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));

      const patch = {};
      if (decision === "approve") {
        if (!release.source_page_url || !release.rights_notes || release.rights_notes.length < 10) {
          return next(new AppError(400, "MISSING_RIGHTS_INFO", "Source URL and authorization notes are required before approval."));
        }
        patch.status = "approved"; patch.reviewed_by = req.user.id; patch.reviewed_at = now; patch.rejection_reason = "";
      } else if (decision === "reject") {
        patch.status = "rejected"; patch.reviewed_by = req.user.id; patch.reviewed_at = now; patch.rejection_reason = rejection_reason || "Insufficient authorization documentation.";
      } else if (decision === "unpublish") {
        patch.status = "unpublished"; patch.reviewed_by = req.user.id; patch.reviewed_at = now;
      } else {
        patch.status = "pending_review";
      }

      const { data: updated, error } = await client.from("torrent_listings").update(patch).eq("id", release.id).select("*").single();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      await logSupabaseAudit(client, req.user, `release.${decision}`, "release", updated.id, `Release "${updated.display_name}" moved to ${updated.status}.`);
      return res.json({ data: updated });
    }

    const db = getDb();
    const release = db.releases.find((r) => r.id === req.params.id);
    if (!release) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
    if (decision === "approve") {
      if (!release.source_page_url || !release.rights_notes || release.rights_notes.length < 10) return next(new AppError(400, "MISSING_RIGHTS_INFO", "Source URL and authorization notes are required before approval."));
      release.status = "approved"; release.reviewed_by = req.user.id; release.reviewed_at = now; release.rejection_reason = "";
    } else if (decision === "reject") {
      release.status = "rejected"; release.reviewed_by = req.user.id; release.reviewed_at = now; release.rejection_reason = rejection_reason || "Insufficient authorization documentation.";
    } else if (decision === "unpublish") {
      release.status = "unpublished"; release.reviewed_by = req.user.id; release.reviewed_at = now;
    } else { release.status = "pending_review"; }
    release.updated_at = now;
    saveDb();
    logAudit(req.user, `release.${decision}`, "release", release.id, `Release "${release.display_name}" moved to ${release.status}.`);
    res.json({ data: release });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteRelease(req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data: existing } = await client.from("torrent_listings").select("id, display_name").eq("id", req.params.id).maybeSingle();
      if (!existing) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
      const { error } = await client.from("torrent_listings").delete().eq("id", existing.id);
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      await logSupabaseAudit(client, req.user, "release.delete", "release", existing.id, `Deleted release "${existing.display_name}".`);
      return res.json({ ok: true });
    }

    const db = getDb();
    const idx = db.releases.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
    const [removed] = db.releases.splice(idx, 1);
    saveDb();
    logAudit(req.user, "release.delete", "release", removed.id, `Deleted release "${removed.display_name}".`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function adminListUsers(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const [profilesRes, rolesRes, authListRes] = await Promise.all([
        client.from("profiles").select("*").order("created_at", { ascending: false }),
        client.from("admin_roles").select("user_id, role"),
        client.auth.admin.listUsers({ perPage: 200 })
      ]);
      if (profilesRes.error) return next(new AppError(500, "DB_ERROR", profilesRes.error.message));
      const roleMap = new Map((rolesRes.data || []).map((r) => [r.user_id, r.role]));
      const emailMap = new Map((authListRes.data?.users || []).map((u) => [u.id, u.email]));
      return res.json({
        data: (profilesRes.data || []).map((p) => ({
          id: p.id,
          email: emailMap.get(p.id) || "",
          displayName: p.display_name,
          username: p.username || "",
          role: roleMap.get(p.id) || "user",
          accountStatus: p.account_status || "active",
          createdAt: p.created_at
        }))
      });
    }

    res.json({ data: getDb().users.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateUser(req, res, next) {
  try {
    const { role, account_status } = req.validatedBody;
    if (req.params.id === req.user.id && role && role !== "admin") {
      return next(new AppError(400, "CANNOT_DEMOTE_SELF", "Cannot remove your own admin role."));
    }

    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      if (role) {
        const { error } = await client.from("admin_roles").upsert({ user_id: req.params.id, role, assigned_by: req.user.id }, { onConflict: "user_id" });
        if (error) return next(new AppError(500, "DB_ERROR", error.message));
      }
      if (account_status) {
        const { error } = await client.from("profiles").update({ account_status }).eq("id", req.params.id);
        if (error) return next(new AppError(500, "DB_ERROR", error.message));
      }
      await logSupabaseAudit(client, req.user, "user.update", "user", req.params.id, `Updated user ${req.params.id}.`);
      return res.json({ data: { id: req.params.id, role, accountStatus: account_status } });
    }

    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) return next(new AppError(404, "USER_NOT_FOUND", "User not found."));
    if (role) target.role = role;
    if (account_status) target.account_status = account_status;
    target.updated_at = new Date().toISOString();
    saveDb();
    logAudit(req.user, "user.update", "user", target.id, `Updated user ${target.email}.`);
    res.json({ data: sanitizeUser(target) });
  } catch (err) {
    next(err);
  }
}

export async function adminListReports(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data, error } = await client.from("reports").select("*").order("created_at", { ascending: false });
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      return res.json({ data: data || [] });
    }
    res.json({ data: getDb().reports });
  } catch (err) {
    next(err);
  }
}

export async function adminResolveReport(req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const patch = {
        status: req.validatedBody.status,
        admin_notes: req.validatedBody.admin_notes || ""
      };
      if (patch.status === "resolved" || patch.status === "dismissed") {
        patch.resolved_by = req.user.id;
        patch.resolved_at = new Date().toISOString();
      }
      const { data, error } = await client.from("reports").update(patch).eq("id", req.params.id).select("*").maybeSingle();
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      if (!data) return next(new AppError(404, "REPORT_NOT_FOUND", "Report not found."));
      await logSupabaseAudit(client, req.user, `report.${data.status}`, "report", data.id, `Report on ${data.entity_type} marked ${data.status}.`);
      return res.json({ data });
    }

    const db = getDb();
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) return next(new AppError(404, "REPORT_NOT_FOUND", "Report not found."));
    report.status = req.validatedBody.status;
    report.admin_notes = req.validatedBody.admin_notes || "";
    if (report.status === "resolved" || report.status === "dismissed") {
      report.resolved_by = req.user.id;
      report.resolved_at = new Date().toISOString();
    }
    report.updated_at = new Date().toISOString();
    saveDb();
    logAudit(req.user, `report.${report.status}`, "report", report.id, `Report on ${report.entity_type} marked ${report.status}.`);
    res.json({ data: report });
  } catch (err) {
    next(err);
  }
}

export async function adminListAuditLogs(_req, res, next) {
  try {
    if (isSupabaseMode()) {
      const client = getSupabaseAdmin();
      const { data, error } = await client.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(150);
      if (error) return next(new AppError(500, "DB_ERROR", error.message));
      return res.json({ data: data || [] });
    }
    res.json({ data: getDb().audit_logs.slice(0, 150) });
  } catch (err) {
    next(err);
  }
}

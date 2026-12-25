import crypto from "node:crypto";
import { getDb, saveDb, logAudit, hydrateGameSummary } from "../services/localStore.js";
import { AppError, slugify, sanitizeUser } from "../utils/security.js";

export function getDashboard(_req, res) {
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
}

export function adminListGames(_req, res) {
  const db = getDb();
  res.json({ data: db.games.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map((g) => ({ ...g, ...hydrateGameSummary(g) })) });
}

export function adminCreateGame(req, res, next) {
  const db = getDb();
  const input = req.validatedBody;
  const slug = slugify(input.slug || input.title);
  if (!slug) return next(new AppError(400, "INVALID_SLUG", "Could not generate a valid slug."));
  if (db.games.some((g) => g.slug === slug)) return next(new AppError(409, "SLUG_EXISTS", `A game with slug "${slug}" already exists.`));
  const now = new Date().toISOString();
  const game = {
    id: crypto.randomUUID(), title: input.title, slug, short_description: input.short_description, full_description: input.full_description,
    cover_image_url: input.cover_image_url || "/assets/images/aether-drift-cover.svg",
    hero_image_url: input.hero_image_url || "/assets/images/aether-drift-hero.svg",
    developer: input.developer, publisher: input.publisher, release_date: input.release_date || null,
    platforms: input.platforms, tags: input.tags || [], category_slugs: input.category_slugs || [],
    official_website_url: input.official_website_url || null, trailer_url: input.trailer_url || null,
    status: input.status || "draft", is_featured: Boolean(input.is_featured),
    screenshots: (input.screenshots || []).map((s) => ({ id: crypto.randomUUID(), ...s })),
    system_requirements: input.system_requirements || {}, created_by: req.user.id, created_at: now, updated_at: now
  };
  db.games.unshift(game);
  saveDb();
  logAudit(req.user, "game.create", "game", game.id, `Created game "${game.title}" (${game.status}).`);
  res.status(201).json({ data: game });
}

export function adminUpdateGame(req, res, next) {
  const db = getDb();
  const game = db.games.find((g) => g.id === req.params.id);
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
  const input = req.validatedBody;
  if (input.slug) {
    const newSlug = slugify(input.slug);
    if (db.games.some((g) => g.id !== game.id && g.slug === newSlug)) return next(new AppError(409, "SLUG_EXISTS", `Slug "${newSlug}" is already in use.`));
    game.slug = newSlug;
  }
  Object.assign(game, {
    title: input.title, short_description: input.short_description, full_description: input.full_description,
    cover_image_url: input.cover_image_url ?? game.cover_image_url, hero_image_url: input.hero_image_url ?? game.hero_image_url,
    developer: input.developer, publisher: input.publisher, release_date: input.release_date ?? game.release_date,
    platforms: input.platforms, tags: input.tags || [], category_slugs: input.category_slugs || [],
    official_website_url: input.official_website_url ?? null, trailer_url: input.trailer_url ?? null,
    status: input.status, is_featured: Boolean(input.is_featured), updated_at: new Date().toISOString()
  });
  if (input.screenshots) game.screenshots = input.screenshots.map((s) => ({ id: crypto.randomUUID(), ...s }));
  if (input.system_requirements) game.system_requirements = input.system_requirements;
  saveDb();
  logAudit(req.user, "game.update", "game", game.id, `Updated game "${game.title}" (${game.status}).`);
  res.json({ data: game });
}

export function adminDeleteGame(req, res, next) {
  const db = getDb();
  const idx = db.games.findIndex((g) => g.id === req.params.id);
  if (idx === -1) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
  const [removed] = db.games.splice(idx, 1);
  db.releases = db.releases.filter((r) => r.game_id !== removed.id);
  db.favorites = db.favorites.filter((f) => f.game_id !== removed.id);
  db.collections = db.collections.filter((c) => c.game_id !== removed.id);
  db.reviews = db.reviews.filter((r) => r.game_id !== removed.id);
  saveDb();
  logAudit(req.user, "game.delete", "game", removed.id, `Deleted game "${removed.title}".`);
  res.json({ ok: true });
}

export function adminListCategories(_req, res) {
  const db = getDb();
  res.json({ data: db.categories.slice().sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((c) => ({ ...c, game_count: db.games.filter((g) => g.category_slugs.includes(c.slug)).length })) });
}

export function adminCreateCategory(req, res, next) {
  const db = getDb();
  const input = req.validatedBody;
  const slug = slugify(input.slug || input.name);
  if (db.categories.some((c) => c.slug === slug)) return next(new AppError(409, "SLUG_EXISTS", `Category slug "${slug}" already exists.`));
  const now = new Date().toISOString();
  const cat = { id: crypto.randomUUID(), name: input.name, slug, description: input.description || "", artwork_url: input.artwork_url || null, is_active: input.is_active !== false, sort_order: input.sort_order ?? db.categories.length + 1, created_at: now, updated_at: now };
  db.categories.push(cat);
  saveDb();
  logAudit(req.user, "category.create", "category", cat.id, `Created category "${cat.name}".`);
  res.status(201).json({ data: cat });
}

export function adminUpdateCategory(req, res, next) {
  const db = getDb();
  const cat = db.categories.find((c) => c.id === req.params.id);
  if (!cat) return next(new AppError(404, "CATEGORY_NOT_FOUND", "Category not found."));
  const input = req.validatedBody;
  const newSlug = slugify(input.slug || input.name);
  if (db.categories.some((c) => c.id !== cat.id && c.slug === newSlug)) return next(new AppError(409, "SLUG_EXISTS", `Category slug "${newSlug}" already exists.`));
  Object.assign(cat, { name: input.name, slug: newSlug, description: input.description || "", artwork_url: input.artwork_url ?? cat.artwork_url, is_active: Boolean(input.is_active), sort_order: input.sort_order ?? cat.sort_order, updated_at: new Date().toISOString() });
  saveDb();
  logAudit(req.user, "category.update", "category", cat.id, `Updated category "${cat.name}".`);
  res.json({ data: cat });
}

export function adminListReleases(_req, res) {
  const db = getDb();
  res.json({ data: db.releases.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map((r) => ({ ...r, game_title: db.games.find((g) => g.id === r.game_id)?.title || "Unknown Game" })) });
}

export function adminCreateRelease(req, res, next) {
  const db = getDb();
  const input = req.validatedBody;
  const game = db.games.find((g) => g.id === input.game_id);
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Referenced game not found."));
  const now = new Date().toISOString();
  const initialStatus = input.status === "pending_review" ? "pending_review" : "draft";
  const release = {
    id: crypto.randomUUID(), game_id: input.game_id, display_name: input.display_name,
    distribution_type: input.distribution_type || "magnet", version: input.version,
    platform: input.platform, language: input.language, file_size_bytes: input.file_size_bytes, release_date: input.release_date || null,
    magnet_uri: input.magnet_uri || null, external_distribution_url: input.external_distribution_url || null,
    torrent_file_url: input.torrent_file_url || null, source_page_url: input.source_page_url,
    rights_notes: input.rights_notes, additional_notes: input.additional_notes || "", evidence_notes: input.evidence_notes || "", status: initialStatus,
    submitted_by: req.user.id, reviewed_by: null, reviewed_at: null, rejection_reason: "", created_at: now, updated_at: now
  };
  db.releases.unshift(release);
  saveDb();
  logAudit(req.user, "release.create", "release", release.id, `Created ${initialStatus} release "${release.display_name}".`);
  res.status(201).json({ data: release });
}

export function adminUpdateRelease(req, res, next) {
  const db = getDb();
  const release = db.releases.find((r) => r.id === req.params.id);
  if (!release) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
  const input = req.validatedBody;
  Object.assign(release, { game_id: input.game_id, display_name: input.display_name, distribution_type: input.distribution_type || "magnet", version: input.version, platform: input.platform, language: input.language, file_size_bytes: input.file_size_bytes, release_date: input.release_date ?? release.release_date, magnet_uri: input.magnet_uri || null, external_distribution_url: input.external_distribution_url || null, torrent_file_url: input.torrent_file_url ?? null, source_page_url: input.source_page_url, rights_notes: input.rights_notes, additional_notes: input.additional_notes || "", evidence_notes: input.evidence_notes || "", updated_at: new Date().toISOString() });
  saveDb();
  logAudit(req.user, "release.update", "release", release.id, `Updated release "${release.display_name}".`);
  res.json({ data: release });
}

export function adminReviewRelease(req, res, next) {
  const db = getDb();
  const release = db.releases.find((r) => r.id === req.params.id);
  if (!release) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
  const { decision, rejection_reason } = req.validatedBody;
  const now = new Date().toISOString();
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
}

export function adminDeleteRelease(req, res, next) {
  const db = getDb();
  const idx = db.releases.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return next(new AppError(404, "RELEASE_NOT_FOUND", "Release listing not found."));
  const [removed] = db.releases.splice(idx, 1);
  saveDb();
  logAudit(req.user, "release.delete", "release", removed.id, `Deleted release "${removed.display_name}".`);
  res.json({ ok: true });
}

export function adminListUsers(_req, res) { res.json({ data: getDb().users.map(sanitizeUser) }); }

export function adminUpdateUser(req, res, next) {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) return next(new AppError(404, "USER_NOT_FOUND", "User not found."));
  const { role, account_status } = req.validatedBody;
  if (target.id === req.user.id && role && role !== "admin") return next(new AppError(400, "CANNOT_DEMOTE_SELF", "Cannot remove your own admin role."));
  if (role) target.role = role;
  if (account_status) target.account_status = account_status;
  target.updated_at = new Date().toISOString();
  saveDb();
  logAudit(req.user, "user.update", "user", target.id, `Updated user ${target.email}.`);
  res.json({ data: sanitizeUser(target) });
}

export function adminListReports(_req, res) { res.json({ data: getDb().reports }); }

export function adminResolveReport(req, res, next) {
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
}

export function adminListAuditLogs(_req, res) { res.json({ data: getDb().audit_logs.slice(0, 150) }); }

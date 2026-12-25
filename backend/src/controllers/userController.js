import crypto from "node:crypto";
import { getDb, saveDb, hydrateGameSummary } from "../services/localStore.js";
import { AppError, sanitizeUser } from "../utils/security.js";

export function getProfile(req, res) { res.json({ data: sanitizeUser(req.user) }); }

export function updateProfile(req, res, next) {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return next(new AppError(404, "USER_NOT_FOUND", "User not found."));
  const { displayName, username, bio, avatarUrl } = req.validatedBody;
  if (username && db.users.some((u) => u.id !== user.id && u.username === username)) return next(new AppError(409, "USERNAME_TAKEN", "That username is already in use."));
  if (displayName !== undefined) user.display_name = displayName;
  if (username !== undefined) user.username = username;
  if (bio !== undefined) user.bio = bio;
  if (avatarUrl !== undefined) user.avatar_url = avatarUrl;
  user.updated_at = new Date().toISOString();
  saveDb();
  res.json({ data: sanitizeUser(user) });
}

export function listFavorites(req, res) {
  const db = getDb();
  const items = db.favorites.filter((f) => f.user_id === req.user.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((f) => {
    const game = db.games.find((g) => g.id === f.game_id && g.status === "published");
    return game ? { id: f.id, game_id: f.game_id, created_at: f.created_at, game: hydrateGameSummary(game) } : null;
  }).filter(Boolean);
  res.json({ data: items });
}

export function addFavorite(req, res, next) {
  const db = getDb();
  const gameId = String(req.body?.game_id || "").trim();
  const game = db.games.find((g) => g.id === gameId && g.status === "published");
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
  const existing = db.favorites.find((f) => f.user_id === req.user.id && f.game_id === gameId);
  if (existing) return res.json({ data: existing });
  const fav = { id: crypto.randomUUID(), user_id: req.user.id, game_id: gameId, created_at: new Date().toISOString() };
  db.favorites.push(fav);
  saveDb();
  res.status(201).json({ data: fav });
}

export function removeFavorite(req, res) {
  const db = getDb();
  db.favorites = db.favorites.filter((f) => !(f.user_id === req.user.id && f.game_id === req.params.gameId));
  saveDb();
  res.json({ ok: true });
}

export function listCollections(req, res) {
  const db = getDb();
  const items = db.collections.filter((c) => c.user_id === req.user.id).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map((c) => {
    const game = db.games.find((g) => g.id === c.game_id && g.status === "published");
    return game ? { ...c, game: hydrateGameSummary(game) } : null;
  }).filter(Boolean);
  res.json({ data: items });
}

export function upsertCollection(req, res, next) {
  const db = getDb();
  const { game_id, shelf_status, personal_notes } = req.validatedBody;
  const game = db.games.find((g) => g.id === game_id && g.status === "published");
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
  const now = new Date().toISOString();
  let entry = db.collections.find((c) => c.user_id === req.user.id && c.game_id === game_id);
  if (entry) { entry.shelf_status = shelf_status; entry.personal_notes = personal_notes; entry.updated_at = now; }
  else { entry = { id: crypto.randomUUID(), user_id: req.user.id, game_id, shelf_status, personal_notes, created_at: now, updated_at: now }; db.collections.push(entry); }
  saveDb();
  res.status(201).json({ data: entry });
}

export function removeCollection(req, res) {
  const db = getDb();
  db.collections = db.collections.filter((c) => !(c.user_id === req.user.id && c.game_id === req.params.gameId));
  saveDb();
  res.json({ ok: true });
}

export function listHistory(req, res) {
  const db = getDb();
  const seen = new Set();
  const items = [];
  for (const h of db.history.filter((x) => x.user_id === req.user.id).sort((a, b) => b.viewed_at.localeCompare(a.viewed_at))) {
    if (seen.has(h.game_id)) continue;
    const game = db.games.find((g) => g.id === h.game_id && g.status === "published");
    if (!game) continue;
    seen.add(h.game_id);
    items.push({ id: h.id, game_id: h.game_id, viewed_at: h.viewed_at, game: hydrateGameSummary(game) });
    if (items.length >= 25) break;
  }
  res.json({ data: items });
}

export function recordHistory(req, res, next) {
  const db = getDb();
  const gameId = String(req.body?.game_id || "").trim();
  const game = db.games.find((g) => g.id === gameId && g.status === "published");
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
  db.history = db.history.filter((h) => !(h.user_id === req.user.id && h.game_id === gameId));
  db.history.unshift({ id: crypto.randomUUID(), user_id: req.user.id, game_id: gameId, viewed_at: new Date().toISOString() });
  saveDb();
  res.status(201).json({ ok: true });
}

export function clearHistory(req, res) {
  const db = getDb();
  db.history = db.history.filter((h) => h.user_id !== req.user.id);
  saveDb();
  res.json({ ok: true });
}

export function listMyReviews(req, res) {
  const db = getDb();
  const items = db.reviews.filter((r) => r.user_id === req.user.id).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map((r) => {
    const game = db.games.find((g) => g.id === r.game_id);
    return { ...r, game_title: game?.title || "Unknown Game", game_slug: game?.slug || "" };
  });
  res.json({ data: items });
}

export function createReview(req, res, next) {
  const db = getDb();
  const { game_id, rating, title, body } = req.validatedBody;
  const game = db.games.find((g) => g.id === game_id && g.status === "published");
  if (!game) return next(new AppError(404, "GAME_NOT_FOUND", "Game not found."));
  const now = new Date().toISOString();
  let review = db.reviews.find((r) => r.user_id === req.user.id && r.game_id === game_id);
  if (review) { review.rating = rating; review.title = title; review.body = body; review.updated_at = now; }
  else { review = { id: crypto.randomUUID(), user_id: req.user.id, game_id, rating, title, body, status: "published", created_at: now, updated_at: now }; db.reviews.push(review); }
  saveDb();
  res.status(201).json({ data: review });
}

export function deleteReview(req, res, next) {
  const db = getDb();
  const idx = db.reviews.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return next(new AppError(404, "REVIEW_NOT_FOUND", "Review not found."));
  if (db.reviews[idx].user_id !== req.user.id && req.user.role !== "admin") return next(new AppError(403, "FORBIDDEN", "You can only delete your own reviews."));
  db.reviews.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
}

export function submitReport(req, res) {
  const db = getDb();
  const { entity_type, entity_id, reason, details, reporter_email } = req.validatedBody;
  const now = new Date().toISOString();
  const report = { id: crypto.randomUUID(), entity_type, entity_id, reporter_id: req.user?.id || null, reporter_email: reporter_email || req.user?.email || null, reason, details, status: "open", admin_notes: "", resolved_by: null, resolved_at: null, created_at: now, updated_at: now };
  db.reports.unshift(report);
  saveDb();
  res.status(201).json({ data: { id: report.id, status: report.status, created_at: report.created_at }, message: "Thank you. Your report has been queued for administrator review." });
}

export function submitContact(req, res) {
  const db = getDb();
  db.contact_messages.unshift({ id: crypto.randomUUID(), ...req.validatedBody, created_at: new Date().toISOString() });
  saveDb();
  res.status(201).json({ ok: true, message: "Your message has been received." });
}

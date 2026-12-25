import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createInitialSeed } from "./seedData.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../../data");
const dbPath = path.join(dataDir, "local-db.json");

let state = null;

function ensureLoaded() {
  if (state) return state;
  fs.mkdirSync(dataDir, { recursive: true });
  if (fs.existsSync(dbPath)) {
    try {
      state = JSON.parse(fs.readFileSync(dbPath, "utf8"));
      return state;
    } catch { /* fall through */ }
  }
  state = createInitialSeed();
  persist();
  return state;
}

function persist() {
  fs.mkdirSync(dataDir, { recursive: true });
  const tmpPath = `${dbPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tmpPath, dbPath);
}

export function getDb() { return ensureLoaded(); }
export function saveDb() { ensureLoaded(); persist(); }

export function logAudit(actor, action, entityType, entityId, summary) {
  const db = ensureLoaded();
  db.audit_logs.unshift({
    id: crypto.randomUUID(),
    actor_id: actor?.id || null,
    actor_email: actor?.email || "system",
    action,
    entity_type: entityType,
    entity_id: entityId ? String(entityId) : null,
    summary,
    created_at: new Date().toISOString()
  });
  if (db.audit_logs.length > 500) db.audit_logs.length = 500;
  persist();
}

export function computeGameStats(gameId) {
  const db = ensureLoaded();
  const gameReviews = db.reviews.filter((r) => r.game_id === gameId && r.status === "published");
  const reviewCount = gameReviews.length;
  const averageRating = reviewCount
    ? Number((gameReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(2))
    : null;
  const approvedReleaseCount = db.releases.filter((r) => r.game_id === gameId && r.status === "approved").length;
  return { reviewCount, averageRating, approvedReleaseCount };
}

export function hydrateGameSummary(game) {
  const stats = computeGameStats(game.id);
  return {
    id: game.id, slug: game.slug, title: game.title, short_description: game.short_description,
    cover_image_url: game.cover_image_url, hero_image_url: game.hero_image_url,
    developer: game.developer, publisher: game.publisher, release_date: game.release_date,
    platforms: game.platforms, tags: game.tags, category_slugs: game.category_slugs,
    status: game.status, is_featured: game.is_featured,
    created_at: game.created_at, updated_at: game.updated_at,
    average_rating: stats.averageRating, review_count: stats.reviewCount, approved_release_count: stats.approvedReleaseCount
  };
}

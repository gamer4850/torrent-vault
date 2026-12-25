import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.js";
import { AppError } from "../utils/security.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localUploadsDir = path.resolve(__dirname, "../../../frontend/assets/uploads");

export const STORAGE_BUCKET = "game-artwork";
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/svg+xml": "svg"
};

const ALLOWED_FOLDERS = new Set(["covers", "heroes", "screenshots", "categories", "misc"]);

export function isSupabaseMode() {
  return env.dataMode === "supabase";
}

function sanitizeFolder(folder) {
  const clean = String(folder || "misc").trim().toLowerCase();
  return ALLOWED_FOLDERS.has(clean) ? clean : "misc";
}

function verifyMagicBytes(buffer, mimeType) {
  if (!buffer || buffer.length < 4) return false;
  if (mimeType === "image/png") {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return buffer.length >= 12 && buffer.slice(0, 4).toString("ascii") === "RIFF" && buffer.slice(8, 12).toString("ascii") === "WEBP";
  }
  if (mimeType === "image/svg+xml") {
    const head = buffer.slice(0, Math.min(buffer.length, 512)).toString("utf8").trim().toLowerCase();
    return head.includes("<svg") && !head.includes("<script");
  }
  return false;
}

export async function uploadArtwork({ client, dataBase64, mimeType, fileName, folder = "misc" }) {
  const cleanMime = String(mimeType || "").trim().toLowerCase();
  const ext = ALLOWED_MIME_EXT[cleanMime];
  if (!ext) {
    throw new AppError(400, "INVALID_FILE_TYPE", "Only JPEG, PNG, WebP, and SVG images are allowed.");
  }

  const rawBase64 = String(dataBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
  if (!rawBase64) {
    throw new AppError(400, "EMPTY_FILE", "No image data was provided.");
  }

  const buffer = Buffer.from(rawBase64, "base64");
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError(400, "INVALID_FILE_SIZE", "Image size must be between 1 byte and 5 MB.");
  }

  if (!verifyMagicBytes(buffer, cleanMime)) {
    throw new AppError(400, "INVALID_FILE_CONTENT", "Uploaded file content does not match its declared image type (or SVG contains disallowed scripts).");
  }

  const safeFolder = sanitizeFolder(folder);
  const safeBase = String(fileName || "artwork")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "artwork";
  const objectPath = `${safeFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeBase}.${ext}`;

  if (isSupabaseMode()) {
    const { error } = await client.storage
      .from(STORAGE_BUCKET)
      .upload(objectPath, buffer, { contentType: cleanMime, upsert: false });
    if (error) {
      throw new AppError(502, "STORAGE_UPLOAD_FAILED", `Supabase Storage upload failed: ${error.message}`);
    }
    const { data: pubData } = client.storage.from(STORAGE_BUCKET).getPublicUrl(objectPath);
    return {
      path: objectPath,
      url: pubData.publicUrl,
      mimeType: cleanMime,
      sizeBytes: buffer.length,
      storage: "supabase"
    };
  }

  const targetDir = path.join(localUploadsDir, safeFolder);
  fs.mkdirSync(targetDir, { recursive: true });
  const filename = path.basename(objectPath);
  fs.writeFileSync(path.join(targetDir, filename), buffer);
  return {
    path: objectPath,
    url: `/assets/uploads/${safeFolder}/${filename}`,
    mimeType: cleanMime,
    sizeBytes: buffer.length,
    storage: "local"
  };
}

export function extractStorageObjectPath(url) {
  const value = String(url || "").trim();
  if (!value) return null;
  const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
  const idx = value.indexOf(marker);
  if (idx !== -1) {
    return decodeURIComponent(value.slice(idx + marker.length).split("?")[0]);
  }
  const localPrefix = "/assets/uploads/";
  if (value.startsWith(localPrefix)) {
    return decodeURIComponent(value.slice(localPrefix.length).split("?")[0]);
  }
  return null;
}

export async function deleteArtworkByUrls(client, urls = []) {
  const paths = [...new Set(urls.map(extractStorageObjectPath).filter(Boolean))];
  if (!paths.length) return;

  if (isSupabaseMode() && client) {
    try {
      await client.storage.from(STORAGE_BUCKET).remove(paths);
    } catch {
      // Best-effort cleanup; never break primary DB mutation on storage cleanup warning
    }
    return;
  }

  for (const rel of paths) {
    try {
      const fullPath = path.resolve(localUploadsDir, rel);
      if (fullPath.startsWith(localUploadsDir) && fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch {
      // Ignore cleanup error in local mode
    }
  }
}

export async function logSupabaseAudit(client, actor, action, entityType, entityId, summary) {
  try {
    await client.from("audit_logs").insert({
      actor_id: actor?.id || null,
      actor_email: actor?.email || "system",
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      summary
    });
  } catch {
    // Audit logging should not crash a completed mutation
  }
}

export async function hydrateGamesFromSupabase(client, gameRows = []) {
  if (!gameRows.length) return [];
  const gameIds = gameRows.map((g) => g.id);

  const [catLinksRes, reviewsRes, releasesRes] = await Promise.all([
    client.from("game_categories").select("game_id, categories(id, name, slug, is_active)").in("game_id", gameIds),
    client.from("reviews").select("game_id, rating, status").in("game_id", gameIds).eq("status", "published"),
    client.from("torrent_listings").select("game_id, status").in("game_id", gameIds).eq("status", "approved")
  ]);

  const catMap = new Map();
  for (const link of catLinksRes.data || []) {
    if (!link.categories) continue;
    if (!catMap.has(link.game_id)) catMap.set(link.game_id, []);
    catMap.get(link.game_id).push(link.categories);
  }

  const reviewMap = new Map();
  for (const r of reviewsRes.data || []) {
    if (!reviewMap.has(r.game_id)) reviewMap.set(r.game_id, []);
    reviewMap.get(r.game_id).push(r.rating);
  }

  const releaseCountMap = new Map();
  for (const rel of releasesRes.data || []) {
    releaseCountMap.set(rel.game_id, (releaseCountMap.get(rel.game_id) || 0) + 1);
  }

  return gameRows.map((g) => {
    const cats = catMap.get(g.id) || [];
    const ratings = reviewMap.get(g.id) || [];
    const average_rating = ratings.length
      ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
      : null;

    return {
      ...g,
      category_slugs: cats.map((c) => c.slug),
      category_names: cats.map((c) => c.name),
      average_rating,
      review_count: ratings.length,
      approved_release_count: releaseCountMap.get(g.id) || 0
    };
  });
}

export async function syncGameCategories(client, gameId, categorySlugs = []) {
  const uniqueSlugs = [...new Set((categorySlugs || []).map((s) => String(s).trim().toLowerCase()).filter(Boolean))];
  await client.from("game_categories").delete().eq("game_id", gameId);
  if (!uniqueSlugs.length) return;
  const { data: cats, error } = await client.from("categories").select("id, slug").in("slug", uniqueSlugs);
  if (error) throw new AppError(500, "DB_ERROR", error.message);
  if (cats?.length) {
    const rows = cats.map((c) => ({ game_id: gameId, category_id: c.id }));
    const { error: insErr } = await client.from("game_categories").insert(rows);
    if (insErr) throw new AppError(500, "DB_ERROR", insErr.message);
  }
}

export async function syncGameScreenshots(client, gameId, screenshots) {
  if (screenshots === undefined) return [];
  const { data: oldRows } = await client.from("game_screenshots").select("image_url").eq("game_id", gameId);
  const oldUrls = (oldRows || []).map((r) => r.image_url);
  const newUrls = new Set((screenshots || []).map((s) => s.image_url));
  const removedUrls = oldUrls.filter((u) => !newUrls.has(u));

  await client.from("game_screenshots").delete().eq("game_id", gameId);
  if (screenshots?.length) {
    const rows = screenshots.map((s, idx) => ({
      game_id: gameId,
      image_url: s.image_url,
      caption: s.caption || "",
      sort_order: idx
    }));
    const { error } = await client.from("game_screenshots").insert(rows);
    if (error) throw new AppError(500, "DB_ERROR", error.message);
  }
  return removedUrls;
}

export async function syncSystemRequirements(client, gameId, reqs) {
  if (!reqs) return;
  const upserts = [];
  for (const tier of ["minimum", "recommended"]) {
    if (!reqs[tier]) continue;
    upserts.push({
      game_id: gameId,
      tier,
      os: reqs[tier].os || "",
      processor: reqs[tier].processor || "",
      memory: reqs[tier].memory || "",
      graphics: reqs[tier].graphics || "",
      storage: reqs[tier].storage || "",
      additional_notes: reqs[tier].additional_notes || ""
    });
  }
  if (upserts.length) {
    const { error } = await client.from("system_requirements").upsert(upserts, { onConflict: "game_id,tier" });
    if (error) throw new AppError(500, "DB_ERROR", error.message);
  }
}

export async function loadGameExtras(client, gameId) {
  const [shotsRes, reqsRes] = await Promise.all([
    client.from("game_screenshots").select("id, image_url, caption, sort_order").eq("game_id", gameId).order("sort_order", { ascending: true }),
    client.from("system_requirements").select("tier, os, processor, memory, graphics, storage, additional_notes").eq("game_id", gameId)
  ]);
  const system_requirements = {};
  for (const row of reqsRes.data || []) {
    system_requirements[row.tier] = {
      os: row.os || "",
      processor: row.processor || "",
      memory: row.memory || "",
      graphics: row.graphics || "",
      storage: row.storage || "",
      additional_notes: row.additional_notes || ""
    };
  }
  return {
    screenshots: shotsRes.data || [],
    system_requirements
  };
}

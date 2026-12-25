// TORRENT VAULT — API Client
import { API_BASE } from "./utils.js";

const TOKEN_KEY = "tv_access_token";
const SYNC_CHANNEL = "tv_catalog_sync";
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/svg+xml"]);

let syncChannel = null;
function getSyncChannel() {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!syncChannel) syncChannel = new BroadcastChannel(SYNC_CHANNEL);
  return syncChannel;
}

export function notifyCatalogChanged(reason = "update") {
  try {
    getSyncChannel()?.postMessage({ type: "catalog_changed", reason, ts: Date.now() });
    localStorage.setItem("tv_catalog_last_update", String(Date.now()));
  } catch { /* ignore */ }
}

export function onCatalogChanged(callback) {
  const ch = getSyncChannel();
  const handleMsg = (e) => {
    if (e?.data?.type === "catalog_changed") callback(e.data);
  };
  if (ch) ch.addEventListener("message", handleMsg);
  const handleStorage = (e) => {
    if (e.key === "tv_catalog_last_update") callback({ type: "catalog_changed", reason: "storage", ts: Date.now() });
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    if (ch) ch.removeEventListener("message", handleMsg);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getStoredToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore storage restrictions */ }
}

export async function apiRequest(endpoint, { method = "GET", body = undefined, headers = {} } = {}) {
  const token = getStoredToken();
  const reqHeaders = { Accept: "application/json", ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) reqHeaders["Content-Type"] = "application/json";

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: reqHeaders,
    cache: "no-store",
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = {}; }

  if (!res.ok) {
    const err = new Error(json?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = json?.error?.code || "REQUEST_FAILED";
    err.details = json?.error?.details;
    throw err;
  }
  return json;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadImage(file, folder = "covers") {
  if (!file) throw new Error("Select an image file first.");
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Only JPEG, PNG, WebP, and SVG images are allowed.");
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Image must be smaller than 5 MB.");
  }
  const dataBase64 = await fileToBase64(file);
  const res = await apiRequest("/admin/uploads", {
    method: "POST",
    body: {
      fileName: file.name,
      mimeType: file.type,
      folder,
      dataBase64
    }
  });
  return res.data;
}

export const api = {
  get: (path) => apiRequest(path),
  post: (path, body) => apiRequest(path, { method: "POST", body }),
  patch: (path, body) => apiRequest(path, { method: "PATCH", body }),
  del: (path) => apiRequest(path, { method: "DELETE" }),
  uploadImage
};

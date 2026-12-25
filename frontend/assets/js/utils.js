// TORRENT VAULT — Shared Utilities

export const API_BASE = window.TORRENT_VAULT_API_BASE || "/api";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isSafeUrl(url) {
  if (!url) return false;
  const s = String(url).trim();
  if (s.startsWith("/")) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidMagnetUri(uri) {
  return /^magnet:\?xt=urn:btih:[a-zA-Z0-9]{32,40}(&.*)?$/i.test(String(uri || "").trim());
}

export function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return "Size unlisted";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let idx = 0;
  let val = num;
  while (val >= 1024 && idx < units.length - 1) { val /= 1024; idx++; }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return "TBA";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function debounce(fn, delay = 280) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch { /* fallback below */ }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  ta.remove();
  return ok;
}

export function toast(message, type = "info") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
  }
  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => { el.remove(); }, 3800);
}

export function confirmDialog({ title = "Confirm action", message = "Are you sure?", confirmText = "Confirm", danger = false }) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <h3 class="modal__title">${escapeHtml(title)}</h3>
          <button class="btn btn--ghost btn--sm" data-action="cancel" aria-label="Close">Close</button>
        </div>
        <p>${escapeHtml(message)}</p>
        <div class="modal__footer">
          <button class="btn btn--secondary" data-action="cancel">Cancel</button>
          <button class="btn ${danger ? "btn--danger" : "btn--primary"}" data-action="confirm">${escapeHtml(confirmText)}</button>
        </div>
      </div>`;
    const cleanup = (val) => {
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      resolve(val);
    };
    const onKey = (e) => { if (e.key === "Escape") cleanup(false); };
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) return cleanup(false);
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (action === "cancel") cleanup(false);
      if (action === "confirm") cleanup(true);
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(backdrop);
    backdrop.querySelector('[data-action="confirm"]')?.focus();
  });
}

export function renderSkeletonCards(count = 8) {
  return Array.from({ length: count }, () => `<div class="skeleton skeleton-card" aria-hidden="true"></div>`).join("");
}

export function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name) || "";
}

export function statusBadge(status) {
  const s = String(status || "").toLowerCase();
  const map = {
    published: "badge--success",
    approved: "badge--success",
    resolved: "badge--success",
    active: "badge--success",
    pending_review: "badge--warning",
    in_review: "badge--warning",
    draft: "badge--violet",
    open: "badge--warning",
    rejected: "badge--danger",
    unpublished: "badge--danger",
    suspended: "badge--danger",
    archived: ""
  };
  return `<span class="badge ${map[s] || ""}">${escapeHtml(s.replace(/_/g, " "))}</span>`;
}

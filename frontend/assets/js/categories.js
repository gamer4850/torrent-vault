import { mountLayout } from "./components.js";
import { api, onCatalogChanged } from "./api.js";
import { escapeHtml } from "./utils.js";

await mountLayout({ activeNav: "categories" });
const host = document.getElementById("categories-grid");

async function loadCategories() {
  try {
    const res = await api.get("/categories");
    const cats = res.data || [];
    if (!cats.length) {
      host.innerHTML = `<div class="state-box"><h3>No active categories</h3></div>`;
    } else {
      host.innerHTML = cats.map((c) => `
        <a href="/pages/library.html?genre=${encodeURIComponent(c.slug)}" class="panel" style="display:flex;flex-direction:column;gap:8px;color:inherit;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 class="mb-0">${escapeHtml(c.name)}</h3>
            <span class="badge badge--primary">${c.game_count}</span>
          </div>
          <p class="text-sm mb-0">${escapeHtml(c.description || "Browse PC games in this genre.")}</p>
        </a>`).join("");
    }
  } catch (err) {
    host.innerHTML = `<div class="state-box"><h3>Could not load categories</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

await loadCategories();
onCatalogChanged(() => loadCategories());

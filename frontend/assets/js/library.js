import { mountLayout, renderGameCard, renderGameRow } from "./components.js";
import { api } from "./api.js";
import { debounce, escapeHtml, renderSkeletonCards } from "./utils.js";

await mountLayout({ activeNav: "library" });

const searchInput = document.getElementById("filter-search");
const genreSelect = document.getElementById("filter-genre");
const devSelect = document.getElementById("filter-developer");
const pubSelect = document.getElementById("filter-publisher");
const platformSelect = document.getElementById("filter-platform");
const yearSelect = document.getElementById("filter-year");
const sortSelect = document.getElementById("filter-sort");
const clearBtn = document.getElementById("filter-clear");
const resultsHost = document.getElementById("library-results");
const countLabel = document.getElementById("result-count");
const paginationHost = document.getElementById("pagination");
const viewGridBtn = document.getElementById("view-grid");
const viewListBtn = document.getElementById("view-list");

const params = new URLSearchParams(window.location.search);
let state = {
  q: params.get("q") || "",
  genre: params.get("genre") || "",
  developer: params.get("developer") || "",
  publisher: params.get("publisher") || "",
  platform: params.get("platform") || "",
  year: params.get("year") || "",
  sort: params.get("sort") || "recent",
  page: Number(params.get("page") || 1),
  view: "grid"
};

searchInput.value = state.q;
platformSelect.value = state.platform;
sortSelect.value = state.sort;

function syncUrl() {
  const next = new URLSearchParams();
  for (const k of ["q", "genre", "developer", "publisher", "platform", "year"]) {
    if (state[k]) next.set(k, state[k]);
  }
  if (state.sort && state.sort !== "recent") next.set("sort", state.sort);
  if (state.page > 1) next.set("page", String(state.page));
  const qs = next.toString();
  window.history.replaceState({}, "", `/pages/library.html${qs ? `?${qs}` : ""}`);
}

function fillSelect(el, label, values, selected) {
  el.innerHTML = `<option value="">${label}</option>` + (values || []).map((v) =>
    `<option value="${escapeHtml(v)}" ${selected === v ? "selected" : ""}>${escapeHtml(v)}</option>`
  ).join("");
}

async function loadCategories() {
  try {
    const res = await api.get("/categories");
    genreSelect.innerHTML = `<option value="">All Genres</option>` + (res.data || []).map((c) =>
      `<option value="${escapeHtml(c.slug)}" ${state.genre === c.slug ? "selected" : ""}>${escapeHtml(c.name)} (${c.game_count})</option>`
    ).join("");
  } catch { /* ignore */ }
}

async function loadGames() {
  syncUrl();
  resultsHost.className = state.view === "grid" ? "grid-games" : "list-games";
  resultsHost.innerHTML = renderSkeletonCards(8);

  const q = new URLSearchParams({ limit: "8", page: String(state.page), sort: state.sort });
  for (const k of ["q", "genre", "developer", "publisher", "platform", "year"]) {
    if (state[k]) q.set(k, state[k]);
  }

  try {
    const res = await api.get(`/games?${q.toString()}`);
    const items = res.data || [];
    const { total, page, totalPages } = res.pagination;
    countLabel.textContent = `${total} game${total === 1 ? "" : "s"} found`;

    if (res.facets) {
      fillSelect(yearSelect, "All Years", res.facets.years, state.year);
      fillSelect(devSelect, "All Developers", res.facets.developers, state.developer);
      fillSelect(pubSelect, "All Publishers", res.facets.publishers, state.publisher);
    }

    if (!items.length) {
      resultsHost.className = "";
      resultsHost.innerHTML = `<div class="state-box"><h3>No matching games</h3><p>Try clearing a filter or searching with a different keyword.</p><button type="button" class="btn btn--secondary" id="empty-clear-btn">Clear filters</button></div>`;
      document.getElementById("empty-clear-btn")?.addEventListener("click", resetFilters);
      paginationHost.innerHTML = "";
      return;
    }

    resultsHost.innerHTML = state.view === "grid" ? items.map(renderGameCard).join("") : items.map(renderGameRow).join("");
    renderPagination(page, totalPages);
  } catch (err) {
    resultsHost.className = "";
    resultsHost.innerHTML = `<div class="state-box"><h3>Unable to load library</h3><p>${escapeHtml(err.message)}</p><button type="button" class="btn btn--primary" id="retry-load-btn">Retry</button></div>`;
    document.getElementById("retry-load-btn")?.addEventListener("click", loadGames);
    paginationHost.innerHTML = "";
  }
}

function renderPagination(page, totalPages) {
  if (totalPages <= 1) { paginationHost.innerHTML = ""; return; }
  const buttons = [`<button type="button" class="btn btn--secondary btn--sm" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Previous</button>`];
  for (let p = 1; p <= totalPages; p++) {
    buttons.push(`<button type="button" class="btn ${p === page ? "btn--primary" : "btn--secondary"} btn--sm" data-page="${p}" ${p === page ? 'aria-current="page"' : ""}>${p}</button>`);
  }
  buttons.push(`<button type="button" class="btn btn--secondary btn--sm" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>Next</button>`);
  paginationHost.innerHTML = buttons.join("");
  paginationHost.querySelectorAll("[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.page = Number(btn.dataset.page);
      loadGames();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

function resetFilters() {
  state = { ...state, q: "", genre: "", developer: "", publisher: "", platform: "", year: "", sort: "recent", page: 1 };
  searchInput.value = "";
  genreSelect.value = "";
  devSelect.value = "";
  pubSelect.value = "";
  platformSelect.value = "";
  yearSelect.value = "";
  sortSelect.value = "recent";
  loadGames();
}

searchInput.addEventListener("input", debounce(() => { state.q = searchInput.value.trim(); state.page = 1; loadGames(); }, 300));
genreSelect.addEventListener("change", () => { state.genre = genreSelect.value; state.page = 1; loadGames(); });
devSelect.addEventListener("change", () => { state.developer = devSelect.value; state.page = 1; loadGames(); });
pubSelect.addEventListener("change", () => { state.publisher = pubSelect.value; state.page = 1; loadGames(); });
platformSelect.addEventListener("change", () => { state.platform = platformSelect.value; state.page = 1; loadGames(); });
yearSelect.addEventListener("change", () => { state.year = yearSelect.value; state.page = 1; loadGames(); });
sortSelect.addEventListener("change", () => { state.sort = sortSelect.value; state.page = 1; loadGames(); });
clearBtn.addEventListener("click", resetFilters);

viewGridBtn.addEventListener("click", () => { state.view = "grid"; viewGridBtn.className = "btn btn--primary btn--sm"; viewListBtn.className = "btn btn--secondary btn--sm"; loadGames(); });
viewListBtn.addEventListener("click", () => { state.view = "list"; viewListBtn.className = "btn btn--primary btn--sm"; viewGridBtn.className = "btn btn--secondary btn--sm"; loadGames(); });

await loadCategories();
await loadGames();

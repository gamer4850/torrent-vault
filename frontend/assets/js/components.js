// TORRENT VAULT — Shared Layout & UI Components
import { escapeHtml, isSafeUrl } from "./utils.js";
import { loadSession, logout } from "./auth.js";

const BRAND_SVG = `<svg class="brand__mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <rect x="2" y="2" width="28" height="28" rx="8" fill="#121c2e" stroke="#3b9eff" stroke-width="1.6"/>
  <path d="M9 10h14l-2.5 5H11.5L9 10z" fill="#3b9eff"/>
  <path d="M12.5 17.5h7L16 24l-3.5-6.5z" fill="#8b6cff"/>
</svg>`;

const SEARCH_SVG = `<svg class="header-search__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
  <circle cx="11" cy="11" r="7"/><line x1="16.65" y1="16.65" x2="21" y2="21"/>
</svg>`;

export async function mountLayout({ activeNav = "" } = {}) {
  const user = await loadSession();

  const headerHost = document.getElementById("site-header");
  if (headerHost) {
    const authButtons = user
      ? `<a href="/pages/dashboard.html" class="btn btn--secondary btn--sm btn--desktop-only">${escapeHtml(user.displayName)}</a>
         ${user.role === "admin" ? `<a href="/pages/admin.html" class="btn btn--primary btn--sm btn--desktop-only">Admin</a>` : ""}
         <button type="button" id="header-logout-btn" class="btn btn--ghost btn--sm btn--desktop-only">Sign out</button>`
      : `<a href="/pages/auth.html?mode=login" class="btn btn--ghost btn--sm btn--desktop-only">Sign in</a>
         <a href="/pages/auth.html?mode=register" class="btn btn--primary btn--sm btn--desktop-only">Join</a>`;

    headerHost.innerHTML = `
      <a href="#main-content" class="skip-link">Skip to main content</a>
      <header class="site-header">
        <div class="container site-header__inner">
          <a href="/index.html" class="brand">${BRAND_SVG}<span>TORRENT <span class="brand__accent">VAULT</span></span></a>
          <nav aria-label="Primary navigation">
            <ul class="nav-links">
              <li><a href="/index.html" class="${activeNav === "home" ? "is-active" : ""}">Home</a></li>
              <li><a href="/pages/library.html" class="${activeNav === "library" ? "is-active" : ""}">Library</a></li>
              <li><a href="/pages/categories.html" class="${activeNav === "categories" ? "is-active" : ""}">Categories</a></li>
              <li><a href="/pages/about.html" class="${activeNav === "about" ? "is-active" : ""}">About</a></li>
              <li><a href="/pages/report.html" class="${activeNav === "report" ? "is-active" : ""}">Report</a></li>
            </ul>
          </nav>
          <form class="header-search" id="header-search-form" role="search">
            ${SEARCH_SVG}
            <label for="header-search-input" class="sr-only">Search games</label>
            <input id="header-search-input" type="search" placeholder="Search games, studios, tags..." autocomplete="off" />
          </form>
          <div class="header-actions">${authButtons}</div>
          <button type="button" class="mobile-menu-btn" id="mobile-menu-open" aria-label="Open navigation menu" aria-expanded="false">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
        </div>
      </header>
      <div class="mobile-drawer" id="mobile-drawer" aria-hidden="true">
        <div class="mobile-drawer__backdrop" id="mobile-drawer-backdrop"></div>
        <div class="mobile-drawer__panel" role="dialog" aria-label="Navigation menu">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="brand">${BRAND_SVG}<span>TORRENT <span class="brand__accent">VAULT</span></span></span>
            <button type="button" class="btn btn--ghost btn--sm" id="mobile-menu-close" aria-label="Close menu">Close</button>
          </div>
          <form id="mobile-search-form" role="search">
            <label for="mobile-search-input" class="sr-only">Search games</label>
            <input id="mobile-search-input" class="input" type="search" placeholder="Search games..." />
          </form>
          <ul class="mobile-drawer__nav">
            <li><a href="/index.html">Home</a></li>
            <li><a href="/pages/library.html">Game Library</a></li>
            <li><a href="/pages/categories.html">Categories</a></li>
            <li><a href="/pages/dashboard.html">My Dashboard</a></li>
            ${user?.role === "admin" ? `<li><a href="/pages/admin.html">Admin Console</a></li>` : ""}
            <li><a href="/pages/about.html">About</a></li>
            <li><a href="/pages/contact.html">Contact</a></li>
            <li><a href="/pages/report.html">Report Content</a></li>
          </ul>
          <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px;">
            ${user
              ? `<button type="button" id="mobile-logout-btn" class="btn btn--secondary btn--block">Sign out (${escapeHtml(user.displayName)})</button>`
              : `<a href="/pages/auth.html?mode=login" class="btn btn--secondary btn--block">Sign in</a>
                 <a href="/pages/auth.html?mode=register" class="btn btn--primary btn--block">Create Account</a>`}
          </div>
        </div>
      </div>`;

    const handleSearch = (inputEl) => (e) => {
      e.preventDefault();
      const q = inputEl.value.trim();
      window.location.href = `/pages/library.html${q ? `?q=${encodeURIComponent(q)}` : ""}`;
    };
    const hForm = document.getElementById("header-search-form");
    if (hForm) hForm.addEventListener("submit", handleSearch(document.getElementById("header-search-input")));
    const mForm = document.getElementById("mobile-search-form");
    if (mForm) mForm.addEventListener("submit", handleSearch(document.getElementById("mobile-search-input")));

    const drawer = document.getElementById("mobile-drawer");
    const openBtn = document.getElementById("mobile-menu-open");
    const setDrawer = (open) => {
      drawer.classList.toggle("is-open", open);
      drawer.setAttribute("aria-hidden", String(!open));
      openBtn.setAttribute("aria-expanded", String(open));
    };
    openBtn?.addEventListener("click", () => setDrawer(true));
    document.getElementById("mobile-menu-close")?.addEventListener("click", () => setDrawer(false));
    document.getElementById("mobile-drawer-backdrop")?.addEventListener("click", () => setDrawer(false));

    const doLogout = async () => { await logout(); window.location.href = "/index.html"; };
    document.getElementById("header-logout-btn")?.addEventListener("click", doLogout);
    document.getElementById("mobile-logout-btn")?.addEventListener("click", doLogout);
  }

  const footerHost = document.getElementById("site-footer");
  if (footerHost) {
    footerHost.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <a href="/index.html" class="brand">${BRAND_SVG}<span>TORRENT <span class="brand__accent">VAULT</span></span></a>
              <p class="text-sm mt-2" style="max-width:340px;">Discover. Explore. Build Your Library. A PC gaming discovery catalogue featuring manually reviewed, authorized release records only.</p>
            </div>
            <div class="footer-col">
              <h4>Explore</h4>
              <ul>
                <li><a href="/pages/library.html">Game Library</a></li>
                <li><a href="/pages/categories.html">Browse Categories</a></li>
                <li><a href="/pages/dashboard.html">My Dashboard</a></li>
              </ul>
            </div>
            <div class="footer-col">
              <h4>Platform</h4>
              <ul>
                <li><a href="/pages/about.html">About</a></li>
                <li><a href="/pages/contact.html">Contact</a></li>
                <li><a href="/pages/report.html">Report Content</a></li>
              </ul>
            </div>
            <div class="footer-col">
              <h4>Policies</h4>
              <ul>
                <li><a href="/pages/content-policy.html">Content &amp; Rights Policy</a></li>
                <li><a href="/pages/privacy.html">Privacy Policy (Template)</a></li>
                <li><a href="/pages/terms.html">Terms of Use (Template)</a></li>
              </ul>
            </div>
          </div>
          <div class="footer-bottom">
            <span>&copy; ${new Date().getFullYear()} TORRENT VAULT. Sample catalogue entries are clearly labeled and contain no unauthorized commercial files.</span>
            <span>Catalogue Platform</span>
          </div>
        </div>
      </footer>`;
  }
  return user;
}

export function renderGameCard(game) {
  const cover = isSafeUrl(game.cover_image_url) ? game.cover_image_url : "/assets/images/aether-drift-cover.svg";
  const year = game.release_date ? String(game.release_date).slice(0, 4) : "TBA";
  const ratingBadge = game.average_rating != null
    ? `<span class="badge badge--primary" title="Based on ${game.review_count} review(s)">&#9733; ${Number(game.average_rating).toFixed(1)}</span>`
    : "";
  const releaseBadge = game.approved_release_count > 0
    ? `<span class="badge badge--success">Authorized Listing</span>`
    : "";
  const platforms = (game.platforms || []).slice(0, 2).map((p) => `<span class="badge">${escapeHtml(p)}</span>`).join("");

  return `
    <article class="game-card">
      <a href="/pages/game.html?slug=${encodeURIComponent(game.slug)}" class="game-card__media">
        <img src="${escapeHtml(cover)}" alt="${escapeHtml(game.title)} cover artwork" loading="lazy" width="300" height="400" />
        <div class="game-card__top-badges">${ratingBadge}${releaseBadge}</div>
      </a>
      <div class="game-card__body">
        <h3 class="game-card__title"><a href="/pages/game.html?slug=${encodeURIComponent(game.slug)}">${escapeHtml(game.title)}</a></h3>
        <div class="game-card__meta">
          <span>${escapeHtml(game.developer)}</span>
          <span>&bull;</span>
          <span>${escapeHtml(year)}</span>
        </div>
        <div class="game-card__tags">${platforms}</div>
      </div>
    </article>`;
}

export function renderGameRow(game) {
  const cover = isSafeUrl(game.cover_image_url) ? game.cover_image_url : "/assets/images/aether-drift-cover.svg";
  const year = game.release_date ? String(game.release_date).slice(0, 4) : "TBA";
  return `
    <article class="game-row">
      <a href="/pages/game.html?slug=${encodeURIComponent(game.slug)}">
        <img class="game-row__thumb" src="${escapeHtml(cover)}" alt="${escapeHtml(game.title)}" loading="lazy" width="96" height="128" />
      </a>
      <div>
        <h3 class="game-card__title mb-2"><a href="/pages/game.html?slug=${encodeURIComponent(game.slug)}">${escapeHtml(game.title)}</a></h3>
        <p class="text-sm mb-2">${escapeHtml(game.short_description)}</p>
        <div class="game-card__meta">
          <span>${escapeHtml(game.developer)}</span><span>&bull;</span>
          <span>${escapeHtml(year)}</span><span>&bull;</span>
          <span>${escapeHtml((game.platforms || []).join(", "))}</span>
          ${game.average_rating != null ? `<span>&bull; &#9733; ${Number(game.average_rating).toFixed(1)} (${game.review_count})</span>` : ""}
        </div>
      </div>
      <div class="game-row__actions">
        <a href="/pages/game.html?slug=${encodeURIComponent(game.slug)}" class="btn btn--secondary btn--sm">View Details</a>
      </div>
    </article>`;
}

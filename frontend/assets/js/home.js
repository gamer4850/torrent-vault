import { mountLayout, renderGameCard } from "./components.js";
import { api } from "./api.js";
import { escapeHtml, isSafeUrl, renderSkeletonCards } from "./utils.js";

await mountLayout({ activeNav: "home" });

const featuredHost = document.getElementById("hero-carousel");
const recentHost = document.getElementById("recent-games");
const topRatedHost = document.getElementById("rated-games");
const updatedHost = document.getElementById("updated-games");
const categoriesHost = document.getElementById("genre-grid");

recentHost.innerHTML = renderSkeletonCards(4);
topRatedHost.innerHTML = renderSkeletonCards(4);
updatedHost.innerHTML = renderSkeletonCards(4);

try {
  const [featRes, recentRes, ratedRes, updatedRes, catRes] = await Promise.all([
    api.get("/games?featured=true&limit=3"),
    api.get("/games?sort=recent&limit=4"),
    api.get("/games?sort=rating&limit=4"),
    api.get("/games?sort=updated&limit=4"),
    api.get("/categories")
  ]);

  const featured = featRes.data || [];
  if (featured.length) {
    let idx = 0;
    const renderHero = () => {
      const g = featured[idx];
      const bg = isSafeUrl(g.hero_image_url) ? g.hero_image_url : "/assets/images/aether-drift-hero.svg";
      featuredHost.innerHTML = `
        <img class="hero__bg" src="${escapeHtml(bg)}" alt="${escapeHtml(g.title)} banner artwork" />
        <div class="hero__scrim"></div>
        <div class="hero__content">
          <div class="hero__eyebrow">
            <span class="badge badge--primary">Featured Catalogue Entry</span>
            ${g.approved_release_count > 0 ? `<span class="badge badge--success">Authorized Listing Available</span>` : ""}
          </div>
          <h1 class="hero__title">${escapeHtml(g.title)}</h1>
          <p class="hero__desc">${escapeHtml(g.short_description)}</p>
          <div class="hero__actions">
            <a href="/pages/game.html?slug=${encodeURIComponent(g.slug)}" class="btn btn--primary btn--lg">Explore Game</a>
            <a href="/pages/library.html" class="btn btn--secondary btn--lg">Browse Library</a>
          </div>
        </div>
        <div class="hero__controls" role="tablist" aria-label="Featured games">
          ${featured.map((_, i) => `<button type="button" class="hero__dot ${i === idx ? "is-active" : ""}" data-idx="${i}" aria-label="Show featured game ${i + 1}"></button>`).join("")}
        </div>`;
      featuredHost.querySelectorAll(".hero__dot").forEach((btn) => {
        btn.addEventListener("click", () => { idx = Number(btn.dataset.idx); renderHero(); });
      });
    };
    renderHero();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && featured.length > 1) {
      setInterval(() => { idx = (idx + 1) % featured.length; renderHero(); }, 7000);
    }
  } else {
    featuredHost.innerHTML = `<div class="hero__content"><h1>Discover. Explore. Build Your Library.</h1><p class="hero__desc">No featured games are currently published.</p><a href="/pages/library.html" class="btn btn--primary">Browse Library</a></div>`;
  }

  recentHost.innerHTML = (recentRes.data || []).length
    ? recentRes.data.map(renderGameCard).join("")
    : `<div class="state-box"><h3>No games yet</h3><p>Check back soon as administrators publish new catalogue entries.</p></div>`;

  topRatedHost.innerHTML = (ratedRes.data || []).length
    ? ratedRes.data.map(renderGameCard).join("")
    : `<div class="state-box"><h3>No rated games yet</h3><p>Ratings appear automatically once members submit reviews.</p></div>`;

  updatedHost.innerHTML = (updatedRes.data || []).length
    ? updatedRes.data.map(renderGameCard).join("")
    : `<div class="state-box"><h3>No recent updates</h3></div>`;

  categoriesHost.innerHTML = (catRes.data || []).slice(0, 12).map((c) => `
    <a href="/pages/library.html?genre=${encodeURIComponent(c.slug)}" class="category-card">
      <span>${escapeHtml(c.name)}</span>
      <span class="category-card__count">${c.game_count}</span>
    </a>`).join("");
} catch (err) {
  recentHost.innerHTML = `<div class="state-box"><h3>Could not load catalogue</h3><p>${escapeHtml(err.message)}</p></div>`;
  topRatedHost.innerHTML = "";
  updatedHost.innerHTML = "";
}

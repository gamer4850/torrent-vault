import { mountLayout, renderGameCard } from "./components.js";
import { api } from "./api.js";
import { copyToClipboard, escapeHtml, formatBytes, formatDate, getQueryParam, isSafeUrl, isValidMagnetUri, toast } from "./utils.js";

const user = await mountLayout({ activeNav: "library" });
const host = document.getElementById("game-detail-root");
const slug = getQueryParam("slug");

if (!slug) {
  host.innerHTML = `<div class="container section"><div class="state-box"><h2>No game selected</h2><p>Browse the game library to pick a title.</p><a href="/pages/library.html" class="btn btn--primary">Open Library</a></div></div>`;
} else {
  loadDetail();
}

async function loadDetail() {
  try {
    const res = await api.get(`/games/${encodeURIComponent(slug)}`);
    const game = res.data;
    document.title = `${game.title} — TORRENT VAULT`;

    if (user) {
      api.post("/history", { game_id: game.id }).catch(() => {});
    }

    const hero = isSafeUrl(game.hero_image_url) ? game.hero_image_url : "/assets/images/aether-drift-hero.svg";
    const cover = isSafeUrl(game.cover_image_url) ? game.cover_image_url : "/assets/images/aether-drift-cover.svg";
    const reqMin = game.system_requirements?.minimum || {};
    const reqRec = game.system_requirements?.recommended || {};
    const isFav = Boolean(game.viewer_state?.is_favorited);
    const shelfStatus = game.viewer_state?.collection_entry?.shelf_status || "";

    const releasesHtml = (game.releases || []).length
      ? game.releases.map((r) => {
          const validMagnet = r.magnet_uri && isValidMagnetUri(r.magnet_uri);
          const hasExtUrl = r.external_distribution_url && isSafeUrl(r.external_distribution_url);
          const typeLabel = { magnet: "Magnet URI", authorized_url: "Authorized URL", open_release: "Open-License Release", mirror: "Authorized Mirror" }[r.distribution_type] || "Distribution Reference";
          return `
          <div class="release-card">
            <div class="release-card__header">
              <div>
                <h4 class="mb-0">${escapeHtml(r.display_name)}</h4>
                <span class="text-xs text-muted">Version ${escapeHtml(r.version)} &bull; ${escapeHtml(typeLabel)} &bull; Reviewed ${escapeHtml(formatDate(r.reviewed_at))}</span>
              </div>
              <span class="badge badge--success">Approved Listing</span>
            </div>
            <div class="release-card__meta">
              <span><strong>Platform:</strong> ${escapeHtml(r.platform)}</span>
              <span><strong>Language:</strong> ${escapeHtml(r.language)}</span>
              <span><strong>Size:</strong> ${escapeHtml(formatBytes(r.file_size_bytes))}</span>
              <span><strong>Source:</strong> ${isSafeUrl(r.source_page_url) ? `<a href="${escapeHtml(r.source_page_url)}" target="_blank" rel="noopener noreferrer">Official Reference</a>` : "Listed in notes"}</span>
            </div>
            <p class="text-xs text-muted mb-0"><strong>Rights / Authorization Note:</strong> ${escapeHtml(r.rights_notes)}</p>
            ${r.additional_notes ? `<p class="text-xs text-muted mb-0"><strong>Notes:</strong> ${escapeHtml(r.additional_notes)}</p>` : ""}
            <div class="release-card__actions">
              ${validMagnet ? `<button type="button" class="btn btn--primary btn--sm" data-copy-magnet="${escapeHtml(r.magnet_uri)}">Copy Magnet URI</button>
              <a href="${escapeHtml(r.magnet_uri)}" class="btn btn--secondary btn--sm" data-open-magnet>Open in Torrent Client</a>` : ""}
              ${hasExtUrl ? `<a href="${escapeHtml(r.external_distribution_url)}" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm">Open Authorized Source</a>` : ""}
              <a href="/pages/report.html?entity_type=release&entity_id=${encodeURIComponent(r.id)}" class="btn btn--ghost btn--sm">Report Listing</a>
            </div>
          </div>`;
        }).join("")
      : `<div class="notice notice--info">No approved distribution references are currently published for this game. References appear only after human administrator review.</div>`;

    const reviewsHtml = (game.reviews || []).length
      ? game.reviews.map((rv) => `
        <article class="review-card mb-4">
          <div class="review-card__header">
            <div>
              <strong>${escapeHtml(rv.author_name)}</strong>
              <span class="badge badge--primary" style="margin-left:8px;">&#9733; ${rv.rating}/5</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="text-xs text-muted">${escapeHtml(formatDate(rv.created_at))}</span>
              ${user && (user.id === rv.user_id || user.role === "admin") ? `<button type="button" class="btn btn--ghost btn--sm" data-delete-review="${escapeHtml(rv.id)}">Delete</button>` : ""}
            </div>
          </div>
          ${rv.title ? `<h4 class="mb-2">${escapeHtml(rv.title)}</h4>` : ""}
          <p class="mb-0 text-sm">${escapeHtml(rv.body)}</p>
        </article>`).join("")
      : `<p class="text-sm text-muted">No reviews yet. Be the first member to share your thoughts.</p>`;

    host.innerHTML = `
      <section class="game-hero">
        <img class="game-hero__bg" src="${escapeHtml(hero)}" alt="" />
        <div class="game-hero__scrim"></div>
        <div class="container game-hero__grid">
          <img class="game-hero__cover" src="${escapeHtml(cover)}" alt="${escapeHtml(game.title)} cover" />
          <div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
              ${(game.categories || []).map((c) => `<a href="/pages/library.html?genre=${encodeURIComponent(c.slug)}" class="badge badge--primary">${escapeHtml(c.name)}</a>`).join("")}
              ${game.average_rating != null ? `<span class="badge badge--warning">&#9733; ${Number(game.average_rating).toFixed(1)} (${game.review_count} review${game.review_count === 1 ? "" : "s"})</span>` : ""}
            </div>
            <h1>${escapeHtml(game.title)}</h1>
            <p class="hero__desc mb-4">${escapeHtml(game.short_description)}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
              <button type="button" id="fav-toggle-btn" class="btn ${isFav ? "btn--success" : "btn--primary"}">${isFav ? "Saved to Favorites" : "Add to Favorites"}</button>
              <select id="collection-select" class="select" style="width:auto;" aria-label="Collection shelf">
                <option value="">Add to Collection...</option>
                <option value="wishlist" ${shelfStatus === "wishlist" ? "selected" : ""}>Wishlist</option>
                <option value="backlog" ${shelfStatus === "backlog" ? "selected" : ""}>Backlog</option>
                <option value="playing" ${shelfStatus === "playing" ? "selected" : ""}>Playing</option>
                <option value="completed" ${shelfStatus === "completed" ? "selected" : ""}>Completed</option>
              </select>
              <a href="/pages/report.html?entity_type=game&entity_id=${encodeURIComponent(game.id)}" class="btn btn--secondary">Report Game</a>
            </div>
          </div>
        </div>
      </section>

      <div class="container game-detail-layout">
        <div>
          <section class="panel mb-6">
            <h2>About ${escapeHtml(game.title)}</h2>
            <p class="mb-0" style="white-space:pre-line;">${escapeHtml(game.full_description)}</p>
          </section>

          <section class="panel mb-6">
            <div class="section-header" style="margin-bottom:16px;">
              <div>
                <h2 class="mb-0">Approved Release Records</h2>
                <p class="section-header__subtitle">Manually reviewed listings with documented source &amp; rights notes. Always verify before opening external clients.</p>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;">${releasesHtml}</div>
          </section>

          ${(game.screenshots || []).length ? `
          <section class="panel mb-6">
            <h2>Screenshots</h2>
            <div class="screenshot-grid">
              ${game.screenshots.map((s) => `<button type="button" class="screenshot-btn" data-lightbox="${escapeHtml(s.image_url)}" data-caption="${escapeHtml(s.caption || "")}"><img src="${escapeHtml(s.image_url)}" alt="${escapeHtml(s.caption || game.title)}" loading="lazy" /></button>`).join("")}
            </div>
          </section>` : ""}

          <section class="panel mb-6">
            <h2>System Requirements</h2>
            <div class="grid-2">
              <div class="panel panel--elevated">
                <h4 class="mb-3">Minimum</h4>
                <dl class="meta-list">
                  <div class="meta-list__row"><dt>OS</dt><dd>${escapeHtml(reqMin.os || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Processor</dt><dd>${escapeHtml(reqMin.processor || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Memory</dt><dd>${escapeHtml(reqMin.memory || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Graphics</dt><dd>${escapeHtml(reqMin.graphics || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Storage</dt><dd>${escapeHtml(reqMin.storage || "Not listed")}</dd></div>
                </dl>
              </div>
              <div class="panel panel--elevated">
                <h4 class="mb-3">Recommended</h4>
                <dl class="meta-list">
                  <div class="meta-list__row"><dt>OS</dt><dd>${escapeHtml(reqRec.os || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Processor</dt><dd>${escapeHtml(reqRec.processor || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Memory</dt><dd>${escapeHtml(reqRec.memory || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Graphics</dt><dd>${escapeHtml(reqRec.graphics || "Not listed")}</dd></div>
                  <div class="meta-list__row"><dt>Storage</dt><dd>${escapeHtml(reqRec.storage || "Not listed")}</dd></div>
                </dl>
              </div>
            </div>
          </section>

          <section class="panel">
            <h2>Community Reviews</h2>
            ${user ? `
              <form id="review-form" class="panel panel--elevated mb-6">
                <h4 class="mb-3">Write or Update Your Review</h4>
                <div class="grid-2">
                  <div class="form-group">
                    <label class="form-label" for="review-rating">Rating</label>
                    <select id="review-rating" class="select" required>
                      <option value="5">5 — Excellent</option>
                      <option value="4">4 — Good</option>
                      <option value="3">3 — Solid</option>
                      <option value="2">2 — Rough</option>
                      <option value="1">1 — Poor</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="review-title">Title (optional)</label>
                    <input id="review-title" class="input" maxlength="100" placeholder="Short headline" />
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label" for="review-body">Review</label>
                  <textarea id="review-body" class="textarea" required minlength="10" maxlength="2000" placeholder="Share honest thoughts about this catalogue entry..."></textarea>
                </div>
                <button type="submit" class="btn btn--primary">Submit Review</button>
              </form>` : `<div class="notice mb-6"><a href="/pages/auth.html?mode=login">Sign in</a> to write a review, save favorites, or track this game in your collection.</div>`}
            <div id="reviews-list">${reviewsHtml}</div>
          </section>
        </div>

        <aside>
          <div class="panel mb-6">
            <h3 class="mb-4">Catalogue Record</h3>
            <dl class="meta-list">
              <div class="meta-list__row"><dt>Developer</dt><dd>${escapeHtml(game.developer)}</dd></div>
              <div class="meta-list__row"><dt>Publisher</dt><dd>${escapeHtml(game.publisher)}</dd></div>
              <div class="meta-list__row"><dt>Release Date</dt><dd>${escapeHtml(formatDate(game.release_date))}</dd></div>
              <div class="meta-list__row"><dt>Platforms</dt><dd>${escapeHtml((game.platforms || []).join(", "))}</dd></div>
              <div class="meta-list__row"><dt>Approved Listings</dt><dd>${(game.releases || []).length}</dd></div>
              ${isSafeUrl(game.official_website_url) ? `<div class="meta-list__row"><dt>Official Site</dt><dd><a href="${escapeHtml(game.official_website_url)}" target="_blank" rel="noopener noreferrer">Visit Site</a></dd></div>` : ""}
            </dl>
            ${(game.tags || []).length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:16px;">${game.tags.map((t) => `<span class="badge">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
          </div>
        </aside>
      </div>

      ${(game.related_games || []).length ? `
      <section class="container section">
        <div class="section-header"><div><h2>Related Games</h2><p class="section-header__subtitle">Matched by shared categories and genres.</p></div></div>
        <div class="grid-games">${game.related_games.map(renderGameCard).join("")}</div>
      </section>` : ""}
    `;

    // Bind Copy Magnet buttons
    host.querySelectorAll("[data-copy-magnet]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ok = await copyToClipboard(btn.dataset.copyMagnet);
        toast(ok ? "Magnet URI copied to clipboard." : "Could not copy automatically. Please copy manually.", ok ? "success" : "warning");
      });
    });

    // Bind Favorite toggle
    let favState = isFav;
    const favBtn = document.getElementById("fav-toggle-btn");
    favBtn?.addEventListener("click", async () => {
      if (!user) { toast("Please sign in to save favorites.", "info"); window.location.href = "/pages/auth.html?mode=login"; return; }
      try {
        if (favState) { await api.del(`/favorites/${game.id}`); favState = false; favBtn.textContent = "Add to Favorites"; favBtn.className = "btn btn--primary"; toast("Removed from favorites.", "info"); }
        else { await api.post("/favorites", { game_id: game.id }); favState = true; favBtn.textContent = "Saved to Favorites"; favBtn.className = "btn btn--success"; toast("Saved to favorites.", "success"); }
      } catch (err) { toast(err.message, "error"); }
    });

    // Bind Collection shelf
    document.getElementById("collection-select")?.addEventListener("change", async (e) => {
      const val = e.target.value;
      if (!user) { toast("Please sign in to manage your collection.", "info"); e.target.value = ""; return; }
      try {
        if (!val) { await api.del(`/collections/${game.id}`); toast("Removed from collection.", "info"); }
        else { await api.post("/collections", { game_id: game.id, shelf_status: val }); toast(`Added to ${val}.`, "success"); }
      } catch (err) { toast(err.message, "error"); }
    });

    // Bind Review submit
    document.getElementById("review-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api.post("/reviews", {
          game_id: game.id,
          rating: Number(document.getElementById("review-rating").value),
          title: document.getElementById("review-title").value.trim(),
          body: document.getElementById("review-body").value.trim()
        });
        toast("Review saved.", "success");
        loadDetail();
      } catch (err) { toast(err.message, "error"); }
    });

    // Bind Review delete
    host.querySelectorAll("[data-delete-review]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await api.del(`/reviews/${btn.dataset.deleteReview}`);
          toast("Review deleted.", "info");
          loadDetail();
        } catch (err) { toast(err.message, "error"); }
      });
    });

    // Bind Screenshot lightbox
    host.querySelectorAll("[data-lightbox]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bd = document.createElement("div");
        bd.className = "modal-backdrop";
        bd.innerHTML = `<div class="modal modal--wide"><div class="modal__header"><h3 class="modal__title">${escapeHtml(btn.dataset.caption || game.title)}</h3><button type="button" class="btn btn--ghost btn--sm" data-close>Close</button></div><img src="${escapeHtml(btn.dataset.lightbox)}" alt="${escapeHtml(btn.dataset.caption || game.title)}" style="width:100%;border-radius:8px;" /></div>`;
        bd.addEventListener("click", (ev) => { if (ev.target === bd || ev.target.closest("[data-close]")) bd.remove(); });
        document.body.appendChild(bd);
      });
    });
  } catch (err) {
    host.innerHTML = `<div class="container section"><div class="state-box"><h2>Game not found</h2><p>${escapeHtml(err.message)}</p><a href="/pages/library.html" class="btn btn--primary">Back to Library</a></div></div>`;
  }
}

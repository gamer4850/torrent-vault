import { mountLayout, renderGameCard } from "./components.js";
import { api } from "./api.js";
import { escapeHtml, formatDate, toast } from "./utils.js";

const user = await mountLayout();
const root = document.getElementById("dashboard-content");

if (!user) {
  root.innerHTML = `<div class="state-box"><h2>Sign in required</h2><p>Create or sign in to a member account to access favorites, collections, browsing history, and reviews.</p><a href="/pages/auth.html?mode=login" class="btn btn--primary">Sign In</a></div>`;
} else {
  const buttons = document.querySelectorAll("[data-tab]");
  let activeTab = "overview";

  async function renderTab(tab) {
    activeTab = tab;
    buttons.forEach((b) => b.classList.toggle("is-active", b.dataset.tab === tab));
    root.innerHTML = `<div class="panel"><p class="text-muted mb-0">Loading ${escapeHtml(tab)}...</p></div>`;

    try {
      if (tab === "overview") {
        const [favs, cols, hist, revs] = await Promise.all([api.get("/favorites"), api.get("/collections"), api.get("/history"), api.get("/reviews/mine")]);
        root.innerHTML = `
          <h2 class="mb-4">Welcome, ${escapeHtml(user.displayName)}</h2>
          <div class="grid-4 mb-6">
            <div class="stat-card"><div class="stat-card__label">Favorites</div><div class="stat-card__value">${favs.data.length}</div></div>
            <div class="stat-card"><div class="stat-card__label">Collection</div><div class="stat-card__value">${cols.data.length}</div></div>
            <div class="stat-card"><div class="stat-card__label">History Items</div><div class="stat-card__value">${hist.data.length}</div></div>
            <div class="stat-card"><div class="stat-card__label">My Reviews</div><div class="stat-card__value">${revs.data.length}</div></div>
          </div>
          <div class="panel">
            <h3>Recent Favorites</h3>
            ${favs.data.length ? `<div class="grid-games">${favs.data.slice(0, 4).map((f) => renderGameCard(f.game)).join("")}</div>` : `<p class="text-sm mb-0">You have not saved any favorite games yet. <a href="/pages/library.html">Browse the library</a>.</p>`}
          </div>`;
      } else if (tab === "favorites") {
        const res = await api.get("/favorites");
        root.innerHTML = res.data.length
          ? `<h2 class="mb-4">Favorite Games</h2><div class="grid-games">${res.data.map((f) => renderGameCard(f.game)).join("")}</div>`
          : `<div class="state-box"><h3>No favorites yet</h3><p>Save games from any detail page to find them quickly here.</p><a href="/pages/library.html" class="btn btn--primary">Browse Library</a></div>`;
      } else if (tab === "collection") {
        const res = await api.get("/collections");
        root.innerHTML = `<h2 class="mb-4">My Collection</h2>` + (res.data.length
          ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Game</th><th>Shelf</th><th>Updated</th><th>Action</th></tr></thead><tbody>
              ${res.data.map((c) => `<tr><td><a href="/pages/game.html?slug=${encodeURIComponent(c.game.slug)}"><strong>${escapeHtml(c.game.title)}</strong></a></td><td><span class="badge badge--primary">${escapeHtml(c.shelf_status)}</span></td><td>${escapeHtml(formatDate(c.updated_at))}</td><td><button class="btn btn--danger btn--sm" data-remove-col="${escapeHtml(c.game_id)}">Remove</button></td></tr>`).join("")}
            </tbody></table></div>`
          : `<div class="state-box"><h3>Collection is empty</h3><p>Add games to Wishlist, Backlog, Playing, or Completed from their detail page.</p></div>`);
        root.querySelectorAll("[data-remove-col]").forEach((btn) => btn.addEventListener("click", async () => {
          await api.del(`/collections/${btn.dataset.removeCol}`);
          toast("Removed from collection.", "info");
          renderTab("collection");
        }));
      } else if (tab === "history") {
        const res = await api.get("/history");
        root.innerHTML = `<div class="toolbar"><h2 class="mb-0">Browsing History</h2>${res.data.length ? `<button id="clear-history-btn" class="btn btn--danger btn--sm">Clear History</button>` : ""}</div>` +
          (res.data.length ? `<div class="grid-games">${res.data.map((h) => renderGameCard(h.game)).join("")}</div>` : `<div class="state-box"><h3>No browsing history</h3><p>Games you visit while signed in appear here.</p></div>`);
        document.getElementById("clear-history-btn")?.addEventListener("click", async () => {
          await api.del("/history");
          toast("Browsing history cleared.", "info");
          renderTab("history");
        });
      } else if (tab === "reviews") {
        const res = await api.get("/reviews/mine");
        root.innerHTML = `<h2 class="mb-4">My Reviews</h2>` + (res.data.length
          ? res.data.map((r) => `<div class="review-card mb-4"><div class="review-card__header"><div><a href="/pages/game.html?slug=${encodeURIComponent(r.game_slug)}"><strong>${escapeHtml(r.game_title)}</strong></a> <span class="badge badge--primary">&#9733; ${r.rating}/5</span></div><button class="btn btn--danger btn--sm" data-del-rev="${escapeHtml(r.id)}">Delete</button></div>${r.title ? `<h4>${escapeHtml(r.title)}</h4>` : ""}<p class="text-sm mb-0">${escapeHtml(r.body)}</p></div>`).join("")
          : `<div class="state-box"><h3>No reviews yet</h3><p>Share your thoughts on any game page.</p></div>`);
        root.querySelectorAll("[data-del-rev]").forEach((btn) => btn.addEventListener("click", async () => {
          await api.del(`/reviews/${btn.dataset.delRev}`);
          toast("Review deleted.", "info");
          renderTab("reviews");
        }));
      } else if (tab === "profile") {
        const prof = await api.get("/profile");
        const p = prof.data;
        root.innerHTML = `
          <h2 class="mb-4">Profile &amp; Account Settings</h2>
          <form id="profile-form" class="panel" style="max-width:600px;">
            <div class="form-group"><label class="form-label" for="prof-email">Email</label><input id="prof-email" class="input" value="${escapeHtml(p.email)}" disabled /></div>
            <div class="form-group"><label class="form-label" for="prof-name">Display Name</label><input id="prof-name" class="input" required minlength="2" maxlength="60" value="${escapeHtml(p.displayName)}" /></div>
            <div class="form-group"><label class="form-label" for="prof-user">Username</label><input id="prof-user" class="input" maxlength="32" value="${escapeHtml(p.username)}" /></div>
            <div class="form-group"><label class="form-label" for="prof-bio">Bio</label><textarea id="prof-bio" class="textarea" maxlength="400">${escapeHtml(p.bio)}</textarea></div>
            <button type="submit" class="btn btn--primary">Save Profile</button>
          </form>`;
        document.getElementById("profile-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await api.patch("/profile", {
              displayName: document.getElementById("prof-name").value.trim(),
              username: document.getElementById("prof-user").value.trim() || undefined,
              bio: document.getElementById("prof-bio").value.trim()
            });
            toast("Profile updated.", "success");
          } catch (err) { toast(err.message, "error"); }
        });
      }
    } catch (err) {
      root.innerHTML = `<div class="notice notice--danger">${escapeHtml(err.message)}</div>`;
    }
  }

  buttons.forEach((b) => b.addEventListener("click", () => renderTab(b.dataset.tab)));
  renderTab(activeTab);
}

import { mountLayout } from "./components.js";
import { api, notifyCatalogChanged } from "./api.js";
import { confirmDialog, escapeHtml, formatBytes, formatDate, statusBadge, toast } from "./utils.js";

const user = await mountLayout();
const root = document.getElementById("admin-content");

if (!user || user.role !== "admin") {
  root.innerHTML = `<div class="state-box"><h2>Administrator Access Required</h2><p>Please sign in with an administrator account to manage games, categories, distribution references, reports, and audit logs.</p><a href="/pages/auth.html?mode=login" class="btn btn--primary">Sign In</a></div>`;
} else {
  const buttons = document.querySelectorAll("[data-admin-tab]");

  async function renderTab(tab) {
    buttons.forEach((b) => b.classList.toggle("is-active", b.dataset.adminTab === tab));
    root.innerHTML = `<div class="panel"><p class="text-muted mb-0">Loading ${escapeHtml(tab)}...</p></div>`;

    try {
      if (tab === "overview") {
        const res = await api.get("/admin/dashboard");
        const c = res.counts;
        root.innerHTML = `
          <h2 class="mb-4">Admin Overview</h2>
          <div class="grid-4 mb-6">
            <div class="stat-card"><div class="stat-card__label">Published Games</div><div class="stat-card__value">${c.publishedGames}</div></div>
            <div class="stat-card"><div class="stat-card__label">Draft Games</div><div class="stat-card__value">${c.draftGames}</div></div>
            <div class="stat-card"><div class="stat-card__label">Approved References</div><div class="stat-card__value">${c.publishedReleases}</div></div>
            <div class="stat-card"><div class="stat-card__label">Pending Review</div><div class="stat-card__value">${c.pendingReleases}</div></div>
            <div class="stat-card"><div class="stat-card__label">Categories</div><div class="stat-card__value">${c.categories}</div></div>
            <div class="stat-card"><div class="stat-card__label">Users</div><div class="stat-card__value">${c.registeredUsers}</div></div>
            <div class="stat-card"><div class="stat-card__label">Open Reports</div><div class="stat-card__value">${c.openReports}</div></div>
          </div>
          <div class="panel">
            <h3 class="mb-4">Recent Administrative Activity</h3>
            <div class="table-wrap"><table class="data-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Summary</th></tr></thead><tbody>
              ${(res.recentActivity || []).length
                ? (res.recentActivity || []).map((a) => `<tr><td class="text-xs">${escapeHtml(formatDate(a.created_at))}</td><td>${escapeHtml(a.actor_email || "system")}</td><td><span class="badge">${escapeHtml(a.action)}</span></td><td>${escapeHtml(a.summary)}</td></tr>`).join("")
                : `<tr><td colspan="4" class="text-muted">No administrative activity recorded yet.</td></tr>`}
            </tbody></table></div>
          </div>`;
      } else if (tab === "games") {
        const [gamesRes, catsRes] = await Promise.all([api.get("/admin/games"), api.get("/admin/categories")]);
        const games = gamesRes.data || [];
        const cats = catsRes.data || [];

        const renderGameForm = (game = null) => {
          const wrap = document.getElementById("game-form-wrap");
          const selCats = new Set(game?.category_slugs || []);
          const selPlats = new Set(game?.platforms || ["Windows"]);
          const reqMin = game?.system_requirements?.minimum || {};
          const reqRec = game?.system_requirements?.recommended || {};
          const screenshotsText = (game?.screenshots || []).map((s) => `${s.image_url}|${s.caption || ""}`).join("\n");

          wrap.classList.remove("hidden");
          wrap.innerHTML = `
            <form id="game-editor-form" class="panel panel--elevated">
              <h3 class="mb-4">${game ? `Edit Game: ${escapeHtml(game.title)}` : "Create New Game"}</h3>
              <div class="grid-2">
                <div class="form-group"><label class="form-label">Title</label><input name="title" class="input" required value="${escapeHtml(game?.title || "")}" /></div>
                <div class="form-group"><label class="form-label">Slug (optional)</label><input name="slug" class="input" value="${escapeHtml(game?.slug || "")}" placeholder="auto-generated-from-title" /></div>
                <div class="form-group"><label class="form-label">Developer</label><input name="developer" class="input" required value="${escapeHtml(game?.developer || "")}" /></div>
                <div class="form-group"><label class="form-label">Publisher</label><input name="publisher" class="input" required value="${escapeHtml(game?.publisher || "")}" /></div>
                <div class="form-group"><label class="form-label">Release Date</label><input name="release_date" type="date" class="input" value="${escapeHtml(game?.release_date || "")}" /></div>
                <div class="form-group"><label class="form-label">Status</label><select name="status" class="select">
                  <option value="draft" ${game?.status === "draft" ? "selected" : ""}>Draft</option>
                  <option value="published" ${game?.status === "published" ? "selected" : ""}>Published</option>
                  <option value="archived" ${game?.status === "archived" ? "selected" : ""}>Archived</option>
                </select></div>

                <div class="form-group">
                  <label class="form-label">Cover Artwork URL or Upload</label>
                  <input name="cover_image_url" class="input mb-2" value="${escapeHtml(game?.cover_image_url || "")}" placeholder="/assets/images/... or https://..." />
                  <div style="display:flex;gap:10px;align-items:center;">
                    <input type="file" id="cover-file-input" accept="image/jpeg,image/png,image/webp,image/svg+xml" class="input" style="padding:6px;" />
                    <button type="button" id="btn-upload-cover" class="btn btn--secondary btn--sm">Upload Cover</button>
                  </div>
                  <img id="cover-preview" src="${escapeHtml(game?.cover_image_url || "")}" alt="" style="margin-top:8px;max-height:90px;border-radius:6px;${game?.cover_image_url ? "" : "display:none;"}" />
                </div>

                <div class="form-group">
                  <label class="form-label">Hero Banner URL or Upload</label>
                  <input name="hero_image_url" class="input mb-2" value="${escapeHtml(game?.hero_image_url || "")}" placeholder="/assets/images/... or https://..." />
                  <div style="display:flex;gap:10px;align-items:center;">
                    <input type="file" id="hero-file-input" accept="image/jpeg,image/png,image/webp,image/svg+xml" class="input" style="padding:6px;" />
                    <button type="button" id="btn-upload-hero" class="btn btn--secondary btn--sm">Upload Hero</button>
                  </div>
                  <img id="hero-preview" src="${escapeHtml(game?.hero_image_url || "")}" alt="" style="margin-top:8px;max-height:90px;border-radius:6px;${game?.hero_image_url ? "" : "display:none;"}" />
                </div>

                <div class="form-group"><label class="form-label">Official Website URL</label><input name="official_website_url" class="input" value="${escapeHtml(game?.official_website_url || "")}" placeholder="https://..." /></div>
                <div class="form-group"><label class="form-label">Tags (comma-separated)</label><input name="tags" class="input" value="${escapeHtml((game?.tags || []).join(", "))}" placeholder="indie, sci-fi, co-op" /></div>
              </div>
              <div class="form-group">
                <label class="form-label">Platforms</label>
                <div style="display:flex;gap:16px;flex-wrap:wrap;">
                  ${["Windows", "Linux", "macOS"].map((p) => `<label class="checkbox-row"><input type="checkbox" name="platforms" value="${p}" ${selPlats.has(p) ? "checked" : ""} /> ${p}</label>`).join("")}
                  <label class="checkbox-row" style="margin-left:auto;"><input type="checkbox" name="is_featured" ${game?.is_featured ? "checked" : ""} /> Featured on Homepage</label>
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">Genres / Categories</label>
                <div style="display:flex;gap:12px;flex-wrap:wrap;">
                  ${cats.map((c) => `<label class="checkbox-row"><input type="checkbox" name="category_slugs" value="${escapeHtml(c.slug)}" ${selCats.has(c.slug) ? "checked" : ""} /> ${escapeHtml(c.name)}</label>`).join("")}
                </div>
              </div>
              <div class="form-group"><label class="form-label">Short Description</label><input name="short_description" class="input" required minlength="8" value="${escapeHtml(game?.short_description || "")}" /></div>
              <div class="form-group"><label class="form-label">Full Description</label><textarea name="full_description" class="textarea" required minlength="10">${escapeHtml(game?.full_description || "")}</textarea></div>
              <div class="form-group">
                <label class="form-label">Screenshots (one per line: <code>url|caption</code>)</label>
                <textarea name="screenshots" class="textarea mb-2" placeholder="/assets/images/example-hero.svg|Key scene">${escapeHtml(screenshotsText)}</textarea>
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                  <input type="file" id="shot-file-input" accept="image/jpeg,image/png,image/webp,image/svg+xml" class="input" style="max-width:340px;padding:6px;" multiple />
                  <input type="text" id="shot-caption-input" class="input" style="max-width:260px;" placeholder="Optional caption" />
                  <button type="button" id="btn-upload-shot" class="btn btn--secondary btn--sm">Upload Screenshot(s)</button>
                </div>
              </div>
              <div class="grid-2">
                <div class="panel">
                  <h4 class="mb-3">Minimum Requirements</h4>
                  <div class="form-group"><label class="form-label">OS</label><input name="min_os" class="input" value="${escapeHtml(reqMin.os || "")}" /></div>
                  <div class="form-group"><label class="form-label">Processor</label><input name="min_cpu" class="input" value="${escapeHtml(reqMin.processor || "")}" /></div>
                  <div class="form-group"><label class="form-label">Memory</label><input name="min_ram" class="input" value="${escapeHtml(reqMin.memory || "")}" /></div>
                  <div class="form-group"><label class="form-label">Graphics</label><input name="min_gpu" class="input" value="${escapeHtml(reqMin.graphics || "")}" /></div>
                  <div class="form-group mb-0"><label class="form-label">Storage</label><input name="min_storage" class="input" value="${escapeHtml(reqMin.storage || "")}" /></div>
                </div>
                <div class="panel">
                  <h4 class="mb-3">Recommended Requirements</h4>
                  <div class="form-group"><label class="form-label">OS</label><input name="rec_os" class="input" value="${escapeHtml(reqRec.os || "")}" /></div>
                  <div class="form-group"><label class="form-label">Processor</label><input name="rec_cpu" class="input" value="${escapeHtml(reqRec.processor || "")}" /></div>
                  <div class="form-group"><label class="form-label">Memory</label><input name="rec_ram" class="input" value="${escapeHtml(reqRec.memory || "")}" /></div>
                  <div class="form-group"><label class="form-label">Graphics</label><input name="rec_gpu" class="input" value="${escapeHtml(reqRec.graphics || "")}" /></div>
                  <div class="form-group mb-0"><label class="form-label">Storage</label><input name="rec_storage" class="input" value="${escapeHtml(reqRec.storage || "")}" /></div>
                </div>
              </div>
              <div style="display:flex;gap:10px;margin-top:16px;">
                <button type="submit" class="btn btn--primary">${game ? "Save Changes" : "Create Game"}</button>
                <button type="button" id="cancel-game-form" class="btn btn--secondary">Cancel</button>
              </div>
            </form>`;

          wrap.scrollIntoView({ behavior: "smooth", block: "start" });
          const form = document.getElementById("game-editor-form");

          const wireUpload = (btnId, fileInputId, targetInputName, previewId, folder) => {
            document.getElementById(btnId).addEventListener("click", async () => {
              const btn = document.getElementById(btnId);
              const file = document.getElementById(fileInputId).files?.[0];
              if (!file) { toast("Choose an image file first.", "warning"); return; }
              btn.disabled = true;
              btn.textContent = "Uploading...";
              try {
                const uploaded = await api.uploadImage(file, folder);
                form.querySelector(`[name="${targetInputName}"]`).value = uploaded.url;
                const prev = document.getElementById(previewId);
                prev.src = uploaded.url;
                prev.style.display = "block";
                toast(`Uploaded to ${uploaded.storage} storage.`, "success");
              } catch (err) {
                toast(err.message, "error");
              } finally {
                btn.disabled = false;
                btn.textContent = btnId.includes("cover") ? "Upload Cover" : "Upload Hero";
              }
            });
          };
          wireUpload("btn-upload-cover", "cover-file-input", "cover_image_url", "cover-preview", "covers");
          wireUpload("btn-upload-hero", "hero-file-input", "hero_image_url", "hero-preview", "heroes");

          document.getElementById("btn-upload-shot").addEventListener("click", async () => {
            const btn = document.getElementById("btn-upload-shot");
            const files = [...(document.getElementById("shot-file-input").files || [])];
            if (!files.length) { toast("Choose one or more screenshot images first.", "warning"); return; }
            const caption = document.getElementById("shot-caption-input").value.trim();
            btn.disabled = true;
            btn.textContent = "Uploading...";
            try {
              const textarea = form.querySelector('[name="screenshots"]');
              for (const f of files) {
                const uploaded = await api.uploadImage(f, "screenshots");
                const line = `${uploaded.url}|${caption || f.name.replace(/\.[^.]+$/, "")}`;
                textarea.value = textarea.value.trim() ? `${textarea.value.trim()}\n${line}` : line;
              }
              document.getElementById("shot-file-input").value = "";
              document.getElementById("shot-caption-input").value = "";
              toast(`Uploaded ${files.length} screenshot(s).`, "success");
            } catch (err) {
              toast(err.message, "error");
            } finally {
              btn.disabled = false;
              btn.textContent = "Upload Screenshot(s)";
            }
          });

          document.getElementById("cancel-game-form").addEventListener("click", () => wrap.classList.add("hidden"));
          form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(form);
            const platforms = fd.getAll("platforms");
            if (!platforms.length) { toast("Select at least one platform.", "warning"); return; }
            const screenshots = String(fd.get("screenshots") || "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
              const [image_url, ...rest] = line.split("|");
              return { image_url: image_url.trim(), caption: rest.join("|").trim() };
            });

            const payload = {
              title: String(fd.get("title") || "").trim(),
              slug: String(fd.get("slug") || "").trim() || undefined,
              developer: String(fd.get("developer") || "").trim(),
              publisher: String(fd.get("publisher") || "").trim(),
              release_date: String(fd.get("release_date") || "").trim() || null,
              status: String(fd.get("status") || "draft"),
              is_featured: form.querySelector('[name="is_featured"]').checked,
              cover_image_url: String(fd.get("cover_image_url") || "").trim() || null,
              hero_image_url: String(fd.get("hero_image_url") || "").trim() || null,
              official_website_url: String(fd.get("official_website_url") || "").trim() || null,
              platforms,
              category_slugs: fd.getAll("category_slugs"),
              tags: String(fd.get("tags") || "").split(",").map((s) => s.trim()).filter(Boolean),
              short_description: String(fd.get("short_description") || "").trim(),
              full_description: String(fd.get("full_description") || "").trim(),
              screenshots,
              system_requirements: {
                minimum: { os: fd.get("min_os"), processor: fd.get("min_cpu"), memory: fd.get("min_ram"), graphics: fd.get("min_gpu"), storage: fd.get("min_storage") },
                recommended: { os: fd.get("rec_os"), processor: fd.get("rec_cpu"), memory: fd.get("rec_ram"), graphics: fd.get("rec_gpu"), storage: fd.get("rec_storage") }
              }
            };

            try {
              if (game) { await api.patch(`/admin/games/${game.id}`, payload); toast("Game updated.", "success"); }
              else { await api.post("/admin/games", payload); toast("Game created.", "success"); }
              notifyCatalogChanged("game_saved");
              renderTab("games");
            } catch (err) { toast(err.message, "error"); }
          });
        };

        root.innerHTML = `
          <div class="toolbar"><h2 class="mb-0">Manage Games (${games.length})</h2><button type="button" id="btn-new-game" class="btn btn--primary btn--sm">+ Add Game</button></div>
          <div id="game-form-wrap" class="hidden mb-6"></div>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>Title</th><th>Developer</th><th>Status</th><th>Featured</th><th>Actions</th></tr></thead><tbody>
            ${games.map((g) => `
              <tr>
                <td><strong>${escapeHtml(g.title)}</strong><div class="text-xs text-muted">${escapeHtml((g.platforms || []).join(", "))}</div></td>
                <td>${escapeHtml(g.developer)}</td>
                <td>${statusBadge(g.status)}</td>
                <td>${g.is_featured ? "Yes" : "No"}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn--secondary btn--sm" data-edit-game="${escapeHtml(g.id)}">Edit</button>
                  <button class="btn ${g.status === "published" ? "btn--ghost" : "btn--success"} btn--sm" data-toggle-pub="${escapeHtml(g.id)}">${g.status === "published" ? "Unpublish" : "Publish"}</button>
                  <button class="btn btn--danger btn--sm" data-del-game="${escapeHtml(g.id)}" data-title="${escapeHtml(g.title)}">Delete</button>
                </td>
              </tr>`).join("")}
          </tbody></table></div>`;

        document.getElementById("btn-new-game").addEventListener("click", () => renderGameForm(null));
        root.querySelectorAll("[data-edit-game]").forEach((btn) => btn.addEventListener("click", () => {
          const game = games.find((x) => x.id === btn.dataset.editGame);
          if (game) renderGameForm(game);
        }));
        root.querySelectorAll("[data-toggle-pub]").forEach((btn) => btn.addEventListener("click", async () => {
          const g = games.find((x) => x.id === btn.dataset.togglePub);
          if (!g) return;
          const nextStatus = g.status === "published" ? "draft" : "published";
          try {
            await api.patch(`/admin/games/${g.id}`, {
              title: g.title, slug: g.slug, short_description: g.short_description, full_description: g.full_description,
              cover_image_url: g.cover_image_url, hero_image_url: g.hero_image_url, developer: g.developer, publisher: g.publisher,
              release_date: g.release_date, platforms: g.platforms, tags: g.tags, category_slugs: g.category_slugs,
              official_website_url: g.official_website_url, status: nextStatus, is_featured: g.is_featured
            });
            notifyCatalogChanged("game_status");
            toast(`Game moved to ${nextStatus}.`, "success");
            renderTab("games");
          } catch (err) { toast(err.message, "error"); }
        }));
        root.querySelectorAll("[data-del-game]").forEach((btn) => btn.addEventListener("click", async () => {
          const ok = await confirmDialog({ title: "Delete Game", message: `Delete "${btn.dataset.title}" and its linked distribution references & stored artwork?`, confirmText: "Delete", danger: true });
          if (!ok) return;
          try {
            await api.del(`/admin/games/${btn.dataset.delGame}`);
            notifyCatalogChanged("game_deleted");
            toast("Game deleted.", "info");
            renderTab("games");
          } catch (err) { toast(err.message, "error"); }
        }));
      } else if (tab === "categories") {
        const res = await api.get("/admin/categories");
        const cats = res.data || [];

        const renderCategoryForm = (cat = null) => {
          const wrap = document.getElementById("cat-form-wrap");
          wrap.classList.remove("hidden");
          wrap.innerHTML = `
            <form id="cat-form" class="panel panel--elevated">
              <h3 class="mb-3">${cat ? `Edit Category: ${escapeHtml(cat.name)}` : "Add Category"}</h3>
              <div class="grid-2">
                <div class="form-group"><label class="form-label">Name</label><input name="name" class="input" required value="${escapeHtml(cat?.name || "")}" /></div>
                <div class="form-group"><label class="form-label">Slug (optional)</label><input name="slug" class="input" value="${escapeHtml(cat?.slug || "")}" placeholder="auto-generated" /></div>
                <div class="form-group"><label class="form-label">Description</label><input name="description" class="input" value="${escapeHtml(cat?.description || "")}" /></div>
                <div class="form-group"><label class="form-label">Sort Order</label><input name="sort_order" type="number" class="input" value="${cat?.sort_order ?? cats.length + 1}" /></div>
              </div>
              <div class="form-group">
                <label class="checkbox-row"><input type="checkbox" name="is_active" ${cat ? (cat.is_active ? "checked" : "") : "checked"} /> Active in Public Catalogue</label>
              </div>
              <div style="display:flex;gap:10px;">
                <button type="submit" class="btn btn--primary">${cat ? "Save Category" : "Create Category"}</button>
                <button type="button" id="cancel-cat-form" class="btn btn--secondary">Cancel</button>
              </div>
            </form>`;
          document.getElementById("cancel-cat-form").addEventListener("click", () => wrap.classList.add("hidden"));
          document.getElementById("cat-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {
              name: String(fd.get("name") || "").trim(),
              slug: String(fd.get("slug") || "").trim() || undefined,
              description: String(fd.get("description") || "").trim(),
              sort_order: Number(fd.get("sort_order") || 0),
              is_active: e.target.querySelector('[name="is_active"]').checked
            };
            try {
              if (cat) { await api.patch(`/admin/categories/${cat.id}`, payload); toast("Category updated.", "success"); }
              else { await api.post("/admin/categories", payload); toast("Category created.", "success"); }
              notifyCatalogChanged("category_saved");
              renderTab("categories");
            } catch (err) { toast(err.message, "error"); }
          });
        };

        root.innerHTML = `
          <div class="toolbar"><h2 class="mb-0">Categories (${cats.length})</h2><button type="button" id="btn-new-cat" class="btn btn--primary btn--sm">+ Add Category</button></div>
          <div id="cat-form-wrap" class="hidden mb-6"></div>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Slug</th><th>Games</th><th>Active</th><th>Actions</th></tr></thead><tbody>
            ${cats.map((c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td class="text-mono text-xs">${escapeHtml(c.slug)}</td>
                <td>${c.game_count}</td>
                <td>${c.is_active ? "Yes" : "No"}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn--secondary btn--sm" data-edit-cat="${escapeHtml(c.id)}">Edit</button>
                  <button class="btn btn--ghost btn--sm" data-toggle-cat="${escapeHtml(c.id)}">${c.is_active ? "Deactivate" : "Activate"}</button>
                  <button class="btn btn--danger btn--sm" data-del-cat="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}">Delete</button>
                </td>
              </tr>`).join("")}
          </tbody></table></div>`;

        document.getElementById("btn-new-cat").addEventListener("click", () => renderCategoryForm(null));
        root.querySelectorAll("[data-edit-cat]").forEach((btn) => btn.addEventListener("click", () => {
          const cat = cats.find((x) => x.id === btn.dataset.editCat);
          if (cat) renderCategoryForm(cat);
        }));
        root.querySelectorAll("[data-toggle-cat]").forEach((btn) => btn.addEventListener("click", async () => {
          const c = cats.find((x) => x.id === btn.dataset.toggleCat);
          if (!c) return;
          try {
            await api.patch(`/admin/categories/${c.id}`, { name: c.name, slug: c.slug, description: c.description, is_active: !c.is_active, sort_order: c.sort_order });
            notifyCatalogChanged("category_toggle");
            toast(`Category ${!c.is_active ? "activated" : "deactivated"}.`, "info");
            renderTab("categories");
          } catch (err) { toast(err.message, "error"); }
        }));
        root.querySelectorAll("[data-del-cat]").forEach((btn) => btn.addEventListener("click", async () => {
          const ok = await confirmDialog({ title: "Delete Category", message: `Delete category "${btn.dataset.name}"?`, confirmText: "Delete", danger: true });
          if (!ok) return;
          try {
            await api.del(`/admin/categories/${btn.dataset.delCat}`);
            notifyCatalogChanged("category_deleted");
            toast("Category deleted.", "info");
            renderTab("categories");
          } catch (err) { toast(err.message, "error"); }
        }));
      } else if (tab === "releases") {
        const [relRes, gamesRes] = await Promise.all([api.get("/admin/releases"), api.get("/admin/games")]);
        const releases = relRes.data || [];
        const games = gamesRes.data || [];

        const renderReleaseForm = (rel = null) => {
          const wrap = document.getElementById("release-form-wrap");
          wrap.classList.remove("hidden");
          wrap.innerHTML = `
            <form id="release-editor-form" class="panel panel--elevated">
              <h3 class="mb-4">${rel ? `Edit Distribution Reference: ${escapeHtml(rel.display_name)}` : "Add Authorized Distribution Reference (Pending Review)"}</h3>
              <div class="grid-2">
                <div class="form-group"><label class="form-label">Game</label><select name="game_id" class="select">${games.map((g) => `<option value="${escapeHtml(g.id)}" ${rel?.game_id === g.id ? "selected" : ""}>${escapeHtml(g.title)}</option>`).join("")}</select></div>
                <div class="form-group"><label class="form-label">Distribution Type</label><select name="distribution_type" class="select">
                  <option value="magnet" ${rel?.distribution_type === "magnet" ? "selected" : ""}>Magnet URI</option>
                  <option value="authorized_url" ${rel?.distribution_type === "authorized_url" ? "selected" : ""}>Authorized External URL</option>
                  <option value="open_release" ${rel?.distribution_type === "open_release" ? "selected" : ""}>Open-License Release</option>
                  <option value="mirror" ${rel?.distribution_type === "mirror" ? "selected" : ""}>Authorized Mirror</option>
                </select></div>
                <div class="form-group"><label class="form-label">Display Name</label><input name="display_name" class="input" required value="${escapeHtml(rel?.display_name || "")}" /></div>
                <div class="form-group"><label class="form-label">Version</label><input name="version" class="input" value="${escapeHtml(rel?.version || "1.0.0")}" required /></div>
                <div class="form-group"><label class="form-label">Platform</label><select name="platform" class="select">
                  ${["Windows", "Linux", "macOS", "Multi-Platform"].map((p) => `<option ${rel?.platform === p ? "selected" : ""}>${p}</option>`).join("")}
                </select></div>
                <div class="form-group"><label class="form-label">File Size (bytes)</label><input name="file_size_bytes" type="number" class="input" value="${rel?.file_size_bytes ?? 500000000}" required /></div>
                <div class="form-group"><label class="form-label">Language</label><input name="language" class="input" value="${escapeHtml(rel?.language || "English")}" required /></div>
                <div class="form-group"><label class="form-label">Original Source Page URL</label><input name="source_page_url" type="url" class="input" placeholder="https://example.org/release" required value="${escapeHtml(rel?.source_page_url || "")}" /></div>
              </div>
              <div class="form-group"><label class="form-label">Magnet URI (optional if External URL provided)</label><input name="magnet_uri" class="input" placeholder="magnet:?xt=urn:btih:..." value="${escapeHtml(rel?.magnet_uri || "")}" /></div>
              <div class="form-group"><label class="form-label">External Authorized Distribution URL (optional)</label><input name="external_distribution_url" type="url" class="input" placeholder="https://..." value="${escapeHtml(rel?.external_distribution_url || "")}" /></div>
              <div class="form-group"><label class="form-label">Rights / Authorization Notes</label><textarea name="rights_notes" class="textarea" required minlength="10" placeholder="Document open license or written permission...">${escapeHtml(rel?.rights_notes || "")}</textarea></div>
              <div class="form-group"><label class="form-label">Additional Notes (optional)</label><input name="additional_notes" class="input" placeholder="Checksum, mirror note, etc." value="${escapeHtml(rel?.additional_notes || "")}" /></div>
              <div style="display:flex;gap:10px;"><button type="submit" class="btn btn--primary">${rel ? "Save Reference" : "Submit for Review"}</button><button type="button" id="cancel-rel-form" class="btn btn--secondary">Cancel</button></div>
            </form>`;
          document.getElementById("cancel-rel-form").addEventListener("click", () => wrap.classList.add("hidden"));
          document.getElementById("release-editor-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = {
              game_id: fd.get("game_id"),
              distribution_type: fd.get("distribution_type"),
              display_name: fd.get("display_name"),
              version: fd.get("version"),
              platform: fd.get("platform"),
              language: fd.get("language"),
              file_size_bytes: Number(fd.get("file_size_bytes")),
              magnet_uri: String(fd.get("magnet_uri") || "").trim() || null,
              external_distribution_url: String(fd.get("external_distribution_url") || "").trim() || null,
              source_page_url: fd.get("source_page_url"),
              rights_notes: fd.get("rights_notes"),
              additional_notes: String(fd.get("additional_notes") || "").trim(),
              status: rel ? rel.status : "pending_review"
            };
            try {
              if (rel) { await api.patch(`/admin/releases/${rel.id}`, payload); toast("Distribution reference updated.", "success"); }
              else { await api.post("/admin/releases", payload); toast("Distribution reference queued as pending review.", "success"); }
              notifyCatalogChanged("release_saved");
              renderTab("releases");
            } catch (err) { toast(err.message, "error"); }
          });
        };

        root.innerHTML = `
          <div class="toolbar"><h2 class="mb-0">Distribution References &amp; Approvals</h2><button type="button" id="btn-new-release" class="btn btn--primary btn--sm">+ Add Distribution Reference</button></div>
          <div id="release-form-wrap" class="hidden mb-6"></div>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>Reference</th><th>Type</th><th>Game</th><th>Size</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            ${releases.map((r) => `
              <tr>
                <td><strong>${escapeHtml(r.display_name)}</strong><div class="text-xs text-muted">${escapeHtml(r.rights_notes)}</div></td>
                <td><span class="badge">${escapeHtml(r.distribution_type || "magnet")}</span></td>
                <td>${escapeHtml(r.game_title)}</td>
                <td>${escapeHtml(formatBytes(r.file_size_bytes))}</td>
                <td>${statusBadge(r.status)}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn--secondary btn--sm" data-edit-rel="${escapeHtml(r.id)}">Edit</button>
                  ${r.status !== "approved" ? `<button class="btn btn--success btn--sm" data-review-id="${escapeHtml(r.id)}" data-decision="approve">Approve</button>` : `<button class="btn btn--ghost btn--sm" data-review-id="${escapeHtml(r.id)}" data-decision="unpublish">Unpublish</button>`}
                  ${r.status !== "rejected" ? `<button class="btn btn--danger btn--sm" data-review-id="${escapeHtml(r.id)}" data-decision="reject">Reject</button>` : ""}
                  <button class="btn btn--danger btn--sm" data-del-rel="${escapeHtml(r.id)}" data-name="${escapeHtml(r.display_name)}">Delete</button>
                </td>
              </tr>`).join("")}
          </tbody></table></div>`;

        document.getElementById("btn-new-release").addEventListener("click", () => renderReleaseForm(null));
        root.querySelectorAll("[data-edit-rel]").forEach((btn) => btn.addEventListener("click", () => {
          const rel = releases.find((x) => x.id === btn.dataset.editRel);
          if (rel) renderReleaseForm(rel);
        }));
        root.querySelectorAll("[data-review-id]").forEach((btn) => btn.addEventListener("click", async () => {
          try {
            await api.post(`/admin/releases/${btn.dataset.reviewId}/review`, { decision: btn.dataset.decision });
            notifyCatalogChanged("release_review");
            toast(`Listing updated (${btn.dataset.decision}).`, "success");
            renderTab("releases");
          } catch (err) { toast(err.message, "error"); }
        }));
        root.querySelectorAll("[data-del-rel]").forEach((btn) => btn.addEventListener("click", async () => {
          const ok = await confirmDialog({ title: "Delete Distribution Reference", message: `Delete "${btn.dataset.name}"?`, confirmText: "Delete", danger: true });
          if (!ok) return;
          try {
            await api.del(`/admin/releases/${btn.dataset.delRel}`);
            notifyCatalogChanged("release_deleted");
            toast("Distribution reference deleted.", "info");
            renderTab("releases");
          } catch (err) { toast(err.message, "error"); }
        }));
      } else if (tab === "reports") {
        const res = await api.get("/admin/reports");
        root.innerHTML = `<h2 class="mb-4">Reports &amp; Moderation Queue</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Target</th><th>Reason</th><th>Details</th><th>Status</th><th>Action</th></tr></thead><tbody>
          ${res.data.map((r) => `<tr><td><span class="badge">${escapeHtml(r.entity_type)}</span></td><td>${escapeHtml(r.reason.replace(/_/g, " "))}</td><td>${escapeHtml(r.details)}</td><td>${statusBadge(r.status)}</td><td style="white-space:nowrap;">${r.status !== "resolved" ? `<button class="btn btn--success btn--sm" data-resolve-report="${escapeHtml(r.id)}" data-status="resolved">Resolve</button> <button class="btn btn--ghost btn--sm" data-resolve-report="${escapeHtml(r.id)}" data-status="dismissed">Dismiss</button>` : `<span class="text-xs text-muted">Done</span>`}</td></tr>`).join("")}
        </tbody></table></div>`;
        root.querySelectorAll("[data-resolve-report]").forEach((btn) => btn.addEventListener("click", async () => {
          try {
            await api.patch(`/admin/reports/${btn.dataset.resolveReport}`, { status: btn.dataset.status });
            toast(`Report marked ${btn.dataset.status}.`, "success");
            renderTab("reports");
          } catch (err) { toast(err.message, "error"); }
        }));
      } else if (tab === "users") {
        const res = await api.get("/admin/users");
        root.innerHTML = `<h2 class="mb-4">Registered Users</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>
          ${res.data.map((u) => `<tr><td>${escapeHtml(u.displayName)}</td><td>${escapeHtml(u.email)}</td><td><span class="badge badge--primary">${escapeHtml(u.role)}</span></td><td>${statusBadge(u.accountStatus)}</td><td>${u.id !== user.id ? `<button class="btn btn--secondary btn--sm" data-toggle-user="${escapeHtml(u.id)}" data-next-status="${u.accountStatus === "active" ? "suspended" : "active"}">${u.accountStatus === "active" ? "Suspend" : "Restore"}</button>` : `<span class="text-xs text-muted">You</span>`}</td></tr>`).join("")}
        </tbody></table></div>`;
        root.querySelectorAll("[data-toggle-user]").forEach((btn) => btn.addEventListener("click", async () => {
          try {
            await api.patch(`/admin/users/${btn.dataset.toggleUser}`, { account_status: btn.dataset.nextStatus });
            toast("Account status updated.", "success");
            renderTab("users");
          } catch (err) { toast(err.message, "error"); }
        }));
      } else if (tab === "audit") {
        const res = await api.get("/admin/audit-logs");
        root.innerHTML = `<h2 class="mb-4">Audit Logs</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Summary</th></tr></thead><tbody>
          ${res.data.map((a) => `<tr><td class="text-xs">${escapeHtml(formatDate(a.created_at))}</td><td>${escapeHtml(a.actor_email || "system")}</td><td><span class="badge">${escapeHtml(a.action)}</span></td><td>${escapeHtml(a.summary)}</td></tr>`).join("")}
        </tbody></table></div>`;
      }
    } catch (err) {
      root.innerHTML = `<div class="notice notice--danger">${escapeHtml(err.message)}</div>`;
    }
  }

  buttons.forEach((b) => b.addEventListener("click", () => renderTab(b.dataset.adminTab)));
  renderTab("overview");
}

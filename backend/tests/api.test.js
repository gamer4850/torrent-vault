import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";

let server;
let baseUrl;

async function req(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe("TORRENT VAULT API Integration Tests", () => {
  let memberToken;
  let adminToken;
  let createdGameId;
  let createdReleaseId;
  let createdReportId;

  it("GET /api/health returns ok", async () => {
    const { status, body } = await req("/api/health");
    assert.equal(status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.dataMode, "local");
  });

  it("GET /api/games returns paginated published catalogue", async () => {
    const { status, body } = await req("/api/games?limit=4&page=1");
    assert.equal(status, 200);
    assert.equal(body.data.length, 4);
    assert.ok(body.pagination.total >= 12);
    assert.ok(body.data.every((g) => g.status === "published"));
  });

  it("GET /api/games filters by genre and search", async () => {
    const { status, body } = await req("/api/games?genre=racing&q=aether");
    assert.equal(status, 200);
    assert.ok(body.data.some((g) => g.slug === "aether-drift"));
  });

  it("Protected routes reject unauthenticated requests", async () => {
    const fav = await req("/api/favorites");
    assert.equal(fav.status, 401);
    const admin = await req("/api/admin/dashboard");
    assert.equal(admin.status, 401);
  });

  it("Member can register, log in, favorite, and is rejected from admin routes", async () => {
    const email = `tester_${Date.now()}@example.org`;
    const reg = await req("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ displayName: "QA Tester", email, password: "TestPassword!123" })
    });
    assert.equal(reg.status, 201);
    memberToken = reg.body.accessToken;
    assert.ok(memberToken);

    const adminAttempt = await req("/api/admin/dashboard", {
      headers: { Authorization: `Bearer ${memberToken}` }
    });
    assert.equal(adminAttempt.status, 403);

    const games = await req("/api/games?limit=1");
    const gameId = games.body.data[0].id;
    const addFav = await req("/api/favorites", {
      method: "POST",
      headers: { Authorization: `Bearer ${memberToken}` },
      body: JSON.stringify({ game_id: gameId })
    });
    assert.equal(addFav.status, 201);
  });

  it("Admin logs in and completes game -> draft release -> private check -> approve -> public check", async () => {
    const login = await req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: env.localAdminEmail, password: env.localAdminPassword })
    });
    assert.equal(login.status, 200);
    adminToken = login.body.accessToken;

    const badRelease = await req("/api/admin/releases", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        game_id: "invalid",
        display_name: "Bad URI",
        version: "1.0.0",
        platform: "Windows",
        language: "English",
        file_size_bytes: 1000,
        magnet_uri: "http://not-a-magnet",
        source_page_url: "https://example.org",
        rights_notes: "Valid length note for validation test."
      })
    });
    assert.equal(badRelease.status, 400);

    const gameSlug = `qa-game-${Date.now()}`;
    const createGame = await req("/api/admin/games", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: "QA Verification Game",
        slug: gameSlug,
        short_description: "Automated integration test game record.",
        full_description: "Created during automated API testing to verify CRUD and release approval flow.",
        developer: "QA Studio",
        publisher: "QA Pub",
        platforms: ["Windows"],
        category_slugs: ["indie"],
        status: "published"
      })
    });
    assert.equal(createGame.status, 201);
    createdGameId = createGame.body.data.id;

    const createRel = await req("/api/admin/releases", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        game_id: createdGameId,
        display_name: "QA Open Build v1.0",
        version: "1.0.0",
        platform: "Windows",
        language: "English",
        file_size_bytes: 512000000,
        magnet_uri: "magnet:?xt=urn:btih:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&dn=QA-Open-Build",
        source_page_url: "https://example.org/qa-build",
        rights_notes: "Synthetic open-license test record for automated verification.",
        status: "pending_review"
      })
    });
    assert.equal(createRel.status, 201);
    createdReleaseId = createRel.body.data.id;

    // Must remain hidden publicly before approval
    const beforeApprove = await req(`/api/releases/${createdReleaseId}`);
    assert.equal(beforeApprove.status, 404);

    // Approve release
    const approve = await req(`/api/admin/releases/${createdReleaseId}/review`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision: "approve" })
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.body.data.status, "approved");

    // Now visible publicly
    const afterApprove = await req(`/api/releases/${createdReleaseId}`);
    assert.equal(afterApprove.status, 200);
    assert.equal(afterApprove.body.data.id, createdReleaseId);

    // Public report submission & admin resolution
    const report = await req("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        entity_type: "release",
        entity_id: createdReleaseId,
        reason: "broken_link",
        details: "Automated test report verifying moderation workflow."
      })
    });
    assert.equal(report.status, 201);
    createdReportId = report.body.data.id;

    const resolve = await req(`/api/admin/reports/${createdReportId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: "resolved", admin_notes: "Verified in QA test." })
    });
    assert.equal(resolve.status, 200);
    assert.equal(resolve.body.data.status, "resolved");

    // Cleanup test game (also removes linked release)
    const del = await req(`/api/admin/games/${createdGameId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(del.status, 200);
  });
});

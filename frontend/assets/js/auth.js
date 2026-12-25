// TORRENT VAULT — Auth Session State
import { api, getStoredToken, setStoredToken } from "./api.js";

let currentUser = null;
let loaded = false;

export async function loadSession(force = false) {
  if (loaded && !force) return currentUser;
  loaded = true;
  if (!getStoredToken()) {
    currentUser = null;
    return null;
  }
  try {
    const res = await api.get("/auth/me");
    currentUser = res.user || null;
  } catch {
    setStoredToken("");
    currentUser = null;
  }
  return currentUser;
}

export function getUser() { return currentUser; }

export async function login(email, password) {
  const res = await api.post("/auth/login", { email, password });
  setStoredToken(res.accessToken);
  currentUser = res.user;
  loaded = true;
  return res;
}

export async function register(displayName, email, password) {
  const res = await api.post("/auth/register", { displayName, email, password });
  if (res.accessToken) {
    setStoredToken(res.accessToken);
    currentUser = res.user;
    loaded = true;
  }
  return res;
}

export async function logout() {
  try { await api.post("/auth/logout"); } catch { /* ignore */ }
  setStoredToken("");
  currentUser = null;
  loaded = true;
}

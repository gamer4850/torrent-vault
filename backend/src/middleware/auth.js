import { createClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";
import { AppError, verifyLocalToken } from "../utils/security.js";
import { getDb } from "../services/localStore.js";

let supabaseAdmin = null;
export function getSupabaseAdmin() {
  if (env.dataMode !== "supabase") return null;
  if (!supabaseAdmin) {
    supabaseAdmin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  }
  return supabaseAdmin;
}

function extractBearer(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() || null : null;
}

async function resolveUserFromToken(token) {
  if (!token) return null;
  if (env.dataMode === "supabase") {
    const client = getSupabaseAdmin();
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) return null;
    const { data: roleRow } = await client.from("admin_roles").select("role").eq("user_id", data.user.id).maybeSingle();
    const { data: profileRow } = await client.from("profiles").select("display_name, username, account_status, avatar_url, bio").eq("id", data.user.id).maybeSingle();
    return {
      id: data.user.id,
      email: data.user.email,
      display_name: profileRow?.display_name || data.user.email,
      username: profileRow?.username || "",
      avatar_url: profileRow?.avatar_url || null,
      bio: profileRow?.bio || "",
      role: roleRow?.role || "user",
      account_status: profileRow?.account_status || "active",
      email_verified: Boolean(data.user.email_confirmed_at)
    };
  }
  const payload = verifyLocalToken(token);
  if (!payload?.sub) return null;
  return getDb().users.find((u) => u.id === payload.sub) || null;
}

export async function authenticateOptional(req, _res, next) {
  try {
    const token = extractBearer(req);
    req.user = token ? await resolveUserFromToken(token) : null;
    next();
  } catch {
    req.user = null;
    next();
  }
}

export async function requireAuth(req, _res, next) {
  try {
    const token = extractBearer(req);
    if (!token) return next(new AppError(401, "UNAUTHENTICATED", "Authentication is required."));
    const user = await resolveUserFromToken(token);
    if (!user) return next(new AppError(401, "INVALID_TOKEN", "Session is invalid or expired."));
    if (user.account_status === "suspended") return next(new AppError(403, "ACCOUNT_SUSPENDED", "This account is currently suspended."));
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdmin(req, res, next) {
  return requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.user?.role !== "admin") return next(new AppError(403, "FORBIDDEN", "Administrator access is required."));
    next();
  });
}

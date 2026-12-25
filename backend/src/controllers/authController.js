import crypto from "node:crypto";
import { env } from "../config/env.js";
import { getDb, saveDb, logAudit } from "../services/localStore.js";
import { getSupabaseAdmin } from "../middleware/auth.js";
import { AppError, hashPassword, verifyPassword, signLocalToken, sanitizeUser } from "../utils/security.js";

export async function register(req, res, next) {
  try {
    const { email, password, displayName } = req.validatedBody;
    const normalizedEmail = email.toLowerCase();
    if (env.dataMode === "supabase") {
      const client = getSupabaseAdmin();
      const { data, error } = await client.auth.signUp({ email: normalizedEmail, password, options: { data: { display_name: displayName } } });
      if (error) return next(new AppError(400, "AUTH_ERROR", error.message));
      return res.status(201).json({ user: { id: data.user?.id, email: normalizedEmail, displayName, role: "user", emailVerified: Boolean(data.user?.email_confirmed_at) }, accessToken: data.session?.access_token || null, requiresEmailVerification: !data.session });
    }
    const db = getDb();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) return next(new AppError(409, "EMAIL_EXISTS", "An account with this email already exists."));
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomUUID(), email: normalizedEmail, password_hash: hashPassword(password),
      username: normalizedEmail.split("@")[0].replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) + "_" + Math.floor(Math.random() * 900 + 100),
      display_name: displayName, avatar_url: null, bio: "", role: "user", account_status: "active", email_verified: false, created_at: now, updated_at: now
    };
    db.users.push(user);
    saveDb();
    logAudit(user, "auth.register", "user", user.id, `Registered local account ${user.email}.`);
    res.status(201).json({ user: sanitizeUser(user), accessToken: signLocalToken({ sub: user.id, role: user.role }), requiresEmailVerification: false });
  } catch (err) { next(err); }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;
    const normalizedEmail = email.toLowerCase();
    if (env.dataMode === "supabase") {
      const client = getSupabaseAdmin();
      const { data, error } = await client.auth.signInWithPassword({ email: normalizedEmail, password });
      if (error || !data?.session) return next(new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password."));
      const { data: roleRow } = await client.from("admin_roles").select("role").eq("user_id", data.user.id).maybeSingle();
      const { data: profileRow } = await client.from("profiles").select("display_name, username, account_status").eq("id", data.user.id).maybeSingle();
      return res.json({ user: { id: data.user.id, email: data.user.email, displayName: profileRow?.display_name || data.user.email, username: profileRow?.username || "", role: roleRow?.role || "user", accountStatus: profileRow?.account_status || "active", emailVerified: Boolean(data.user.email_confirmed_at) }, accessToken: data.session.access_token });
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user || !verifyPassword(password, user.password_hash)) return next(new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password."));
    if (user.account_status === "suspended") return next(new AppError(403, "ACCOUNT_SUSPENDED", "This account has been suspended."));
    res.json({ user: sanitizeUser(user), accessToken: signLocalToken({ sub: user.id, role: user.role }) });
  } catch (err) { next(err); }
}

export async function logout(_req, res) { res.json({ ok: true, message: "Signed out." }); }
export async function me(req, res) { res.json({ user: sanitizeUser(req.user), dataMode: env.dataMode }); }

export async function forgotPassword(req, res, next) {
  try {
    const normalizedEmail = req.validatedBody.email.toLowerCase();
    if (env.dataMode === "supabase") {
      await getSupabaseAdmin().auth.resetPasswordForEmail(normalizedEmail, { redirectTo: `${env.frontendOrigin}/pages/auth.html?mode=reset` });
      return res.json({ ok: true, message: "If an account exists, a password reset link has been sent." });
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    let devResetToken;
    if (user) {
      devResetToken = crypto.randomBytes(16).toString("hex");
      db.reset_tokens.push({ token: devResetToken, user_id: user.id, expires_at: Date.now() + 30 * 60 * 1000 });
      saveDb();
    }
    res.json({ ok: true, message: "If an account exists for that email, reset instructions are prepared.", ...(env.isProd || !devResetToken ? {} : { devResetToken }) });
  } catch (err) { next(err); }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.validatedBody;
    if (env.dataMode === "supabase") return next(new AppError(400, "USE_SUPABASE_LINK", "Use the recovery link from your email."));
    const db = getDb();
    const idx = db.reset_tokens.findIndex((t) => t.token === token && t.expires_at > Date.now());
    if (idx === -1) return next(new AppError(400, "INVALID_RESET_TOKEN", "Reset token is invalid or expired."));
    const user = db.users.find((u) => u.id === db.reset_tokens[idx].user_id);
    if (!user) return next(new AppError(404, "USER_NOT_FOUND", "Account not found."));
    user.password_hash = hashPassword(password);
    user.updated_at = new Date().toISOString();
    db.reset_tokens.splice(idx, 1);
    saveDb();
    res.json({ ok: true, message: "Password updated. You may now sign in." });
  } catch (err) { next(err); }
}

export async function verifyEmail(req, res, next) {
  try {
    if (!req.user) return next(new AppError(401, "UNAUTHENTICATED", "Sign in required."));
    if (env.dataMode === "local") {
      const db = getDb();
      const user = db.users.find((u) => u.id === req.user.id);
      if (user) { user.email_verified = true; user.updated_at = new Date().toISOString(); saveDb(); }
      return res.json({ ok: true, message: "Email marked verified in local dev mode." });
    }
    res.json({ ok: true, message: "Email verification is handled by Supabase Auth links." });
  } catch (err) { next(err); }
}

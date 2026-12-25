import dotenv from "dotenv";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();

const hasSupabase = Boolean(
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_SERVICE_ROLE_KEY &&
  !process.env.SUPABASE_URL.includes("your-project-ref")
);

const requestedMode = (process.env.DATA_MODE || "").toLowerCase();
const dataMode = requestedMode === "supabase"
  ? "supabase"
  : requestedMode === "local"
    ? "local"
    : hasSupabase ? "supabase" : "local";

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT || 3000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || "http://localhost:3000",
  dataMode,
  localJwtSecret: process.env.LOCAL_JWT_SECRET || crypto.randomBytes(48).toString("hex"),
  localAdminEmail: process.env.LOCAL_ADMIN_EMAIL || "admin@torrentvault.local",
  localAdminPassword: process.env.LOCAL_ADMIN_PASSWORD || "ChangeMeAdmin!2026",
  supabaseUrl: process.env.SUPABASE_URL || "https://tgndlueykaysuarachfs.supabase.co",
  supabaseProjectRef: process.env.SUPABASE_PROJECT_REF || "tgndlueykaysuarachfs",
  supabaseAnonKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 400),
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 40),
  searchRateLimitMax: Number(process.env.SEARCH_RATE_LIMIT_MAX || 180)
};

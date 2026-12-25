import { z } from "zod";
import { isSafeHttpUrl, isValidMagnetUri } from "../utils/security.js";

const safeUrl = z.string().trim().max(500).refine(isSafeHttpUrl, "Must be an http(s) URL or local /assets/ path");
const optionalSafeUrl = z.union([safeUrl, z.literal(""), z.null()]).optional().transform((v) => v || null);

export const registerSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  displayName: z.string().trim().min(2).max(60)
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128)
});

export const forgotPasswordSchema = z.object({ email: z.string().trim().email().max(180) });
export const resetPasswordSchema = z.object({
  token: z.string().trim().min(8).max(200),
  password: z.string().min(8).max(128)
});

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(60).optional(),
  username: z.string().trim().regex(/^[a-zA-Z0-9_-]{3,32}$/, "Username must be 3-32 letters, numbers, _ or -").optional(),
  bio: z.string().trim().max(400).optional(),
  avatarUrl: optionalSafeUrl
});

export const requirementsTierSchema = z.object({
  os: z.string().trim().max(160).optional().default(""),
  processor: z.string().trim().max(160).optional().default(""),
  memory: z.string().trim().max(100).optional().default(""),
  graphics: z.string().trim().max(160).optional().default(""),
  storage: z.string().trim().max(100).optional().default(""),
  additional_notes: z.string().trim().max(260).optional().default("")
});

export const gameSchema = z.object({
  title: z.string().trim().min(2).max(140),
  slug: z.string().trim().min(2).max(100).optional(),
  short_description: z.string().trim().min(8).max(320),
  full_description: z.string().trim().min(10).max(5000),
  cover_image_url: optionalSafeUrl,
  hero_image_url: optionalSafeUrl,
  developer: z.string().trim().min(1).max(120),
  publisher: z.string().trim().min(1).max(120),
  release_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  platforms: z.array(z.enum(["Windows", "Linux", "macOS"])).min(1).default(["Windows"]),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional().default([]),
  category_slugs: z.array(z.string().trim().min(1).max(80)).max(8).optional().default([]),
  official_website_url: optionalSafeUrl,
  trailer_url: optionalSafeUrl,
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  is_featured: z.boolean().optional().default(false),
  screenshots: z.array(z.object({ image_url: safeUrl, caption: z.string().trim().max(160).optional().default("") })).max(12).optional(),
  system_requirements: z.object({ minimum: requirementsTierSchema.optional(), recommended: requirementsTierSchema.optional() }).optional()
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional().default(""),
  artwork_url: optionalSafeUrl,
  is_active: z.boolean().optional().default(true),
  sort_order: z.number().int().min(0).max(999).optional().default(0)
});

export const releaseSchema = z.object({
  game_id: z.string().trim().min(1),
  display_name: z.string().trim().min(3).max(140),
  distribution_type: z.enum(["magnet", "authorized_url", "open_release", "mirror"]).default("magnet"),
  version: z.string().trim().min(1).max(40).default("1.0.0"),
  platform: z.enum(["Windows", "Linux", "macOS", "Multi-Platform"]).default("Windows"),
  language: z.string().trim().min(2).max(60).default("English"),
  file_size_bytes: z.number().int().min(0).max(500_000_000_000),
  release_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  magnet_uri: z.union([
    z.string().trim().refine(isValidMagnetUri, "Must be a valid BitTorrent magnet:?xt=urn:btih:... URI"),
    z.literal(""),
    z.null()
  ]).optional().transform((v) => v || null),
  external_distribution_url: optionalSafeUrl,
  torrent_file_url: optionalSafeUrl,
  source_page_url: safeUrl.refine((v) => v.length > 0, "Original source page URL is required"),
  rights_notes: z.string().trim().min(10, "Document authorization or open-license basis (min 10 chars)").max(1500),
  additional_notes: z.string().trim().max(1000).optional().default(""),
  evidence_notes: z.string().trim().max(1000).optional().default(""),
  status: z.enum(["draft", "pending_review", "approved", "rejected", "unpublished"]).optional().default("draft")
}).refine((data) => Boolean(data.magnet_uri || data.external_distribution_url), {
  message: "Provide either a valid Magnet URI or an authorized External Distribution URL.",
  path: ["magnet_uri"]
});

export const releaseReviewSchema = z.object({
  decision: z.enum(["pending_review", "approve", "reject", "unpublish"]),
  rejection_reason: z.string().trim().max(500).optional().default("")
});

export const reviewSchema = z.object({
  game_id: z.string().trim().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional().default(""),
  body: z.string().trim().min(10, "Review must be at least 10 characters").max(2000)
});

export const collectionSchema = z.object({
  game_id: z.string().trim().min(1),
  shelf_status: z.enum(["backlog", "playing", "completed", "wishlist"]).default("backlog"),
  personal_notes: z.string().trim().max(500).optional().default("")
});

export const reportSchema = z.object({
  entity_type: z.enum(["game", "release", "review"]),
  entity_id: z.string().trim().min(1),
  reason: z.enum(["broken_link", "copyright_rights", "unsafe_suspicious", "incorrect_attribution", "harassment_spam", "other"]),
  details: z.string().trim().min(10, "Please describe the issue (min 10 chars)").max(1500),
  reporter_email: z.union([z.string().trim().email().max(180), z.literal("")]).optional().default("")
});

export const reportResolveSchema = z.object({
  status: z.enum(["open", "in_review", "resolved", "dismissed"]),
  admin_notes: z.string().trim().max(1000).optional().default("")
});

export const adminUserUpdateSchema = z.object({
  role: z.enum(["user", "moderator", "admin"]).optional(),
  account_status: z.enum(["active", "suspended"]).optional()
});

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(2000)
});

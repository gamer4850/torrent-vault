import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { authenticateOptional, requireAuth, requireAdmin } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import * as schemas from "../validators/schemas.js";
import * as authCtrl from "../controllers/authController.js";
import * as catalogCtrl from "../controllers/catalogController.js";
import * as userCtrl from "../controllers/userController.js";
import * as adminCtrl from "../controllers/adminController.js";

const router = Router();

const authLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many authentication requests. Please wait a bit." } }
});

const searchLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.searchRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many catalogue requests. Please slow down." } }
});

// Prevent stale catalogue/admin caching
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

// Health
router.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "torrent-vault-api",
    dataMode: env.dataMode,
    timestamp: new Date().toISOString()
  });
});

// Auth
router.post("/auth/register", authLimiter, validateBody(schemas.registerSchema), authCtrl.register);
router.post("/auth/login", authLimiter, validateBody(schemas.loginSchema), authCtrl.login);
router.post("/auth/logout", authCtrl.logout);
router.get("/auth/me", requireAuth, authCtrl.me);
router.post("/auth/forgot-password", authLimiter, validateBody(schemas.forgotPasswordSchema), authCtrl.forgotPassword);
router.post("/auth/reset-password", authLimiter, validateBody(schemas.resetPasswordSchema), authCtrl.resetPassword);
router.post("/auth/verify-email", requireAuth, authCtrl.verifyEmail);

// Public catalogue
router.get("/games", searchLimiter, catalogCtrl.listGames);
router.get("/games/:slug", authenticateOptional, catalogCtrl.getGameBySlug);
router.get("/categories", catalogCtrl.listCategories);
router.get("/categories/:slug", catalogCtrl.getCategoryBySlug);
router.get("/releases", catalogCtrl.listApprovedReleases);
router.get("/releases/:id", catalogCtrl.getApprovedReleaseById);

// Public submissions
router.post("/reports", authenticateOptional, authLimiter, validateBody(schemas.reportSchema), userCtrl.submitReport);
router.post("/contact", authLimiter, validateBody(schemas.contactSchema), userCtrl.submitContact);

// Authenticated user routes
router.get("/profile", requireAuth, userCtrl.getProfile);
router.patch("/profile", requireAuth, validateBody(schemas.profileUpdateSchema), userCtrl.updateProfile);

router.get("/favorites", requireAuth, userCtrl.listFavorites);
router.post("/favorites", requireAuth, userCtrl.addFavorite);
router.delete("/favorites/:gameId", requireAuth, userCtrl.removeFavorite);

router.get("/collections", requireAuth, userCtrl.listCollections);
router.post("/collections", requireAuth, validateBody(schemas.collectionSchema), userCtrl.upsertCollection);
router.delete("/collections/:gameId", requireAuth, userCtrl.removeCollection);

router.get("/history", requireAuth, userCtrl.listHistory);
router.post("/history", requireAuth, userCtrl.recordHistory);
router.delete("/history", requireAuth, userCtrl.clearHistory);

router.get("/reviews/mine", requireAuth, userCtrl.listMyReviews);
router.post("/reviews", requireAuth, validateBody(schemas.reviewSchema), userCtrl.createReview);
router.delete("/reviews/:id", requireAuth, userCtrl.deleteReview);

// Admin routes (strictly protected)
router.get("/admin/dashboard", requireAdmin, adminCtrl.getDashboard);

router.post("/admin/uploads", requireAdmin, express.json({ limit: "8mb" }), adminCtrl.adminUploadArtwork);

router.get("/admin/games", requireAdmin, adminCtrl.adminListGames);
router.post("/admin/games", requireAdmin, validateBody(schemas.gameSchema), adminCtrl.adminCreateGame);
router.patch("/admin/games/:id", requireAdmin, validateBody(schemas.gameSchema), adminCtrl.adminUpdateGame);
router.delete("/admin/games/:id", requireAdmin, adminCtrl.adminDeleteGame);

router.get("/admin/categories", requireAdmin, adminCtrl.adminListCategories);
router.post("/admin/categories", requireAdmin, validateBody(schemas.categorySchema), adminCtrl.adminCreateCategory);
router.patch("/admin/categories/:id", requireAdmin, validateBody(schemas.categorySchema), adminCtrl.adminUpdateCategory);
router.delete("/admin/categories/:id", requireAdmin, adminCtrl.adminDeleteCategory);

router.get("/admin/releases", requireAdmin, adminCtrl.adminListReleases);
router.post("/admin/releases", requireAdmin, validateBody(schemas.releaseSchema), adminCtrl.adminCreateRelease);
router.patch("/admin/releases/:id", requireAdmin, validateBody(schemas.releaseSchema), adminCtrl.adminUpdateRelease);
router.post("/admin/releases/:id/review", requireAdmin, validateBody(schemas.releaseReviewSchema), adminCtrl.adminReviewRelease);
router.delete("/admin/releases/:id", requireAdmin, adminCtrl.adminDeleteRelease);

router.get("/admin/users", requireAdmin, adminCtrl.adminListUsers);
router.patch("/admin/users/:id", requireAdmin, validateBody(schemas.adminUserUpdateSchema), adminCtrl.adminUpdateUser);

router.get("/admin/reports", requireAdmin, adminCtrl.adminListReports);
router.patch("/admin/reports/:id", requireAdmin, validateBody(schemas.reportResolveSchema), adminCtrl.adminResolveReport);

router.get("/admin/audit-logs", requireAdmin, adminCtrl.adminListAuditLogs);

export default router;

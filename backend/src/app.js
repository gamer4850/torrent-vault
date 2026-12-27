import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./config/env.js";
import apiRoutes from "./routes/index.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { logger } from "./utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "../../frontend");

export function createApp() {
  const app = express();

  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  }));

  const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter(Boolean)
    .map((host) => `https://${host}`);
  const allowedOrigins = [...new Set([
    ...env.frontendOrigin.split(",").map((s) => s.trim()).filter(Boolean),
    ...vercelOrigins
  ])];
  app.use(cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // same-origin / curl / tests
      if (allowedOrigins.includes(origin) || origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS."));
    },
    credentials: true
  }));

  // Allow up to 8mb JSON solely for authenticated admin image uploads; keep 256kb default elsewhere
  const defaultJson = express.json({ limit: "256kb" });
  app.use((req, res, next) => {
    if (req.path === "/api/admin/uploads" && req.method === "POST") return next();
    return defaultJson(req, res, next);
  });

  // Request logging (safe metadata only)
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      if (req.originalUrl.startsWith("/api/")) {
        logger.info("API request", {
          method: req.method,
          path: req.originalUrl.split("?")[0],
          status: res.statusCode,
          ms: Date.now() - start
        });
      }
    });
    next();
  });

  app.use("/api", rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.use("/api", apiRoutes);
  app.use("/api/*", notFoundHandler);

  // Serve frontend static assets cleanly for unified local development
  app.use(express.static(frontendDir));

  // Fallback for unknown HTML routes
  app.use((req, res) => {
    if (req.accepts("html")) {
      return res.status(404).sendFile(path.join(frontendDir, "pages", "404.html"));
    }
    return notFoundHandler(req, res);
  });

  app.use(errorHandler);
  return app;
}

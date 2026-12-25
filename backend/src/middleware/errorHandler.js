import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: `Route not found: ${req.method} ${req.originalUrl}` }
  });
}

export function errorHandler(err, req, res, _next) {
  const status = err.statusCode || 500;
  const code = err.code || (status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR");
  if (status >= 500) {
    logger.error("Unhandled server error", { method: req.method, path: req.originalUrl, code, message: err.message });
  }
  const payload = {
    error: {
      code,
      message: status >= 500 && env.isProd ? "An unexpected server error occurred." : err.message || "Request failed."
    }
  };
  if (err.details) payload.error.details = err.details;
  res.status(status).json(payload);
}

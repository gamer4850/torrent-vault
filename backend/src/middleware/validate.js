import { AppError } from "../utils/security.js";

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
      return next(new AppError(400, "VALIDATION_ERROR", details[0]?.message || "Invalid request payload.", details));
    }
    req.validatedBody = parsed.data;
    next();
  };
}

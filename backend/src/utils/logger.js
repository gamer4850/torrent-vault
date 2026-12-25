const REDACT_KEYS = new Set(["password", "passwordHash", "token", "accessToken", "authorization", "serviceRoleKey", "secret"]);

function redact(value) {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(redact);
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    clean[k] = REDACT_KEYS.has(k) ? "[REDACTED]" : redact(v);
  }
  return clean;
}

export const logger = {
  info(message, meta = undefined) {
    console.log(JSON.stringify({ level: "info", time: new Date().toISOString(), message, ...(meta ? { meta: redact(meta) } : {}) }));
  },
  warn(message, meta = undefined) {
    console.warn(JSON.stringify({ level: "warn", time: new Date().toISOString(), message, ...(meta ? { meta: redact(meta) } : {}) }));
  },
  error(message, meta = undefined) {
    console.error(JSON.stringify({ level: "error", time: new Date().toISOString(), message, ...(meta ? { meta: redact(meta) } : {}) }));
  }
};

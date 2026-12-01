// Structured logging for the Mithuna client.
//
// One JSON object per line. Fields are redacted defensively because client logs
// can end up in third-party error collectors. Keep this dependency-free: it is
// imported by the app shell, so it must stay tiny and crash-proof.

export const LOG_LEVELS = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
});

export const REDACTED = "[redacted]";

const MAX_DEPTH = 4;
const MAX_ARRAY = 50;
const CIRCULAR = "[circular]";

/** True when a field name looks like it carries a credential. */
export function isSecretKey(key) {
  const normalized = String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    normalized.includes("password") ||
    normalized.includes("passwd") ||
    normalized.includes("secret") ||
    normalized.includes("token") ||
    normalized.includes("apikey") ||
    normalized.includes("authorization") ||
    normalized.includes("cookie") ||
    normalized.includes("credential")
  );
}

function redactValue(value, depth, seen) {
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "function" || typeof value === "symbol") return String(value);
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }
  if (depth >= MAX_DEPTH) return "[depth-limit]";
  if (seen.has(value)) return CIRCULAR;

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const items = value.slice(0, MAX_ARRAY).map((item) => redactValue(item, depth + 1, seen));
      if (value.length > MAX_ARRAY) items.push(`[+${value.length - MAX_ARRAY} more]`);
      return items;
    }
    const output = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = isSecretKey(key) ? REDACTED : redactValue(item, depth + 1, seen);
    }
    return output;
  } finally {
    seen.delete(value);
  }
}

/** Recursively redact credential-looking fields without mutating the input. */
export function redact(value) {
  return redactValue(value, 0, new WeakSet());
}

function resolveLevel(explicit) {
  const candidate =
    explicit ??
    (typeof import.meta !== "undefined" ? import.meta.env?.VITE_LOG_LEVEL : undefined) ??
    "info";
  return Object.prototype.hasOwnProperty.call(LOG_LEVELS, candidate) ? candidate : "info";
}

/**
 * Create a logger.
 *
 * @param {object} [options]
 * @param {string} [options.name]  logger name embedded in every record
 * @param {keyof LOG_LEVELS} [options.level]
 * @param {Console} [options.sink] destination (defaults to console)
 * @param {object} [options.context] fields merged into every record
 * @param {() => string} [options.now] timestamp source (injectable for tests)
 */
export function createLogger(options = {}) {
  const name = options.name ?? "mithuna";
  const level = resolveLevel(options.level);
  const sink = options.sink ?? console;
  const context = options.context ?? {};
  const now = options.now ?? (() => new Date().toISOString());

  const emit = (levelName, message, fields) => {
    if (LOG_LEVELS[levelName] < LOG_LEVELS[level]) return;
    const record = {
      ts: now(),
      level: levelName,
      logger: name,
      msg: String(message),
      ...redact(context),
      ...redact(fields ?? {}),
    };
    let line;
    try {
      line = JSON.stringify(record);
    } catch {
      line = JSON.stringify({ ts: now(), level: levelName, logger: name, msg: String(message) });
    }
    const write = levelName === "error" ? sink.error : levelName === "warn" ? sink.warn : sink.log;
    if (typeof write === "function") write.call(sink, line);
  };

  const logger = {
    level,
    debug: (message, fields) => emit("debug", message, fields),
    info: (message, fields) => emit("info", message, fields),
    warn: (message, fields) => emit("warn", message, fields),
    error: (message, fields) => emit("error", message, fields),
    child: (extra) =>
      createLogger({
        name,
        level,
        sink,
        context: { ...context, ...extra },
        now,
      }),
  };
  return logger;
}

/** Process-wide logger used by the app shell. */
export const logger = createLogger({ context: { app: "mithuna" } });

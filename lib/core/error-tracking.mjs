/*
 * Keeps a grouped record of application errors in `error_events`.
 * No request bodies or headers are stored, and personal data is scrubbed from
 * messages. See docs/security/data-retention.md.
 */
import { createHash } from "node:crypto";

export const ERROR_RETENTION_DAYS = 30;

const DAY = 86_400_000;
/* An error storm must not become a database storm. */
const WRITES_PER_MINUTE = 60;

export function scrub(text, limit = 500) {
  return String(text ?? "")
    .replace(/\b\w+:\/\/[^\s:@/]+:[^\s@/]+@/g, "[credentials]@")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]")
    .replace(/\+?\d(?:[\d -]{4,}\d)/g, "[number]")
    .slice(0, limit);
}

/** Path only: a query string can carry phone numbers and invoice keys. */
const cleanPath = (path) => (path ? scrub(String(path).split(/[?#]/)[0], 200) : null);

export function describeError({ kind, label, error, path }) {
  const message = scrub(error?.message || error || "Unknown error");
  const stack = scrub(error?.stack, 4000);
  /* The same fault from the same place, wherever it was reported from. */
  const frame = (stack.split("\n").find((line) => /^\s+at /.test(line)) || "")
    .replace(/:\d+/g, "")
    .trim();

  return {
    fingerprint: createHash("sha256").update(`${message}\n${frame}`).digest("hex").slice(0, 32),
    kind,
    label: label ? scrub(label, 200) : null,
    message,
    stack: stack || null,
    path: cleanPath(path),
  };
}

export function createErrorRecorder({ getDb, warn, now = Date.now }) {
  const pending = new WeakMap();
  let windowStart = 0;
  let written = 0;
  let purgedAt = 0;
  let disabled = false;

  async function write(entry) {
    if (disabled) return;
    if (now() - windowStart >= 60_000) {
      windowStart = now();
      written = 0;
    }
    if (written >= WRITES_PER_MINUTE) return;
    written += 1;

    try {
      const db = await getDb();
      await db.query(
        `INSERT INTO error_events (fingerprint, kind, label, message, stack, path)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (fingerprint) DO UPDATE SET
           count = error_events.count + 1,
           "lastSeenAt" = NOW(),
           path = COALESCE(EXCLUDED.path, error_events.path)`,
        [entry.fingerprint, entry.kind, entry.label, entry.message, entry.stack, entry.path],
      );

      if (now() - purgedAt >= DAY) {
        purgedAt = now();
        await db.query(
          `DELETE FROM error_events WHERE "lastSeenAt" < NOW() - make_interval(days => $1)`,
          [ERROR_RETENTION_DAYS],
        );
      }
    } catch (failure) {
      /* 42P01: the migration has not been applied yet. */
      disabled = failure?.code === "42P01";
      warn("[error-tracking] could not record an error:", failure?.message);
    }
  }

  /*
   * Next both logs an uncaught error and reports it with its path, so reports of
   * the same object in one tick are merged into one.
   */
  return function record(report) {
    const key = typeof report.error === "object" && report.error ? report.error : null;
    const waiting = key && pending.get(key);
    if (waiting) {
      waiting.path ??= report.path;
      return Promise.resolve();
    }

    const merged = { ...report };
    if (key) pending.set(key, merged);

    return new Promise((resolve) => {
      setImmediate(() => {
        if (key) pending.delete(key);
        resolve(write(describeError(merged)));
      });
    });
  };
}

/** Also record every Error the app passes to console.error. */
export function captureConsoleErrors(record, target = console) {
  const original = target.error.bind(target);

  target.error = (...args) => {
    original(...args);
    const error = args.find((arg) => arg instanceof Error);
    if (!error) return;

    const label = typeof args[0] === "string" ? args[0] : null;
    record({ kind: "server", label, error });
  };
}

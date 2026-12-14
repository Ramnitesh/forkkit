/*
 * The PostgreSQL connection pool and its slow-query log. lib/core/mongodb.js keeps
 * one pool per process and hands it out through getDb().
 */
import pg from "pg";

const DEFAULT_SLOW_QUERY_MS = 1000;

/* SLOW_QUERY_MS=0 turns the log off; anything unreadable means the default. */
export function slowQueryThreshold(value = process.env.SLOW_QUERY_MS) {
  if (value === undefined || String(value).trim() === "") return DEFAULT_SLOW_QUERY_MS;
  const milliseconds = Number(value);
  return Number.isFinite(milliseconds) && milliseconds >= 0 ? milliseconds : DEFAULT_SLOW_QUERY_MS;
}

/* Only the statement is logged, never the parameter values, which hold customer data. */
function describe(query) {
  const text = typeof query === "string" ? query : query?.text || "";
  return text.replace(/'(?:[^']|'')*'/g, "'?'").replace(/\s+/g, " ").trim().slice(0, 300);
}

/* Times every query on a client. pool.query() runs through here as well. */
export function logSlowQueries(client, thresholdMs, report = console.warn) {
  if (!thresholdMs) return client;
  const run = client.query;

  client.query = function timedQuery(...args) {
    /* Streams and cursors drive themselves, so they are passed straight on. */
    if (typeof args[0]?.submit === "function") return run.apply(this, args);

    const startedAt = performance.now();
    const finish = () => {
      const durationMs = Math.round(performance.now() - startedAt);
      if (durationMs >= thresholdMs) report("[slow-query]", { durationMs, query: describe(args[0]) });
    };

    const last = args.length - 1;
    if (typeof args[last] === "function") {
      const callback = args[last];
      args[last] = (...result) => {
        finish();
        callback(...result);
      };
      return run.apply(this, args);
    }

    const pending = run.apply(this, args);
    pending.then(finish, finish);
    return pending;
  };

  return client;
}

export function createPool(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  pool.on("error", (error) => {
    console.error("PostgreSQL pool error:", error);
  });

  const thresholdMs = slowQueryThreshold();
  pool.on("connect", (client) => logSlowQueries(client, thresholdMs));

  return pool;
}

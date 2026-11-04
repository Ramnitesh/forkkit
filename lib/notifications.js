import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";

/*
 * In-app notifications for the business header bell.
 *
 * A tiny per-tenant feed of the things an owner checks a dashboard for:
 * a new order landed (counter, POS or online), an order changed status,
 * money was collected, a booking came in from the storefront. Rows are
 * plain text + a link, so the bell dropdown renders them with no joins.
 *
 * The writer is deliberately un-breakable: createNotification catches its
 * own errors and logs, because a failed notification must never fail the
 * sale that triggered it. All money in titles is preformatted by the
 * caller (₹, rounded) - this module stays display-agnostic.
 */

let tableReady = false;

async function ensureTable(db) {
  if (tableReady) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id text PRIMARY KEY,

      "tenantId" text NOT NULL,

      /*
       * Coarse kind - "order" | "payment" | "booking" - so the UI could
       * group or style later without a schema change.
       */
      type text NOT NULL DEFAULT 'general',

      title text NOT NULL,

      body text,

      /* Where a tap on the notification should land (app path). */
      link text,

      /*
       * Structured payload for the dropdown's rich render: who ordered,
       * what they ordered, what it came to. A plain-text body would force
       * every view to re-parse strings; this keeps the rows display-ready.
       * Nullable - older rows simply render the body.
       */
      meta jsonb,

      read boolean NOT NULL DEFAULT false,

      "createdAt" text NOT NULL
    )
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS notifications_tenant_idx
    ON notifications("tenantId", "createdAt")
  `);

  /* A table created by an earlier app version predates `meta`. */
  await db.query(
    `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS meta jsonb`,
  );

  tableReady = true;
}

/**
 * Append one notification. Fire-and-forget by contract: never throws,
 * never blocks the caller's response.
 *
 * `meta` (optional object) is the display-ready payload - customer name,
 * the items ordered, the total - stored as jsonb so the dropdown can
 * render a structured card instead of re-parsing the title string.
 */
export async function createNotification(
  tenantId,
  { type = "general", title, body = "", link = null, meta = null } = {},
) {
  try {
    if (!tenantId || !title) return;

    await ensureSchema();

    const db = getDb();

    await ensureTable(db);

    await db.query(
      `
        INSERT INTO notifications
          (id, "tenantId", type, title, body, link, meta, read, "createdAt")
        VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8)
      `,
      [
        uuid(),
        String(tenantId),
        String(type || "general"),
        String(title).slice(0, 160),
        String(body || "").slice(0, 300),
        link ? String(link).slice(0, 200) : null,
        meta && typeof meta === "object" ? JSON.stringify(meta) : null,
        new Date().toISOString(),
      ],
    );

    /*
     * Housekeeping piggybacked on writes (cheap, indexed): read rows older
     * than 30 days go. ISO text compares correctly as text, matching the
     * convention every other table here uses for "createdAt".
     */
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString();

    await db.query(
      `
        DELETE FROM notifications
        WHERE read = true AND "createdAt" < $1
      `,
      [cutoff],
    );
  } catch (error) {
    console.error("Notification write failed:", error.message);
  }
}

/**
 * Latest feed for a tenant + the unread figure the bell badge shows.
 * Returns `{ notifications, unread }` - or an empty shape on any failure,
 * so the header simply shows no bell dot rather than an error.
 */
export async function listNotifications(tenantId, limit = 30) {
  try {
    if (!tenantId) return { notifications: [], unread: 0 };

    await ensureSchema();

    const db = getDb();

    await ensureTable(db);

    const { rows } = await db.query(
      `
        SELECT id, type, title, body, link, meta, read, "createdAt"
          FROM notifications
         WHERE "tenantId" = $1
        ORDER BY "createdAt" DESC
        LIMIT $2
      `,
      [String(tenantId), Math.min(100, Math.max(1, Number(limit) || 30))],
    );

    const { rows: countRows } = await db.query(
      `
        SELECT COUNT(*)::int AS unread
          FROM notifications
         WHERE "tenantId" = $1 AND read = false
      `,
      [String(tenantId)],
    );

    return {
      notifications: rows,
      unread: countRows[0]?.unread || 0,
    };
  } catch (error) {
    console.error("Notification read failed:", error.message);

    return { notifications: [], unread: 0 };
  }
}

/**
 * Mark rows read - all, or the ids the dropdown has actually shown.
 */
export async function markNotificationsRead(tenantId, ids = null) {
  try {
    if (!tenantId) return 0;

    await ensureSchema();

    const db = getDb();

    await ensureTable(db);

    if (Array.isArray(ids) && ids.length) {
      const { rowCount } = await db.query(
        `
          UPDATE notifications
             SET read = true
           WHERE "tenantId" = $1
             AND read = false
             AND id = ANY($2::text[])
        `,
        [String(tenantId), ids.map((id) => String(id))],
      );

      return rowCount;
    }

    const { rowCount } = await db.query(
      `
        UPDATE notifications
           SET read = true
         WHERE "tenantId" = $1 AND read = false
      `,
      [String(tenantId)],
    );

    return rowCount;
  } catch (error) {
    console.error("Notification mark-read failed:", error.message);

    return 0;
  }
}

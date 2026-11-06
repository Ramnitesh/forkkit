import { v4 as uuid } from "uuid";
import { after } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";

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

function getWebPushConfig() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_SUBJECT;

  if (!publicKey || !privateKey || !subject) return null;

  return { publicKey, privateKey, subject };
}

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

  await db.query(`
    CREATE TABLE IF NOT EXISTS notification_push_subscriptions (
      endpoint text PRIMARY KEY,
      "tenantId" text NOT NULL,
      "userId" text,
      subscription jsonb NOT NULL,
      "createdAt" text NOT NULL,
      "updatedAt" text NOT NULL
    )
  `);
  await db.query(
    `ALTER TABLE notification_push_subscriptions ADD COLUMN IF NOT EXISTS "userId" text`,
  );
  await db.query(`
    CREATE INDEX IF NOT EXISTS notification_push_subscriptions_tenant_idx
    ON notification_push_subscriptions("tenantId")
  `);

  tableReady = true;
}

async function deliverPushNotification(tenantId, notification) {
  const config = getWebPushConfig();

  if (!config || !["order", "payment", "booking"].includes(notification.type)) {
    return;
  }

  try {
    setVapidDetails(config.subject, config.publicKey, config.privateKey);

    await ensureSchema();
    const db = getDb();
    await ensureTable(db);

    const { rows } = await db.query(
      `
        SELECT endpoint, subscription
          FROM notification_push_subscriptions
         WHERE "tenantId" = $1
      `,
      [String(tenantId)],
    );

    const payload = JSON.stringify({
      title: notification.title,
      body: notification.body,
      link: notification.link,
      tag: notification.id,
    });

    await Promise.all(
      rows.map(async ({ endpoint, subscription }) => {
        try {
          await sendNotification(subscription, payload, {
            TTL: 24 * 60 * 60,
            urgency: "high",
          });
        } catch (error) {
          if (error.statusCode === 404 || error.statusCode === 410) {
            await db.query(
              `DELETE FROM notification_push_subscriptions WHERE "tenantId" = $1 AND endpoint = $2`,
              [String(tenantId), endpoint],
            );
            return;
          }

          console.error("Web push delivery failed:", error.message);
        }
      }),
    );
  } catch (error) {
    console.error("Web push dispatch failed:", error.message);
  }
}

export async function savePushSubscription(tenantId, userId, subscription) {
  if (!tenantId || !userId || !subscription?.endpoint) {
    throw new Error("A valid push subscription is required");
  }

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  const now = new Date().toISOString();
  const serialized = JSON.stringify(subscription);

  await db.query(
    `
      INSERT INTO notification_push_subscriptions
        (endpoint, "tenantId", "userId", subscription, "createdAt", "updatedAt")
      VALUES ($1, $2, $3, $4::jsonb, $5, $5)
      ON CONFLICT (endpoint) DO UPDATE
        SET "tenantId" = EXCLUDED."tenantId",
            "userId" = EXCLUDED."userId",
            subscription = EXCLUDED.subscription,
            "updatedAt" = EXCLUDED."updatedAt"
    `,
    [subscription.endpoint, String(tenantId), String(userId), serialized, now],
  );
}

export async function removePushSubscription(tenantId, userId, endpoint) {
  if (!tenantId || !userId || !endpoint) return;

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  await db.query(
    `
      DELETE FROM notification_push_subscriptions
       WHERE "tenantId" = $1 AND "userId" = $2 AND endpoint = $3
    `,
    [String(tenantId), String(userId), endpoint],
  );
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

    const notificationId = uuid();

    await db.query(
      `
        INSERT INTO notifications
          (id, "tenantId", type, title, body, link, meta, read, "createdAt")
        VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8)
      `,
      [
        notificationId,
        String(tenantId),
        String(type || "general"),
        String(title).slice(0, 160),
        String(body || "").slice(0, 300),
        link ? String(link).slice(0, 200) : null,
        meta && typeof meta === "object" ? JSON.stringify(meta) : null,
        new Date().toISOString(),
      ],
    );

    if (getWebPushConfig() && ["order", "payment", "booking"].includes(type)) {
      after(() =>
        deliverPushNotification(String(tenantId), {
          id: notificationId,
          type,
          title: String(title).slice(0, 160),
          body: String(body || "").slice(0, 300),
          link: link ? String(link).slice(0, 200) : null,
        }),
      );
    }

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

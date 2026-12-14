import { v4 as uuid } from "uuid";
import { after } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";

import { ensureSchema, getDb } from "@/lib/core/mongodb";
import {
  purgeReadCustomerNotifications,
  purgeReadNotifications,
} from "@/lib/messaging/notification-cleanup";
import { formatNotificationDetails } from "@/lib/notification-message";
import {
  DEFAULT_NOTIFICATION_SOUND,
  isNotificationSound,
} from "@/lib/notification-sounds";

/*
 * In-app notifications for the business header bell.
 *
 * A tiny per-tenant feed of the things an owner checks a dashboard for:
 * a new order landed (counter, POS or online), an order changed status,
 * money was collected, a booking came in from the storefront. The bell
 * dropdown renders plain-text rows and links without client-side joins.
 *
 * The writer is deliberately un-breakable: createNotification catches its
 * own errors and logs, because a failed notification must never fail the
 * sale that triggered it. All money in titles is preformatted by the
 * caller (₹, rounded) - this module stays display-agnostic.
 */

let tableSetup = null;

function getWebPushConfig() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_SUBJECT;

  if (!publicKey || !privateKey || !subject) return null;

  return { publicKey, privateKey, subject };
}

/* Requests arriving together share one setup: two `CREATE INDEX IF NOT EXISTS`
   run side by side can still collide. A failed setup is tried again. */
function ensureTable(db) {
  tableSetup ||= createTables(db).catch((error) => {
    tableSetup = null;
    throw error;
  });
  return tableSetup;
}

async function createTables(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id text PRIMARY KEY,

      "tenantId" text NOT NULL,
      "orderId" text,

      /*
       * Coarse kind for client-side grouping and alert styling.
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
  await db.query(
    `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS "orderId" text`,
  );
  await db.query(`
    CREATE INDEX IF NOT EXISTS notifications_order_idx
    ON notifications("tenantId", "orderId")
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS customer_notifications (
      id text PRIMARY KEY,
      "tenantId" text NOT NULL,
      "customerId" text NOT NULL,
      "orderId" text NOT NULL,
      type text NOT NULL DEFAULT 'order',
      title text NOT NULL,
      body text,
      link text,
      read boolean NOT NULL DEFAULT false,
      "createdAt" text NOT NULL
    )
  `);
  await db.query(`
    CREATE INDEX IF NOT EXISTS customer_notifications_feed_idx
    ON customer_notifications("tenantId", "customerId", "createdAt")
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS notification_push_subscriptions (
      endpoint text PRIMARY KEY,
      "tenantId" text NOT NULL,
      "userId" text,
      "customerId" text,
      "linkPrefix" text,
      subscription jsonb NOT NULL,
      "createdAt" text NOT NULL,
      "updatedAt" text NOT NULL
    )
  `);
  await db.query(
    `ALTER TABLE notification_push_subscriptions ADD COLUMN IF NOT EXISTS "userId" text`,
  );
  await db.query(
    `ALTER TABLE notification_push_subscriptions ADD COLUMN IF NOT EXISTS "customerId" text`,
  );
  await db.query(
    `ALTER TABLE notification_push_subscriptions ADD COLUMN IF NOT EXISTS "linkPrefix" text`,
  );
  await db.query(`
    CREATE INDEX IF NOT EXISTS notification_push_subscriptions_recipient_idx
    ON notification_push_subscriptions("tenantId", "customerId")
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS notification_preferences (
      "tenantId" text NOT NULL,
      "userId" text NOT NULL,
      "soundPreference" text NOT NULL DEFAULT 'classic',
      "updatedAt" text NOT NULL,
      PRIMARY KEY ("tenantId", "userId")
    )
  `);
}

async function deliverPushNotification(
  tenantId,
  notification,
  { customerId = null, userId = null } = {},
) {
  const config = getWebPushConfig();

  if (
    !config ||
    !["order", "payment", "booking", "cancellation", "test"].includes(
      notification.type,
    )
  ) {
    return { configured: Boolean(config), subscriptions: 0, delivered: 0, failed: 0 };
  }

  try {
    setVapidDetails(config.subject, config.publicKey, config.privateKey);

    await ensureSchema();
    const db = getDb();
    await ensureTable(db);

    const { rows } = customerId
      ? await db.query(
          `
            SELECT endpoint, subscription, "linkPrefix",
                   'classic' AS "soundPreference"
              FROM notification_push_subscriptions
             WHERE "tenantId" = $1 AND "customerId" = $2
          `,
          [String(tenantId), String(customerId)],
        )
      : userId
        ? await db.query(
            `
              SELECT s.endpoint, s.subscription, s."linkPrefix",
                     COALESCE(p."soundPreference", 'classic') AS "soundPreference"
                FROM notification_push_subscriptions s
                LEFT JOIN notification_preferences p
                  ON p."tenantId" = s."tenantId"
                 AND p."userId" = s."userId"
               WHERE s."tenantId" = $1 AND s."userId" = $2
            `,
            [String(tenantId), String(userId)],
          )
      : await db.query(
          `
            SELECT s.endpoint, s.subscription, s."linkPrefix",
                   COALESCE(p."soundPreference", 'classic') AS "soundPreference"
              FROM notification_push_subscriptions s
              JOIN users u
                ON u.id = s."userId"
               AND u."tenantId" = s."tenantId"
              LEFT JOIN notification_preferences p
                ON p."tenantId" = s."tenantId"
               AND p."userId" = s."userId"
             WHERE s."tenantId" = $1
               AND s."customerId" IS NULL
               AND (
                 u.role IN ('owner', 'manager', 'super_admin')
                 OR (
                   $2::text IS NOT NULL
                   AND EXISTS (
                     SELECT 1
                       FROM orders o
                      WHERE o.id = $2
                        AND o."tenantId" = $1
                        AND o."assignedStaffId" = s."userId"
                   )
                 )
               )
          `,
          [
            String(tenantId),
            notification.orderId ? String(notification.orderId) : null,
          ],
        );

    let delivered = 0;
    let failed = 0;
    let lastFailureCode = null;
    const meta = notification.meta || {};
    const detailedBody = formatNotificationDetails(
      meta,
      String(notification.body || ""),
    ).join("\n");

    await Promise.all(
      rows.map(
        async ({ endpoint, subscription, linkPrefix, soundPreference }) => {
          try {
            const link =
              customerId && linkPrefix && notification.link?.startsWith("/")
                ? `${linkPrefix}${notification.link}`
                : notification.link;
            const payload = JSON.stringify({
              title: customerId
                ? notification.title
                : ({
                    order: "New order",
                    payment: "Payment received",
                    booking: "New booking",
                    cancellation: "Order cancelled",
                    test: notification.title,
                  }[notification.type] || notification.title),
              body: customerId
                ? String(notification.body || "").slice(0, 120)
                : detailedBody.slice(0, 420),
              link,
              tag: notification.id,
              notificationType: notification.type,
              silent: !customerId && soundPreference === "off",
              customerNotification: Boolean(customerId),
              testNotification: notification.type === "test",
            });

            await sendNotification(subscription, payload, {
              TTL: 24 * 60 * 60,
              urgency: "high",
            });
            delivered += 1;
          } catch (error) {
            failed += 1;
            lastFailureCode = Number(error.statusCode) || null;
            if (error.statusCode === 404 || error.statusCode === 410) {
              await db.query(
                `DELETE FROM notification_push_subscriptions WHERE endpoint = $1`,
                [endpoint],
              );
              return;
            }

            console.error("Web push delivery failed:", error);
          }
        },
      ),
    );

    return {
      configured: true,
      subscriptions: rows.length,
      delivered,
      failed,
      failureCode: lastFailureCode,
    };
  } catch (error) {
    console.error("Web push dispatch failed:", error);
    return {
      configured: true,
      subscriptions: 0,
      delivered: 0,
      failed: 1,
      failureCode: Number(error.statusCode) || null,
    };
  }
}

export async function getBusinessNotificationSound(tenantId, userId) {
  if (!tenantId || !userId) return DEFAULT_NOTIFICATION_SOUND;

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  const { rows } = await db.query(
    `
      SELECT "soundPreference"
        FROM notification_preferences
       WHERE "tenantId" = $1 AND "userId" = $2
       LIMIT 1
    `,
    [String(tenantId), String(userId)],
  );
  const preference = rows[0]?.soundPreference;

  return isNotificationSound(preference)
    ? preference
    : DEFAULT_NOTIFICATION_SOUND;
}

export async function saveBusinessNotificationSound(
  tenantId,
  userId,
  soundPreference,
) {
  if (!tenantId || !userId || !isNotificationSound(soundPreference)) {
    throw new Error("A valid notification sound preference is required");
  }

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  await db.query(
    `
      INSERT INTO notification_preferences
        ("tenantId", "userId", "soundPreference", "updatedAt")
      VALUES ($1, $2, $3, $4)
      ON CONFLICT ("tenantId", "userId") DO UPDATE
        SET "soundPreference" = EXCLUDED."soundPreference",
            "updatedAt" = EXCLUDED."updatedAt"
    `,
    [
      String(tenantId),
      String(userId),
      soundPreference,
      new Date().toISOString(),
    ],
  );
}

export async function sendCustomerPushTest(tenantId, customerId) {
  if (!tenantId || !customerId) {
    return { configured: false, subscriptions: 0, delivered: 0, failed: 0 };
  }

  return deliverPushNotification(
    String(tenantId),
    {
      id: uuid(),
      type: "order",
      title: "Test notification",
      body: "Browser notifications are working on this device.",
      link: "/",
    },
    { customerId },
  );
}

export async function sendBusinessPushTest(tenantId, userId) {
  if (!tenantId || !userId) {
    return { configured: false, subscriptions: 0, delivered: 0, failed: 0 };
  }

  return deliverPushNotification(
    String(tenantId),
    {
      id: uuid(),
      type: "test",
      title: "Test notification",
      body: "Business browser notifications are working on this device.",
      link: "/business",
    },
    { userId },
  );
}

export async function hasCustomerPushSubscription(tenantId, customerId) {
  if (!tenantId || !customerId) return false;

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  const { rows } = await db.query(
    `
      SELECT 1
        FROM notification_push_subscriptions
       WHERE "tenantId" = $1 AND "customerId" = $2
       LIMIT 1
    `,
    [String(tenantId), String(customerId)],
  );

  return rows.length > 0;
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
            "customerId" = NULL,
            "linkPrefix" = NULL,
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

export async function saveCustomerPushSubscription(
  tenantId,
  customerId,
  subscription,
  linkPrefix = "",
) {
  if (!tenantId || !customerId || !subscription?.endpoint) {
    throw new Error("A valid customer push subscription is required");
  }

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  const now = new Date().toISOString();
  await db.query(
    `
      INSERT INTO notification_push_subscriptions
        (endpoint, "tenantId", "customerId", "linkPrefix", subscription, "createdAt", "updatedAt")
      VALUES ($1, $2, $3, $4, $5::jsonb, $6, $6)
      ON CONFLICT (endpoint) DO UPDATE
        SET "tenantId" = EXCLUDED."tenantId",
            "userId" = NULL,
            "customerId" = EXCLUDED."customerId",
            "linkPrefix" = EXCLUDED."linkPrefix",
            subscription = EXCLUDED.subscription,
            "updatedAt" = EXCLUDED."updatedAt"
    `,
    [
      subscription.endpoint,
      String(tenantId),
      String(customerId),
      linkPrefix,
      JSON.stringify(subscription),
      now,
    ],
  );
}

export async function removeCustomerPushSubscription(
  tenantId,
  customerId,
  endpoint,
) {
  if (!tenantId || !customerId || !endpoint) return;

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  await db.query(
  `
    DELETE FROM notification_push_subscriptions
     WHERE "tenantId" = $1 AND "customerId" = $2 AND endpoint = $3
  `,
  [String(tenantId), String(customerId), endpoint],
  );
}

/**
 * Append one notification. Fire-and-forget by contract: never throws,
 * never blocks the caller's response.
 *
 * `orderId` scopes staff visibility to the record assigned to them.
 * `meta` (optional object) is the display-ready payload - customer name,
 * the items ordered, the total - stored as jsonb so the dropdown can
 * render a structured card instead of re-parsing the title string.
 */
export async function createNotification(
  tenantId,
  {
    type = "general",
    orderId = null,
    title,
    body = "",
    link = null,
    meta = null,
  } = {},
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
          (id, "tenantId", "orderId", type, title, body, link, meta, read, "createdAt")
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9)
      `,
      [
        notificationId,
        String(tenantId),
        orderId ? String(orderId) : null,
        String(type || "general"),
        String(title).slice(0, 160),
        String(body || "").slice(0, 300),
        link ? String(link).slice(0, 200) : null,
        meta && typeof meta === "object" ? JSON.stringify(meta) : null,
        new Date().toISOString(),
      ],
    );

    if (
      getWebPushConfig() &&
      ["order", "payment", "booking", "cancellation"].includes(type)
    ) {
      after(() =>
        deliverPushNotification(String(tenantId), {
          id: notificationId,
          type,
          orderId: orderId ? String(orderId) : null,
          title: String(title).slice(0, 160),
          body: String(body || "").slice(0, 300),
          link: link ? String(link).slice(0, 200) : null,
          meta: meta && typeof meta === "object" ? meta : null,
        }),
      );
    }

    await purgeReadNotifications(db);
  } catch (error) {
    console.error("Notification write failed:", error);
  }
}

/**
 * Latest feed for a tenant + the unread figure the bell badge shows.
 * Returns `{ notifications, unread }` - or an empty shape on any failure,
 * so the header simply shows no bell dot rather than an error.
 */
export async function listNotifications(
  tenantId,
  limit = 30,
  staffUserId = null,
) {
  try {
    if (!tenantId) return { notifications: [], unread: 0 };

    await ensureSchema();

    const db = getDb();

    await ensureTable(db);

    const feedQuery = db.query(
      `
        SELECT id, type, "orderId", title, body, link, meta, read, "createdAt"
          FROM notifications n
         WHERE n."tenantId" = $1
           AND (
             $2::text IS NULL
             OR EXISTS (
               SELECT 1
                 FROM orders o
                WHERE o.id = n."orderId"
                  AND o."tenantId" = n."tenantId"
                  AND o."assignedStaffId" = $2
             )
           )
        ORDER BY "createdAt" DESC
        LIMIT $3
      `,
      [
        String(tenantId),
        staffUserId ? String(staffUserId) : null,
        Math.min(100, Math.max(1, Number(limit) || 30)),
      ],
    );

    const countQuery = db.query(
      `
        SELECT COUNT(*)::int AS unread
          FROM notifications n
         WHERE n."tenantId" = $1
           AND n.read = false
           AND (
             $2::text IS NULL
             OR EXISTS (
               SELECT 1
                 FROM orders o
                WHERE o.id = n."orderId"
                  AND o."tenantId" = n."tenantId"
                  AND o."assignedStaffId" = $2
             )
           )
      `,
      [String(tenantId), staffUserId ? String(staffUserId) : null],
    );

    const [{ rows }, { rows: countRows }] = await Promise.all([
      feedQuery,
      countQuery,
    ]);

    return {
      notifications: rows,
      unread: countRows[0]?.unread || 0,
    };
  } catch (error) {
    console.error("Notification read failed:", error);

    return { notifications: [], unread: 0 };
  }
}

/**
 * Mark rows read - all, or the ids the dropdown has actually shown.
 */
export async function markNotificationsRead(
  tenantId,
  ids = null,
  staffUserId = null,
) {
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
             AND (
               $3::text IS NULL
               OR EXISTS (
                 SELECT 1
                   FROM orders o
                  WHERE o.id = notifications."orderId"
                    AND o."tenantId" = notifications."tenantId"
                    AND o."assignedStaffId" = $3
               )
             )
        `,
        [
          String(tenantId),
          ids.map((id) => String(id)),
          staffUserId ? String(staffUserId) : null,
        ],
      );

      return rowCount;
    }

    const { rowCount } = await db.query(
      `
        UPDATE notifications
           SET read = true
         WHERE "tenantId" = $1 AND read = false
           AND (
             $2::text IS NULL
             OR EXISTS (
               SELECT 1
                 FROM orders o
                WHERE o.id = notifications."orderId"
                  AND o."tenantId" = notifications."tenantId"
                  AND o."assignedStaffId" = $2
             )
           )
      `,
      [String(tenantId), staffUserId ? String(staffUserId) : null],
    );

    return rowCount;
  } catch (error) {
    console.error("Notification mark-read failed:", error);

    return 0;
  }
}

/**
 * Append an order update to the private storefront customer's feed.
 * Like business notifications, this must never fail the order operation.
 */
export async function createCustomerNotification(
  tenantId,
  customerId,
  { orderId, type = "order", title, body = "", link = null } = {},
) {
  try {
    if (!tenantId || !customerId || !orderId || !title) return;

    await ensureSchema();
    const db = getDb();
    await ensureTable(db);
    const notificationId = uuid();

    await db.query(
      `
        INSERT INTO customer_notifications
          (id, "tenantId", "customerId", "orderId", type, title, body, link, read, "createdAt")
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9)
      `,
      [
        notificationId,
        String(tenantId),
        String(customerId),
        String(orderId),
        String(type || "order"),
        String(title).slice(0, 160),
        String(body || "").slice(0, 300),
        link ? String(link).slice(0, 200) : null,
        new Date().toISOString(),
      ],
    );

    await purgeReadCustomerNotifications(db, tenantId, customerId);

    if (getWebPushConfig()) {
      after(() =>
        deliverPushNotification(
          String(tenantId),
          {
            id: notificationId,
            type: String(type || "order"),
            title: String(title).slice(0, 160),
            body: String(body || "").slice(0, 300),
            link: link ? String(link).slice(0, 200) : null,
          },
          { customerId },
        ),
      );
    }
  } catch (error) {
    console.error("Customer notification write failed:", error);
  }
}

export async function listCustomerNotifications(
  tenantId,
  customerId,
  limit = 30,
) {
  if (!tenantId || !customerId) {
    return { notifications: [], unread: 0 };
  }

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  const feedQuery = db.query(
    `
      SELECT id, "orderId", type, title, body, link, read, "createdAt"
        FROM customer_notifications
       WHERE "tenantId" = $1 AND "customerId" = $2
       ORDER BY "createdAt" DESC
       LIMIT $3
    `,
    [String(tenantId), String(customerId), Math.min(100, Math.max(1, Number(limit) || 30))],
  );
  const countQuery = db.query(
    `
      SELECT COUNT(*)::int AS unread
        FROM customer_notifications
       WHERE "tenantId" = $1 AND "customerId" = $2 AND read = false
    `,
    [String(tenantId), String(customerId)],
  );

  const [{ rows }, { rows: countRows }] = await Promise.all([
    feedQuery,
    countQuery,
  ]);

  return { notifications: rows, unread: countRows[0]?.unread || 0 };
}

export async function markCustomerNotificationsRead(
  tenantId,
  customerId,
  ids = null,
) {
  if (!tenantId || !customerId) return 0;

  await ensureSchema();
  const db = getDb();
  await ensureTable(db);

  const scope = `"tenantId" = $1 AND "customerId" = $2 AND read = false`;

  if (Array.isArray(ids)) {
    if (!ids.length) return 0;

    const { rowCount } = await db.query(
      `
        UPDATE customer_notifications
           SET read = true
         WHERE ${scope} AND id = ANY($3::text[])
      `,
      [String(tenantId), String(customerId), ids.map((id) => String(id))],
    );
    return rowCount;
  }

  const { rowCount } = await db.query(
    `
      UPDATE customer_notifications
         SET read = true
       WHERE ${scope}
    `,
    [String(tenantId), String(customerId)],
  );
  return rowCount;
}

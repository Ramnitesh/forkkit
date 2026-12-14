import { after } from "next/server";

/*
 * Read notifications older than 30 days are deleted when a new one is written.
 * The delete runs after the response, so a sale never waits for it. ISO text
 * compares correctly as text, the convention every "createdAt" column uses.
 */

const KEEP_READ_MS = 30 * 24 * 60 * 60 * 1000;

async function runAfterResponse(task) {
  const guarded = async () => {
    try {
      await task();
    } catch (error) {
      console.error("Notification cleanup failed:", error);
    }
  };

  try {
    after(guarded);
  } catch {
    /* no request to wait for (a script or a test) */
    await guarded();
  }
}

const cutoff = () => new Date(Date.now() - KEEP_READ_MS).toISOString();

export function purgeReadNotifications(db) {
  return runAfterResponse(() =>
    db.query(
      `DELETE FROM notifications WHERE read = true AND "createdAt" < $1`,
      [cutoff()],
    ),
  );
}

export function purgeReadCustomerNotifications(db, tenantId, customerId) {
  return runAfterResponse(() =>
    db.query(
      `DELETE FROM customer_notifications
        WHERE "tenantId" = $1 AND "customerId" = $2
          AND read = true AND "createdAt" < $3`,
      [String(tenantId), String(customerId), cutoff()],
    ),
  );
}

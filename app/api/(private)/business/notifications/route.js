import { json, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { ensureSchema, getDb } from "@/lib/core/mongodb";
import {
  listNotifications,
  markNotificationsRead,
} from "@/lib/messaging/notifications";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * GET /api/business/notifications - the header bell's feed.
 *
 * Latest 30 for the signed-in tenant plus the unread count. Polled by the
 * header when the page opens, a web push arrives or the bell is clicked.
 */
export async function GET(request) {
  const { user, error } = await requirePermission(request, [
    "orders",
    "customers",
  ]);

  if (error) return error;

  try {
    const staffUserId = user.role === "staff" ? user.userId : null;
    const feed = await listNotifications(user.tenantId, 30, staffUserId);

    return json(feed);
  } catch (e) {
    console.error("Notifications GET error:", e);
    return json({ error: "Failed to load notifications" }, 500);
  }
}

/**
 * PATCH /api/business/notifications - mark read.
 *
 * Body `{ "all": true }` clears the badge; body `{ "ids": [...] }` marks
 * exactly the rows the dropdown has shown (a tap on one row).
 */
export async function PATCH(request) {
  const { user, error } = await requirePermission(request, [
    "orders",
    "customers",
  ]);

  if (error) return error;

  try {
    await ensureSchema();

    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.markRead, body);
    if (invalid) return invalid;
    const staffUserId = user.role === "staff" ? user.userId : null;

    const updated = await markNotificationsRead(
      user.tenantId,
      body?.all ? null : Array.isArray(body?.ids) ? body.ids : null,
      staffUserId,
    );

    return json({ success: true, updated });
  } catch (e) {
    console.error("Notifications PATCH error:", e);
    return json({ error: "Failed to update notifications" }, 500);
  }
}

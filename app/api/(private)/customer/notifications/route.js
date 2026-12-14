import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireCustomer } from "@/api/_lib/customer-auth";
import {
  listCustomerNotifications,
  markCustomerNotificationsRead,
} from "@/lib/messaging/notifications";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

export async function GET(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    const url = new URL(request.url);
    const limit = Math.min(
      Math.max(Math.floor(Number(url.searchParams.get("limit")) || 30), 1),
      100,
    );
    const feed = await listCustomerNotifications(
      customer.tenantId,
      customer.customerId,
      limit,
    );

    return json(feed);
  } catch (error) {
    console.error("Customer notifications GET error:", error);
    return err("Failed to load notifications", 500);
  }
}

export async function PATCH(request) {
  const { customer, error } = await requireCustomer(request);

  if (error) return error;

  try {
    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.markRead, body);
    if (invalid) return invalid;
    if (body?.all !== true && !Array.isArray(body?.ids)) {
      return err("Provide notification ids or request all notifications", 400);
    }

    if (Array.isArray(body?.ids) && body.ids.length > 100) {
      return err("Too many notification ids", 400);
    }

    const updated = await markCustomerNotificationsRead(
      customer.tenantId,
      customer.customerId,
      body?.all ? null : Array.isArray(body?.ids) ? body.ids : null,
    );

    return json({ success: true, updated });
  } catch (error) {
    console.error("Customer notifications PATCH error:", error);
    return err("Failed to update notifications", 500);
  }
}

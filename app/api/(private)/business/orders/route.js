import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { listOrders } from "@/lib/orders/order-list";
import { createOrder } from "@/lib/orders/order-create";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/** GET /api/business/orders - tenant's orders & bookings. */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);

    return json(await listOrders({ db, user, searchParams }));
  } catch (error) {
    console.error("Business orders error:", error);
    return json({ error: "Failed to load orders" }, 500);
  }
}

/**
 * POST /api/business/orders - tenant records an offline order / appointment.
 */
export async function POST(request) {
  const { user, error } = await requirePermission(request, "orders", "create");

  if (error) return error;

  try {
    const db = getDb();
    const body = await request.json();
    const invalid = refuseBody(privateBodies.businessOrder, body);
    if (invalid) return invalid;

    const created = await createOrder({ db, user, body });
    if (created.error) return err(created.error, created.status);

    return json(created.body, created.status);
  } catch (error) {
    console.error("Business order creation error:", error);
    return json({ error: "Failed to create record" }, 500);
  }
}

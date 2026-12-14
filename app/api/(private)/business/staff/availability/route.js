import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { checkStaffAvailability } from "@/lib/bookings/staff-availability";

/**
 * GET /api/business/staff/availability?staffId=&from=&to=&orderId=
 *
 * Advisory availability check for assigning (or rescheduling) a
 * staff member to a booking. Checks shift coverage, attendance and
 * overlapping bookings. `orderId` is optional and excludes a record
 * being rescheduled itself.
 *
 * Returns { available, reasons, conflicts }.
 *
 * The "orders" permission is kept as-is (see staff/route.js for why);
 * this route is feature-gated on `teams`.
 */
export async function GET(request) {
  const { user, error } = await requireModule(
    request,
    "teams",
    "orders",
    "read",
  );

  if (error) return error;

  try {
    const url = new URL(request.url);

    const staffId = String(url.searchParams.get("staffId") || "").trim();

    const from = String(url.searchParams.get("from") || "").trim();

    const to = String(url.searchParams.get("to") || "").trim();

    const orderId = String(url.searchParams.get("orderId") || "").trim() || null;

    if (!staffId) {
      return err("staffId is required", 400);
    }

    if (!from || !to) {
      return err("from and to (booking window) are required", 400);
    }

    const result = await checkStaffAvailability({
      tenantId: user.tenantId,
      staffId,
      start: from,
      end: to,
      excludeOrderId: orderId,
    });

    return json(result);
  } catch (e) {
    console.error("Staff availability error:", e);
    return err("Failed to check staff availability", 500);
  }
}
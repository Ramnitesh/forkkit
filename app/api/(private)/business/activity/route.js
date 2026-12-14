import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { getCustomerActivity, purgeOldActivity } from "@/lib/business/customer-activity";

import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";

/**
 * GET /api/business/activity - the Activity page.
 *
 * Customers module. Returns login history, failed login attempts and
 * storefront traffic for the tenant within `?days=` (7 / 30 / 90).
 * Old rows are pruned here because the app has no cron.
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "customers", "customers");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const url = new URL(request.url);

    const days = url.searchParams.get("days");

    const limit = url.searchParams.get("limit");

    const activity = await getCustomerActivity({
      tenantId: user.tenantId,
      days,
      limit,
    });

    await purgeOldActivity(db);

    return json(activity);
  } catch (e) {
    console.error("Activity load error:", e);

    return err("Failed to load activity", 500);
  }
}

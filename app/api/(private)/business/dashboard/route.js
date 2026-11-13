import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import { getActiveFeatures, tenantHasFeature } from "@/lib/features";
import { PREMIUM_STOREFRONT_KEY, BOOKINGS_KEY } from "@/lib/modules";
import { getCatalogEntitlement } from "@/lib/plan-limits";
import { getStaffRecordScope } from "@/lib/staff-access";

/** Only "completed" orders/bookings count towards revenue figures. */
const REVENUE_STATUSES = ["completed"];

function buildAnalytics(orders) {
  const now = new Date();
  const days = [];
  const dayTotals = Array.from({ length: 7 }, () => ({
    orders: 0,
    revenue: 0,
  }));
  const productTotals = {};

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  for (const order of orders) {
    const createdAt = order.createdAt ? new Date(order.createdAt) : null;

    if (createdAt) {
      const ageInDays = Math.floor(
        (today.getTime() - createdAt.getTime()) / (24 * 60 * 60 * 1000),
      );

      if (ageInDays >= 0 && ageInDays < 7) {
        dayTotals[6 - ageInDays].orders += 1;

        // Revenue only counts completed orders/bookings.
        if (REVENUE_STATUSES.includes(String(order.status || "").toLowerCase())) {
          dayTotals[6 - ageInDays].revenue += Number(order.total || 0);
        }
      }
    }

    if (!Array.isArray(order.items)) {
      continue;
    }

    for (const item of order.items) {
      if (!item?.name) {
        continue;
      }

      /*
       * `|| 1` rather than `|| 0`: a line with no quantity is one of
       * something, not none. Rows written before the booking route
       * stored canonical lines carry no `qty` at all, and counting them
       * as zero printed the service that had just been booked into the
       * chart as zero sales. See lib/order-items.js.
       */
      const quantity = Number(item.qty) || 1;
      productTotals[item.name] = (productTotals[item.name] || 0) + quantity;
    }
  }

  for (let offset = 6; offset >= 0; offset -= 1) {
    const start = new Date(now);
    start.setDate(start.getDate() - offset);
    start.setHours(0, 0, 0, 0);

    const month = String(start.getMonth() + 1).padStart(2, "0");
    const day = String(start.getDate()).padStart(2, "0");
    const totals = dayTotals[6 - offset];

    days.push({
      date: `${month}-${day}`,
      orders: totals.orders,
      revenue: totals.revenue,
    });
  }

  const top = Object.entries(productTotals)
    .sort((first, second) => second[1] - first[1])
    .slice(0, 5)
    .map(([name, qty]) => ({ name, qty }));

  return { days, top };
}

/** GET /api/business/dashboard - stats, recent orders and 7-day analytics. */
export async function GET(request) {
  const { user, error } = await requireAuth(request);

  if (error) return error;

  const db = getDb();

  try {
    await ensureSchema();

    /*
     * A staff account's dashboard is a view of their own assigned work, not
     * the whole business. Owners/managers (and every tenant with the teams
     * feature off) get the unchanged all-record dashboard.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const analyticsSince = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      userResult,
      tenant,
      productStats,
      orderStats,
      revenueBuckets,
      recentOrders,
      analyticsOrders,
      inventoryAlertRows,
    ] = await Promise.all([
      db.query(
        `
            SELECT id, "tenantId", email, name, phone, role
            FROM users
            WHERE id = $1
            LIMIT 1
          `,
        [user.userId],
      ),
      getTenantById(db, user.tenantId),
      db.query(
        `
            SELECT
              (SELECT COUNT(*)::int FROM products WHERE "tenantId" = $1) AS products,
              (SELECT COUNT(*)::int FROM categories WHERE "tenantId" = $1) AS categories
          `,
        [user.tenantId],
      ),
      db.query(
        `
            SELECT COUNT(*)::int AS orders
            FROM orders
            WHERE "tenantId" = $1
              AND ($2::text IS NULL OR "assignedStaffId" = $2)
          `,
        [user.tenantId, staffScopeId],
      ),
      db.query(
        `
            SELECT
              COALESCE(SUM(CASE WHEN "createdAt" >= $2 THEN total END), 0)::float AS "today",
              COALESCE(SUM(CASE WHEN "createdAt" >= $3 THEN total END), 0)::float AS "week",
              COALESCE(SUM(total), 0)::float AS "all"
            FROM orders
            WHERE "tenantId" = $1
              AND status = ANY($4)
              AND ($5::text IS NULL OR "assignedStaffId" = $5)
          `,
        [
          user.tenantId,
          todayStart.toISOString(),
          weekStart.toISOString(),
          REVENUE_STATUSES,
          staffScopeId,
        ],
      ),
      db.query(
        `
            SELECT id, customer, mode, total, status, "createdAt"
            FROM orders
            WHERE "tenantId" = $1
              AND ($2::text IS NULL OR "assignedStaffId" = $2)
            ORDER BY "createdAt" DESC
            LIMIT 5
          `,
        [user.tenantId, staffScopeId],
      ),
      db.query(
        `
            SELECT items, total, status, "createdAt"
            FROM orders
            WHERE "tenantId" = $1
              AND "createdAt" >= $2
              AND ($3::text IS NULL OR "assignedStaffId" = $3)
            ORDER BY "createdAt" DESC
          `,
        [user.tenantId, analyticsSince, staffScopeId],
      ),
      /*
       * Inventory alerts. Counted for every tenant - the payload is only
       * surfaced when the module is on.
       */
      db.query(
        `
            SELECT
              COUNT(*)::int AS low,
              COUNT(*) FILTER (WHERE "expiryDate" IS NOT NULL AND "expiryDate"::date >= CURRENT_DATE AND "expiryDate"::date <= CURRENT_DATE + INTERVAL '7 days')::int AS "expiringSoon",
              COUNT(*) FILTER (WHERE "expiryDate" IS NOT NULL AND "expiryDate"::date < CURRENT_DATE)::int AS expired
            FROM inventory_items
            WHERE "tenantId" = $1
              AND "isActive"
              AND (
                "stockQty" <= 0
                OR ("lowStockThreshold" > 0 AND "stockQty" <= "lowStockThreshold")
                OR ("expiryDate" IS NOT NULL AND "expiryDate"::date < CURRENT_DATE)
              )
          `,
        [user.tenantId],
      ),
    ]);

    const loggedInUser = userResult.rows[0];

    if (!loggedInUser || !tenant) {
      return err("Business not found", 404);
    }

    const stats = productStats.rows[0] || {};
    const totals = orderStats.rows[0] || {}; // orders count stays a total
    const revenue = revenueBuckets.rows[0] || {};
    const analytics = buildAnalytics(analyticsOrders.rows);

    /* ---------------------------------------------------------
       ENTITLEMENTS (single source of truth for feature access)
    --------------------------------------------------------- */
    const [catalogEntitlement, enabledModules] = await Promise.all([
      getCatalogEntitlement(user.tenantId),
      getActiveFeatures(user.tenantId),
    ]);

    const entitlements = {
      premiumStorefront: enabledModules.includes(PREMIUM_STOREFRONT_KEY),
      bookings: enabledModules.includes(BOOKINGS_KEY),
      catalogEntitlement,
      enabledModules,
    };

    /* ---------------------------------------------------------
       INVENTORY ALERTS (only when the module is enabled)
    --------------------------------------------------------- */
    let inventoryAlerts = null;

    if (await tenantHasFeature(user.tenantId, "inventory")) {
      const inv = inventoryAlertRows.rows[0] || {};

      inventoryAlerts = {
        low: Number(inv.low || 0),
        expiringSoon: Number(inv.expiringSoon || 0),
        expired: Number(inv.expired || 0),
      };
    }

    return json({
      user: loggedInUser,
      tenant,
      inventoryAlerts,
      stats: {
        products: Number(stats.products || 0),
        categories: Number(stats.categories || 0),
        orders: Number(totals.orders || 0),
        revenue: {
          today: Number(revenue.today || 0),
          week: Number(revenue.week || 0),
          all: Number(revenue.all || 0),
        },
      },
      recentOrders: recentOrders.rows,
      analytics,
      entitlements,
    });
  } catch (error) {
    console.error("Business dashboard error:", error);
    return err("Failed to load dashboard", 500);
  }
}
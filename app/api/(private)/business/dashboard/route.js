import { getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getTenantById } from "@/api/_lib/tenant";
import { getActiveFeatures } from "@/lib/growth/features";
import { PREMIUM_STOREFRONT_KEY, BOOKINGS_KEY } from "@/lib/business/modules";
import { getCatalogEntitlement } from "@/lib/growth/plan-limits";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import { BOOKING_MODES, ORDER_MODES } from "@/lib/auth/record-access";
import { listNotifications } from "@/lib/messaging/notifications";
import { hasPermission } from "@/lib/auth/permissions";

/** Only "completed" orders/bookings count towards revenue figures. */
const REVENUE_STATUSES = ["completed"];

/**
 * Statuses that still need work. Everything outside this pair is done and
 * must not show up as "pending" on the dashboard.
 */
const OPEN_STATUS_SQL = `LOWER(TRIM(COALESCE(status, ''))) NOT IN ('completed', 'cancelled')`;
const ORDER_MODE_SQL = ORDER_MODES.map((mode) => `'${mode}'`).join(", ");
const BOOKING_MODE_SQL = BOOKING_MODES.map((mode) => `'${mode}'`).join(", ");
const UPCOMING_BOOKING_SQL = `(
  LOWER(TRIM(COALESCE(mode, ''))) NOT IN (${ORDER_MODE_SQL})
  AND NULLIF("scheduledAt", '') IS NOT NULL
)`;
const ORDER_RECORD_SQL = `(
  LOWER(TRIM(COALESCE(mode, ''))) IN (${ORDER_MODE_SQL})
  OR (
    LOWER(TRIM(COALESCE(mode, ''))) NOT IN (${BOOKING_MODE_SQL})
    AND NULLIF("scheduledAt", '') IS NULL
  )
)`;
/* Mirrors getRecordKind(): mode wins, then the scheduled slot. */
const BOOKING_RECORD_SQL = `(
  LOWER(TRIM(COALESCE(mode, ''))) IN (${BOOKING_MODE_SQL})
  OR (
    LOWER(TRIM(COALESCE(mode, ''))) NOT IN (${ORDER_MODE_SQL})
    AND NULLIF("scheduledAt", '') IS NOT NULL
  )
)`;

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
       * chart as zero sales. See lib/orders/order-items.js.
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

    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    const monthStart = new Date(todayStart);
    monthStart.setDate(1);

    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const prevWeekStart = new Date(weekStart);
    prevWeekStart.setDate(prevWeekStart.getDate() - 7);

    const lastMonthStart = new Date(monthStart);
    lastMonthStart.setMonth(lastMonthStart.getMonth() - 1);

    const [
      userResult,
      tenant,
      productStats,
      resourceStats,
      orderStats,
      revenueBuckets,
      recentOrders,
      recentCustomers,
      analyticsOrders,
      inventoryAlertRows,
      inventoryAlertItems,
      customerStats,
      memberStats,
      walletTopupStats,
      returnStats,
      upcomingOrders,
      openOrderRows,
      notificationFeed,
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
            SELECT COUNT(*)::int AS resources
            FROM resources
            WHERE "tenantId" = $1
          `,
        [user.tenantId],
      ),
      /*
       * One scan for the numbers an owner opens the dashboard to see:
       * how many orders landed today, how many still need work, how many
       * are unpaid, and how many appointments are still open.
       */
      db.query(
        `
            SELECT
              COUNT(*)::int AS orders,
              COUNT(*) FILTER (WHERE "createdAt" >= $2)::int AS today,
              COUNT(*) FILTER (
                WHERE "createdAt" >= $2 AND status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "todayOrders",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $2 AND status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "todayBookings",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $5 AND status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "weekOrders",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $5 AND status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "weekBookings",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $3 AND status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "monthOrders",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $3 AND status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "monthBookings",
              COUNT(*) FILTER (
                WHERE status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "allOrders",
              COUNT(*) FILTER (
                WHERE status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "allBookings",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $7 AND "createdAt" < $2
                  AND status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "prevTodayOrders",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $7 AND "createdAt" < $2
                  AND status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "prevTodayBookings",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $8 AND "createdAt" < $5
                  AND status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "prevWeekOrders",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $8 AND "createdAt" < $5
                  AND status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "prevWeekBookings",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $9 AND "createdAt" < $3
                  AND status = ANY($6) AND ${ORDER_RECORD_SQL}
              )::int AS "prevMonthOrders",
              COUNT(*) FILTER (
                WHERE "createdAt" >= $9 AND "createdAt" < $3
                  AND status = ANY($6) AND ${BOOKING_RECORD_SQL}
              )::int AS "prevMonthBookings",
              COUNT(*) FILTER (WHERE "createdAt" >= $3)::int AS month,
              COUNT(*) FILTER (WHERE ${OPEN_STATUS_SQL})::int AS open,
              COUNT(*) FILTER (
                WHERE ${OPEN_STATUS_SQL}
                  AND LOWER(TRIM(COALESCE("paymentStatus", 'unpaid'))) <> 'paid'
              )::int AS unpaid,
              COALESCE(
                SUM(total) FILTER (
                  WHERE ${OPEN_STATUS_SQL}
                    AND LOWER(TRIM(COALESCE("paymentStatus", 'unpaid'))) <> 'paid'
                ),
                0
              )::float AS "unpaidAmount",
              COUNT(*) FILTER (
                WHERE ${UPCOMING_BOOKING_SQL}
                  AND ${OPEN_STATUS_SQL}
              )::int AS upcoming,
              COUNT(*) FILTER (
                WHERE ${ORDER_RECORD_SQL}
                  AND ${OPEN_STATUS_SQL}
              )::int AS "openOrderRecords",
              MAX("createdAt") AS "lastOrderAt"
            FROM orders
            WHERE "tenantId" = $1
              AND ($4::text IS NULL OR "assignedStaffId" = $4)
          `,
        [
          user.tenantId,
          todayStart.toISOString(),
          monthStart.toISOString(),
          staffScopeId,
          weekStart.toISOString(),
          REVENUE_STATUSES,
          yesterdayStart.toISOString(),
          prevWeekStart.toISOString(),
          lastMonthStart.toISOString(),
        ],
      ),
      db.query(
        `
            SELECT
              COALESCE(SUM(CASE WHEN "createdAt" >= $2 THEN total END), 0)::float AS "today",
              COALESCE(SUM(CASE WHEN "createdAt" >= $6 AND "createdAt" < $2 THEN total END), 0)::float AS "yesterday",
              COALESCE(SUM(CASE WHEN "createdAt" >= $3 THEN total END), 0)::float AS "week",
              COALESCE(SUM(CASE WHEN "createdAt" >= $7 AND "createdAt" < $3 THEN total END), 0)::float AS "prevWeek",
              COALESCE(SUM(CASE WHEN "createdAt" >= $8 THEN total END), 0)::float AS "month",
              COALESCE(SUM(CASE WHEN "createdAt" >= $9 AND "createdAt" < $8 THEN total END), 0)::float AS "lastMonth",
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
          yesterdayStart.toISOString(),
          prevWeekStart.toISOString(),
          monthStart.toISOString(),
          lastMonthStart.toISOString(),
        ],
      ),
      db.query(
        `
            SELECT id, customer, mode, items, total, status, "scheduledAt", "createdAt"
            FROM orders
            WHERE "tenantId" = $1
              AND ($2::text IS NULL OR "assignedStaffId" = $2)
            ORDER BY "createdAt" DESC
            LIMIT 5
          `,
        [user.tenantId, staffScopeId],
      ),
      /*
       * Newest customers, so the dashboard can show people rather than
       * only a customer count.
       */
      db.query(
        `
            SELECT id, name, phone, "walletBalance", points, "createdAt"
            FROM customers
            WHERE "tenantId" = $1
            ORDER BY "createdAt" DESC
            LIMIT 4
          `,
        [user.tenantId],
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
              COUNT(*)::int AS total,
              COUNT(*) FILTER (
                WHERE "stockQty" <= 0
                  OR ("lowStockThreshold" > 0 AND "stockQty" <= "lowStockThreshold")
              )::int AS low,
              COUNT(*) FILTER (WHERE "expiryDate" IS NOT NULL AND "expiryDate"::date >= CURRENT_DATE AND "expiryDate"::date <= CURRENT_DATE + INTERVAL '7 days')::int AS "expiringSoon",
              COUNT(*) FILTER (WHERE "expiryDate" IS NOT NULL AND "expiryDate"::date < CURRENT_DATE)::int AS expired
            FROM inventory_items
            WHERE "tenantId" = $1
              AND "isActive"
              AND (
                "stockQty" <= 0
                OR ("lowStockThreshold" > 0 AND "stockQty" <= "lowStockThreshold")
                OR ("expiryDate" IS NOT NULL AND "expiryDate"::date <= CURRENT_DATE + INTERVAL '7 days')
              )
          `,
        [user.tenantId],
      ),
      /*
       * The first few items behind those counts, so the dashboard can name
       * what is running out instead of only showing a number.
       */
      db.query(
        `
            SELECT name, "stockQty", "lowStockThreshold", "expiryDate"
            FROM inventory_items
            WHERE "tenantId" = $1
              AND "isActive"
              AND (
                "stockQty" <= 0
                OR ("lowStockThreshold" > 0 AND "stockQty" <= "lowStockThreshold")
                OR ("expiryDate" IS NOT NULL AND "expiryDate"::date <= CURRENT_DATE + INTERVAL '7 days')
              )
            ORDER BY ("stockQty" <= 0) DESC, "expiryDate" ASC NULLS LAST, name ASC
            LIMIT 5
          `,
        [user.tenantId],
      ),
      /*
       * Customer / membership / wallet snapshots. Cheap tenant-scoped
       * aggregates; the UI only renders the ones whose module is active.
       */
      db.query(
        `
            SELECT
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE "createdAt" >= $2)::int AS "newThisMonth",
              COALESCE(SUM("walletBalance"), 0)::float AS "walletBalance",
              COALESCE(SUM(points), 0)::int AS points
            FROM customers
            WHERE "tenantId" = $1
          `,
        [user.tenantId, monthStart.toISOString()],
      ),
      db.query(
        `
            SELECT COUNT(DISTINCT "customerId")::int AS members
            FROM customer_memberships
            WHERE "tenantId" = $1
              AND status = 'active'
          `,
        [user.tenantId],
      ),
      db.query(
        `
            SELECT COUNT(*)::int AS pending
            FROM wallet_topup_requests
            WHERE "tenantId" = $1
              AND status = 'pending'
          `,
        [user.tenantId],
      ),
      db.query(
        `
            SELECT COUNT(*)::int AS open
            FROM return_requests
            WHERE "tenantId" = $1
              AND status IN ('requested', 'approved')
          `,
        [user.tenantId],
      ),
      /*
       * Every scheduled record still waiting for attention, overdue ones
       * included, ordered by the slot they are due (not when they were booked).
       */
      db.query(
        `
            SELECT id, customer, mode, items, total, status, "scheduledAt"
            FROM orders
            WHERE "tenantId" = $1
              AND ($2::text IS NULL OR "assignedStaffId" = $2)
              AND ${UPCOMING_BOOKING_SQL}
              AND ${OPEN_STATUS_SQL}
            ORDER BY NULLIF("scheduledAt", '')::timestamptz ASC
            LIMIT 5
          `,
        [user.tenantId, staffScopeId],
      ),
      /*
       * Fallback for businesses with no open appointments: the latest
       * uncompleted product/service orders.
       */
      db.query(
        `
            SELECT id, customer, mode, items, total, status, "scheduledAt", "createdAt"
            FROM orders
            WHERE "tenantId" = $1
              AND ($2::text IS NULL OR "assignedStaffId" = $2)
              AND ${ORDER_RECORD_SQL}
              AND ${OPEN_STATUS_SQL}
            ORDER BY "createdAt" DESC
            LIMIT 5
          `,
        [user.tenantId, staffScopeId],
      ),
      listNotifications(
        user.tenantId,
        1,
        user.role === "staff" ? user.userId : null,
      ),
    ]);

    const loggedInUser = userResult.rows[0];

    if (!loggedInUser || !tenant) {
      return err("Business not found", 404);
    }

    const stats = productStats.rows[0] || {};
    const resources = resourceStats.rows[0] || {};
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

    const canViewCustomers =
      enabledModules.includes("customers") &&
      hasPermission(user, "customers", "read");
    const canViewInventory =
      enabledModules.includes("inventory") &&
      hasPermission(user, "inventory", "read");

    /* ---------------------------------------------------------
       INVENTORY ALERTS (only when the module is enabled)
    --------------------------------------------------------- */
    let inventoryAlerts = null;

    if (canViewInventory) {
      const inv = inventoryAlertRows.rows[0] || {};

      inventoryAlerts = {
        total: Number(inv.total || 0),
        low: Number(inv.low || 0),
        expiringSoon: Number(inv.expiringSoon || 0),
        expired: Number(inv.expired || 0),
      };
    }

    /*
     * Business-wide money and customer totals are for those allowed to see them: a staff
     * account gets its own assigned work above, and these only with the matching grant.
     */
    const isStaff = user.role === "staff";
    const canViewWallet = !isStaff || (enabledModules.includes("customerWallet") && hasPermission(user, "wallet", "read"));
    const canViewMembers = !isStaff || (enabledModules.includes("membership") && hasPermission(user, "membership", "read"));
    const customers = !isStaff || canViewCustomers ? customerStats.rows[0] || {} : {};
    const members = canViewMembers ? memberStats.rows[0] || {} : {};
    const topups = canViewWallet ? walletTopupStats.rows[0] || {} : {};
    const returns = returnStats.rows[0] || {};

    return json({
      user: loggedInUser,
      /*
       * Token permissions let the dashboard hide links a staff member
       * cannot open. Owners/managers resolve to "everything" on the
       * client through the role, exactly like the sidebar.
       */
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
      tenant,
      inventoryAlerts,
      inventoryItems: canViewInventory ? inventoryAlertItems.rows : [],
      /*
       * Everything an owner would otherwise open three or four pages to
       * check: today's load, what still needs action, who is coming in,
       * and the customer/wallet/membership totals.
       */
      overview: {
        ordersToday: Number(totals.today || 0),
        ordersThisMonth: Number(totals.month || 0),
        recordCounts: {
          today: {
            orders: Number(totals.todayOrders || 0),
            bookings: Number(totals.todayBookings || 0),
          },
          week: {
            orders: Number(totals.weekOrders || 0),
            bookings: Number(totals.weekBookings || 0),
          },
          month: {
            orders: Number(totals.monthOrders || 0),
            bookings: Number(totals.monthBookings || 0),
          },
          all: {
            orders: Number(totals.allOrders || 0),
            bookings: Number(totals.allBookings || 0),
          },
          previous: {
            today: {
              orders: Number(totals.prevTodayOrders || 0),
              bookings: Number(totals.prevTodayBookings || 0),
            },
            week: {
              orders: Number(totals.prevWeekOrders || 0),
              bookings: Number(totals.prevWeekBookings || 0),
            },
            month: {
              orders: Number(totals.prevMonthOrders || 0),
              bookings: Number(totals.prevMonthBookings || 0),
            },
          },
        },
        openOrders: Number(totals.open || 0),
        unpaidOrders: Number(totals.unpaid || 0),
        unpaidAmount: isStaff ? 0 : Number(totals.unpaidAmount || 0),
        upcomingBookings: Number(totals.upcoming || 0),
        openOrderRecords: Number(totals.openOrderRecords || 0),
        lastOrderAt: totals.lastOrderAt || null,
        totalCustomers: isStaff ? 0 : Number(customers.total || 0),
        newCustomers: isStaff ? 0 : Number(customers.newThisMonth || 0),
        walletBalance: canViewWallet ? Number(customers.walletBalance || 0) : 0,
        loyaltyPoints: Number(customers.points || 0),
        activeMembers: Number(members.members || 0),
        pendingTopups: Number(topups.pending || 0),
        openReturns: Number(returns.open || 0),
        unreadNotifications: Number(notificationFeed.unread || 0),
      },
      upcoming: upcomingOrders.rows,
      openOrders: openOrderRows.rows,
      stats: {
        /* The catalogue is not part of a staff member's dashboard. */
        products: isStaff ? 0 : Number(stats.products || 0),
        categories: isStaff ? 0 : Number(stats.categories || 0),
        resources: isStaff ? 0 : Number(resources.resources || 0),
        orders: Number(totals.orders || 0),
        revenue: isStaff
          ? { today: 0, yesterday: 0, week: 0, prevWeek: 0, month: 0, lastMonth: 0, all: 0 }
          : {
              today: Number(revenue.today || 0),
              yesterday: Number(revenue.yesterday || 0),
              week: Number(revenue.week || 0),
              prevWeek: Number(revenue.prevWeek || 0),
              month: Number(revenue.month || 0),
              lastMonth: Number(revenue.lastMonth || 0),
              all: Number(revenue.all || 0),
            },
      },
      recentOrders: recentOrders.rows,
      recentCustomers: canViewCustomers && !isStaff ? recentCustomers.rows : [],
      analytics: isStaff ? { ...analytics, days: [], top: [] } : analytics,
      entitlements,
    });
  } catch (error) {
    console.error("Business dashboard error:", error);
    return err("Failed to load dashboard", 500);
  }
}

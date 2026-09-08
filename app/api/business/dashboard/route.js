import { NextResponse } from "next/server";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { extractToken, verifyToken } from "@/lib/auth";

const json = (data, status = 200) => NextResponse.json(data, { status });

const errorResponse = (message, status = 400) =>
  NextResponse.json({ error: message }, { status });

async function getTenant(db, tenantId) {
  const { rows } = await db.query(
    `
      SELECT
        id,
        slug,
        name,
        tagline,
        logo,
        banner,
        "primaryColor",
        "accentColor",
        "bgTint",
        "whatsappNumber",
        phone,
        email AS "businessEmail",
        address,
        "businessHours",
        "deliveryFee",
        "minOrder",
        "prepTimeMins",
        "socialLinks",
        "seoTitle",
        "seoDesc",
        template
      FROM tenants
      WHERE id = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return rows[0] || null;
}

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
        dayTotals[6 - ageInDays].revenue += Number(order.total || 0);
      }
    }

    if (!Array.isArray(order.items)) {
      continue;
    }

    for (const item of order.items) {
      if (!item?.name) {
        continue;
      }

      const quantity = Number(item.qty || 0);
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

export async function GET(request) {
  const token = extractToken(request);
  const user = verifyToken(token);

  if (!user) {
    return errorResponse("unauthorized", 401);
  }

  const db = getDb();

  try {
    await ensureSchema();

    const analyticsSince = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const [
      userResult,
      tenant,
      productStats,
      orderStats,
      recentOrders,
      analyticsOrders,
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
      getTenant(db, user.tenantId),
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
            SELECT
              COUNT(*)::int AS orders,
              COALESCE(SUM(total), 0)::float AS revenue
            FROM orders
            WHERE "tenantId" = $1
          `,
        [user.tenantId],
      ),
      db.query(
        `
            SELECT id, customer, mode, total, "createdAt"
            FROM orders
            WHERE "tenantId" = $1
            ORDER BY "createdAt" DESC
            LIMIT 5
          `,
        [user.tenantId],
      ),
      db.query(
        `
            SELECT items, total, "createdAt"
            FROM orders
            WHERE "tenantId" = $1
              AND "createdAt" >= $2
            ORDER BY "createdAt" DESC
          `,
        [user.tenantId, analyticsSince],
      ),
    ]);

    const loggedInUser = userResult.rows[0];

    if (!loggedInUser || !tenant) {
      return errorResponse("Business not found", 404);
    }

    const stats = productStats.rows[0] || {};
    const totals = orderStats.rows[0] || {};
    const analytics = buildAnalytics(analyticsOrders.rows);

    return json({
      user: loggedInUser,
      tenant,
      stats: {
        products: Number(stats.products || 0),
        categories: Number(stats.categories || 0),
        orders: Number(totals.orders || 0),
        revenue: Number(totals.revenue || 0),
      },
      recentOrders: recentOrders.rows,
      analytics,
    });
  } catch (error) {
    console.error("Business dashboard error:", error);
    return errorResponse("Failed to load dashboard", 500);
  }
}

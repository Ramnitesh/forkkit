/*
 * Figures for the Reports page. Every query is scoped to one tenant (and
 * optionally one outlet) and a half-open window on the record's creation
 * time. Cancelled records never count; revenue counts completed ones only,
 * like the dashboard.
 */

const IST = "Asia/Kolkata";

const WINDOW = `
  "tenantId" = $1
  AND ($2::text IS NULL OR "outletId" = $2::text)
  AND ($3::timestamptz IS NULL OR "createdAt"::timestamptz >= $3::timestamptz)
  AND ($4::timestamptz IS NULL OR "createdAt"::timestamptz < $4::timestamptz)
  AND LOWER(TRIM(COALESCE(status, ''))) <> 'cancelled'
`;

/* The same window with a table alias, for queries that join. */
const windowFor = (alias) =>
  WINDOW.replace(/"(tenantId|outletId|createdAt)"/g, `${alias}."$1"`).replace(/\bstatus\b/g, `${alias}.status`);

const COMPLETED = `LOWER(TRIM(COALESCE(status, ''))) = 'completed'`;
const ITEMS = `jsonb_array_elements(CASE WHEN jsonb_typeof(items) = 'array' THEN items ELSE '[]'::jsonb END)`;

const num = (value) => Math.round(Number(value || 0) * 100) / 100;

/** Parses a ?from= / ?to= instant; anything unreadable means "no limit". */
export function readInstant(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function salesReport(db, { tenantId, outletId, from, to }) {
  const args = [tenantId, outletId || null, from, to];

  const [summary, days, items] = await Promise.all([
    db.query(
      `SELECT COUNT(*) AS orders,
              COUNT(*) FILTER (WHERE ${COMPLETED}) AS completed,
              COALESCE(SUM(total) FILTER (WHERE ${COMPLETED}), 0) AS revenue
         FROM orders WHERE ${WINDOW}`,
      args,
    ),
    db.query(
      `SELECT to_char(("createdAt"::timestamptz AT TIME ZONE '${IST}')::date, 'YYYY-MM-DD') AS day,
              COUNT(*) AS orders,
              COALESCE(SUM(total) FILTER (WHERE ${COMPLETED}), 0) AS revenue
         FROM orders WHERE ${WINDOW}
        GROUP BY 1 ORDER BY 1`,
      args,
    ),
    db.query(
      `SELECT line->>'name' AS name,
              COALESCE(SUM((line->>'qty')::numeric), 0) AS qty,
              COALESCE(SUM((line->>'unitPrice')::numeric * (line->>'qty')::numeric), 0) AS revenue
         FROM orders, ${ITEMS} AS line
        WHERE ${WINDOW} AND ${COMPLETED} AND COALESCE(line->>'name', '') <> ''
        GROUP BY 1 ORDER BY revenue DESC LIMIT 20`,
      args,
    ),
  ]);

  const row = summary.rows[0] || {};
  const revenue = num(row.revenue);
  const completed = Number(row.completed || 0);

  return {
    orders: Number(row.orders || 0),
    completed,
    revenue,
    average: completed ? num(revenue / completed) : 0,
    byDay: days.rows.map((r) => ({ day: r.day, orders: Number(r.orders), revenue: num(r.revenue) })),
    topItems: items.rows.map((r) => ({ name: r.name, qty: num(r.qty), revenue: num(r.revenue) })),
  };
}

/* What was received, by how: the payment lines on completed records. */
export async function paymentsReport(db, { tenantId, outletId, from, to }) {
  const { rows } = await db.query(
    `SELECT LOWER(COALESCE(p->>'method', 'other')) AS method,
            COUNT(*) AS count,
            COALESCE(SUM((p->>'amount')::numeric), 0) AS amount
       FROM orders,
            jsonb_array_elements(CASE WHEN jsonb_typeof(payments) = 'array' THEN payments ELSE '[]'::jsonb END) AS p
      WHERE ${WINDOW}
      GROUP BY 1 ORDER BY amount DESC`,
    [tenantId, outletId || null, from, to],
  );

  const methods = rows.map((r) => ({ method: r.method, count: Number(r.count), amount: num(r.amount) }));

  return { total: num(methods.reduce((sum, m) => sum + m.amount, 0)), methods };
}

export async function staffReport(db, { tenantId, outletId, from, to }) {
  const args = [tenantId, outletId || null, from, to];

  const [sales, commission] = await Promise.all([
    db.query(
      `SELECT o."assignedStaffId" AS id, COALESCE(u.name, 'Unassigned') AS name,
              COUNT(*) AS orders,
              COALESCE(SUM(o.total) FILTER (WHERE LOWER(TRIM(COALESCE(o.status, ''))) = 'completed'), 0) AS revenue
         FROM orders o LEFT JOIN users u ON u.id = o."assignedStaffId"
        WHERE ${windowFor('o')}
        GROUP BY 1, 2 ORDER BY revenue DESC`,
      args,
    ),
    db.query(
      `SELECT "staffId", COALESCE(SUM(amount) FILTER (WHERE kind IN ('earned', 'reversal')), 0) AS earned
         FROM staff_commission_entries
        WHERE "tenantId" = $1 AND COALESCE(note, '') NOT LIKE 'incentive:%'
          AND ($2::timestamptz IS NULL OR "createdAt"::timestamptz >= $2::timestamptz)
          AND ($3::timestamptz IS NULL OR "createdAt"::timestamptz < $3::timestamptz)
        GROUP BY 1`,
      [tenantId, from, to],
    ),
  ]);

  const earned = new Map(commission.rows.map((r) => [r.staffId, num(r.earned)]));

  return {
    staff: sales.rows.map((r) => ({
      id: r.id,
      name: r.name,
      orders: Number(r.orders),
      revenue: num(r.revenue),
      commission: earned.get(r.id) || 0,
    })),
  };
}

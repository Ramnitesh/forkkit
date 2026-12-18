/*
 * Businesses that signed up for Cashfree through Indocia's partner account.
 * Read-only, for tracking partner commission eligibility. Never selects the
 * businesses' payment keys - only whether keys are connected.
 */
import { json } from "@/api/_lib/platform/shared";

export async function cashfreeOnboardingGet({ db, action }) {
  if (action !== "cashfree-onboarding") return;

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const { rows } = await db.query(
    `
      SELECT
        o."tenantId" AS id,
        o."merchantId",
        o.state,
        o."createdAt" AS "signedUpAt",
        t.name,
        t.slug,
        t.email,
        t.phone,
        (c."tenantId" IS NOT NULL) AS "keysConnected",
        c.environment,
        coalesce(p."paidOrders", 0)::int AS "paidOrdersThisMonth",
        coalesce(p."paidTotal", 0)::float AS "paidTotalThisMonth"
      FROM tenant_cashfree_onboarding o
      LEFT JOIN tenants t ON t.id = o."tenantId"
      LEFT JOIN tenant_cashfree c ON c."tenantId" = o."tenantId"
      LEFT JOIN LATERAL (
        SELECT count(*) AS "paidOrders", sum("paymentAmount") AS "paidTotal"
        FROM orders
        WHERE "tenantId" = o."tenantId"
          AND "paymentStatus" = 'paid'
          AND "paymentType" = 'online'
          AND "createdAt" >= $1
      ) p ON true
      ORDER BY o."createdAt" DESC
      LIMIT 500
    `,
    [monthStart.toISOString()],
  );

  const count = (predicate) => rows.filter(predicate).length;

  return json({
    rows,
    summary: {
      total: rows.length,
      active: count((row) => row.state === "active"),
      pending: count((row) => ["pending", "submitted"].includes(row.state)),
      keysConnected: count((row) => row.keysConnected),
      /* Cashfree pays commission only when 5+ referrals transact in a month. */
      transactingThisMonth: count((row) => row.paidOrdersThisMonth > 0),
    },
  });
}

/*
 * What the storefront needs to draw a customer's QR card: the code, the
 * business name and logo, and the plan they hold now. Null when the business
 * does not have the Customer QR feature.
 */
import { getDb } from "../core/mongodb.js";
import { CUSTOMER_QR_FEATURE_KEY } from "../business/modules.js";
import { tenantHasFeature } from "../growth/feature-access.js";
import { buildCustomerQrCode } from "./customer-qr.mjs";

export async function loadCustomerQrCard(tenantId, customerId) {
  if (!(await tenantHasFeature(tenantId, CUSTOMER_QR_FEATURE_KEY))) return null;

  const db = getDb();

  const { rows: tenantRows } = await db.query(
    `SELECT name, logo, "primaryColor" FROM tenants WHERE id = $1 LIMIT 1`,
    [tenantId],
  );

  /* Dates are ISO text, so comparing them as text compares them as time. */
  const { rows: planRows } = await db.query(
    `
      SELECT mp.name AS "planName", m."expiresAt"
      FROM customer_memberships m
      JOIN membership_plans mp ON mp.id = m."planId"
      WHERE m."customerId" = $1
        AND m."tenantId" = $2
        AND m.status = 'active'
        AND (m."expiresAt" IS NULL OR m."expiresAt" > $3)
      ORDER BY m."createdAt" DESC
      LIMIT 1
    `,
    [customerId, tenantId, new Date().toISOString()],
  );

  return {
    code: buildCustomerQrCode(customerId),
    business: {
      name: tenantRows[0]?.name || "",
      logo: tenantRows[0]?.logo || "",
      primaryColor: tenantRows[0]?.primaryColor || "",
    },
    membership: planRows[0]
      ? { planName: planRows[0].planName, expiresAt: planRows[0].expiresAt || null }
      : null,
  };
}

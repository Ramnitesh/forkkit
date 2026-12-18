/*
 * A business's own Cashfree account. Customer payments go straight to it.
 * The secret is encrypted at rest and only ever read here, on the server.
 */

import { decryptSecret, encryptSecret } from "@/lib/core/secret-box.mjs";

export const CASHFREE_ENVIRONMENTS = ["sandbox", "production"];

/** The keys to call Cashfree with for this business, or null if none saved. */
export async function loadTenantCashfree(db, tenantId) {
  const { rows } = await db.query(
    `SELECT "appId", "secretEnc", environment FROM tenant_cashfree WHERE "tenantId" = $1`,
    [tenantId],
  );

  const row = rows[0];

  if (!row) return null;

  return {
    clientId: row.appId,
    clientSecret: decryptSecret(row.secretEnc),
    environment: row.environment === "production" ? "production" : "sandbox",
  };
}

/** What the dashboard may see: never the secret. */
export async function getTenantCashfreeSummary(db, tenantId) {
  const { rows } = await db.query(
    `SELECT "appId", environment, "verifiedAt" FROM tenant_cashfree WHERE "tenantId" = $1`,
    [tenantId],
  );

  const row = rows[0];

  if (!row) return { connected: false };

  return {
    connected: true,
    appId: row.appId,
    environment: row.environment,
    verifiedAt: row.verifiedAt,
  };
}

export async function saveTenantCashfree(db, tenantId, { appId, secret, environment }) {
  await db.query(
    `
      INSERT INTO tenant_cashfree ("tenantId", "appId", "secretEnc", environment, "verifiedAt")
      VALUES ($1, $2, $3, $4, now())
      ON CONFLICT ("tenantId") DO UPDATE
      SET "appId" = EXCLUDED."appId",
          "secretEnc" = EXCLUDED."secretEnc",
          environment = EXCLUDED.environment,
          "verifiedAt" = now(),
          "updatedAt" = now()
    `,
    [tenantId, appId, encryptSecret(secret), environment],
  );

  await setConnectedFlag(db, tenantId, true);
}

export async function removeTenantCashfree(db, tenantId) {
  await db.query(`DELETE FROM tenant_cashfree WHERE "tenantId" = $1`, [tenantId]);
  await setConnectedFlag(db, tenantId, false);
}

/*
 * `paymentSettings.online.connected` lets the synchronous settings helpers
 * and the storefront know a business can collect, without reading the secret.
 * Only this module writes it (the tenant settings route keeps the stored
 * value), and disconnecting also switches online payment off.
 */
async function setConnectedFlag(db, tenantId, connected) {
  await db.query(
    `
      UPDATE tenants
      SET "paymentSettings" = jsonb_set(
        jsonb_set(coalesce("paymentSettings", '{}'::jsonb), '{online}',
          coalesce("paymentSettings"->'online', '{}'::jsonb), true),
        '{online}',
        coalesce("paymentSettings"->'online', '{}'::jsonb)
          || jsonb_build_object('connected', $2::boolean)
          || CASE WHEN $2::boolean THEN '{}'::jsonb ELSE '{"enabled": false}'::jsonb END,
        true
      )
      WHERE id = $1
    `,
    [tenantId, connected],
  );
}

/*
 * Our cached copy of a business's WhatsApp connection. The platform is the
 * source of truth; a callback or a fresh GET overwrites this row.
 */
import { getDb } from "@/lib/core/mongodb";

const DISCONNECTED = {
  status: "disconnected",
  readiness: null,
  requiredAction: null,
  messagingTier: null,
  qualityRating: null,
};

export async function getStoredConnection(tenantId) {
  const { rows } = await getDb().query(
    `SELECT status, readiness, "requiredAction", "messagingTier", "qualityRating"
       FROM tenant_whatsapp_connections WHERE "tenantId" = $1`,
    [tenantId],
  );

  return rows[0] || DISCONNECTED;
}

/** Fields missing from `next` keep their stored value, except readiness. */
export async function saveConnection(tenantId, next) {
  const status = String(next?.status || "disconnected");
  const now = new Date().toISOString();

  await getDb().query(
    `INSERT INTO tenant_whatsapp_connections
       ("tenantId", status, readiness, "requiredAction", "messagingTier", "qualityRating", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT ("tenantId") DO UPDATE SET
       status = EXCLUDED.status,
       readiness = EXCLUDED.readiness,
       "requiredAction" = COALESCE(EXCLUDED."requiredAction", CASE WHEN EXCLUDED.status = tenant_whatsapp_connections.status THEN tenant_whatsapp_connections."requiredAction" END),
       "messagingTier" = COALESCE(EXCLUDED."messagingTier", tenant_whatsapp_connections."messagingTier"),
       "qualityRating" = COALESCE(EXCLUDED."qualityRating", tenant_whatsapp_connections."qualityRating"),
       "updatedAt" = EXCLUDED."updatedAt"`,
    [
      tenantId,
      status,
      next?.readiness ?? null,
      next?.requiredAction ?? null,
      next?.messagingTier ?? null,
      next?.qualityRating ?? null,
      now,
    ],
  );
}

/** True when this callback id was already handled; records it otherwise. */
export async function claimCallback(webhookId) {
  const { rowCount } = await getDb().query(
    `INSERT INTO whatsapp_callback_events ("webhookId", "receivedAt")
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [webhookId, new Date().toISOString()],
  );

  return rowCount === 0;
}

export async function recordOptOut(tenantId, phone) {
  await getDb().query(
    `INSERT INTO whatsapp_opt_outs ("tenantId", phone, "createdAt")
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [tenantId, phone, new Date().toISOString()],
  );
}

export async function isOptedOut(tenantId, phone) {
  const { rows } = await getDb().query(
    `SELECT 1 FROM whatsapp_opt_outs WHERE "tenantId" = $1 AND phone = $2`,
    [tenantId, phone],
  );

  return rows.length > 0;
}

/** Let the platform's retry through when handling failed after the claim. */
export async function releaseCallback(webhookId) {
  await getDb().query(`DELETE FROM whatsapp_callback_events WHERE "webhookId" = $1`, [webhookId]);
}

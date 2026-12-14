/*
 * A feature the platform prices at zero has nothing to pay and nothing for an
 * admin to verify, so the owner turns it on directly. Everything that costs
 * money still goes through a payment request (lib/growth/feature-payments.js).
 */
import { getDb } from "../core/mongodb.js";
import { isBaseFeature } from "../business/modules.js";
import { getFeatureRecord } from "./feature-catalog.js";
import { activateFeature } from "./feature-activation.js";
import { expireStaleActivations } from "./feature-access.js";

/**
 * The price and availability are read from the catalog here, never taken from
 * the caller. Returns { ok, activation } or { ok: false, error }.
 */
export async function addFreeFeature({ tenantId, featureKey, userId = null }) {
  const feature = await getFeatureRecord(featureKey);

  if (!feature) return { ok: false, error: "Unknown feature" };

  if (feature.isBase || isBaseFeature(featureKey)) {
    return { ok: false, error: `${feature.label} is always included.` };
  }

  if (feature.status !== "available") {
    return { ok: false, error: `${feature.label} is not available right now.` };
  }

  if (Number(feature.yearlyPrice || 0) > 0) {
    return { ok: false, error: `${feature.label} is a paid feature.` };
  }

  await expireStaleActivations(tenantId);

  const { rows } = await getDb().query(
    `
      SELECT status, source
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
      LIMIT 1
    `,
    [tenantId, featureKey],
  );

  const existing = rows[0];

  /* Never rewrite a running row: it may hold the record of a payment. */
  if (existing?.status === "active") {
    return { ok: false, error: `${feature.label} is already on.` };
  }

  /* The owner cannot turn off an admin grant, so this one was revoked. */
  if (existing?.status === "deactivated" && existing.source === "admin") {
    return {
      ok: false,
      error: `${feature.label} was turned off by the platform. Please contact support.`,
    };
  }

  return activateFeature({
    tenantId,
    featureKey,
    source: "tenant",
    paymentType: "free",
    activatedBy: userId,
    amount: 0,
    lifetime: true,
  });
}

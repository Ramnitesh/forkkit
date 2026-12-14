/*
 * Activating, renewing, granting and switching off a tenant's feature.
 */
import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import { FEATURES, CATALOG_250_KEY, UNLIMITED_CATALOG_KEY, isBaseFeature } from "../business/modules.js";
import { getFeatureRecord, getRequiredFeatureKeys } from "./feature-catalog.js";
import {
  expireStaleActivations,
  getMissingPrerequisites,
  getActiveFeatures,
  syncTenantFeatureCache,
} from "./feature-access.js";

/**
 * Activate (or renew) a feature for a tenant.
 *
 * source:
 *   'payment' - a verified payment. feature_payment_requests was
 *               approved by a platform admin; `amount` is the money
 *               actually received and `paymentRef` the UTR.
 *   'admin'   - granted directly by a platform admin who already
 *               collected and verified the money offline.
 *   'plan'    - materialized automatically by a paid subscription
 *               plan (premiumStorefront + unlimitedCatalog). A
 *               downgrade deactivates only these rows, so add-ons the
 *               tenant purchased separately keep running.
 *   'tenant'  - legacy/unpaid self-serve. No longer reachable through
 *               the API; kept so the engine stays generic and
 *               grandfathered rows keep their original provenance.
 *
 * paymentType: 'manual' (UPI recorded by the owner), 'online',
 * 'admin-manual', or 'comp' for a deliberate no-cost grant (which
 * requires an adminNote, and is recorded as a comp, not a payment).
 *
 * `amount` overrides the catalog price - always pass the amount that
 * was actually paid. When omitted it falls back to the catalog price
 * for a tenant activation and 0 for an admin grant.
 *
 * `client` runs the writes inside a caller's transaction, so approving
 * a multi-feature bundle is all-or-nothing. The enabledModules mirror
 * is deliberately NOT synced when a client is passed: the cache read
 * would use a different connection and miss uncommitted rows, so the
 * caller syncs once after it commits.
 *
 * Renewal stacks on the current expiry instead of losing days.
 * `lifetime` stores no expiry, for a feature added at no cost.
 *
 * Returns { ok, activation } or { ok: false, error }.
 */
export async function activateFeature({
  tenantId,
  featureKey,
  paymentType = "manual",
  paymentRef = null,
  activatedBy = null,
  source = null,
  adminNote = null,
  amount = null,
  client = null,
  lifetime = false,
}) {
  const feature = await getFeatureRecord(featureKey);

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  const effectiveSource = source || "tenant";

  const isAdminGrant = effectiveSource === "admin";

  /*
   * 'disabled' is the global kill switch - nobody may activate it.
   * 'hidden' just means off the marketplace, so a tenant that already
   * holds it can still renew, and a payment the admin has verified may
   * still be approved. Only an unverified self-serve attempt is
   * refused outright.
   */
  if (feature.status === "disabled") {
    return { ok: false, error: `${feature.label} is currently disabled by the platform.` };
  }

  if (effectiveSource === "tenant" && feature.status === "hidden") {
    return { ok: false, error: `${feature.label} is not available right now.` };
  }

  /*
   * Catalog tiers supersede each other. Unlimited can always be
   * activated (it is the upgrade path from 250), but selling the capped
   * tier on top of unlimited would charge for a lower cap.
   */
  if (featureKey === CATALOG_250_KEY) {
    const active = await getActiveFeatures(tenantId, client || null);

    if (active.includes(UNLIMITED_CATALOG_KEY)) {
      return {
        ok: false,
        error:
          "Unlimited Category/Product Management is already active - the capped tier is not needed.",
      };
    }
  }

  /*
   * Prerequisites (customerWallet and membership both need the customer
   * directory). Enforced for every source, admin included: the rule is
   * about what the feature is coherent without, not about who is paying.
   * An admin activating a bundle must therefore include the prerequisite
   * in the same bundle.
   */
  const missing = await getMissingPrerequisites(
    tenantId,
    featureKey,
    [],
    client || null,
  );

  if (missing.length) {
    return {
      ok: false,
      error: `${feature.label} needs ${missing.join(" and ")} to be active first.`,
    };
  }

  await expireStaleActivations(tenantId);

  const db = client || getDb();

  const now = new Date();

  /*
   * The recorded amount always wins over the catalog price: a discount
   * or a partial payment is real money, and the activation row is the
   * ledger of what was collected.
   */
  /*
   * The recorded amount always wins over the catalog price: a discount
   * or a partial payment is real money, and the activation row is the
   * ledger of what was collected.
   *
   * The null/undefined/"" guard is load-bearing. Number(null) and
   * Number("") are both 0 rather than NaN, so without it a caller that
   * simply omits the amount would book a silent zero-amount grant
   * instead of falling through to the catalog price.
   */
  const hasRecordedAmount =
    amount !== null && amount !== undefined && String(amount).trim() !== "";

  const recordedAmount = Number(amount);

  const chargeAmount =
    hasRecordedAmount && Number.isFinite(recordedAmount)
      ? Math.max(0, recordedAmount)
      : isAdminGrant
        ? 0
        : Math.max(0, Number(feature.yearlyPrice || 0));

  /*
   * Any prior row? (active, expired or deactivated - the unique index
   * allows only one per tenant+feature, so re-activation UPDATES it
   * instead of inserting.)
   */
  const { rows: existingRows } = await db.query(
    `
      SELECT id, status, "expiresAt"
      FROM feature_activations
      WHERE "tenantId" = $1
        AND "featureKey" = $2
      LIMIT 1
    `,
    [tenantId, featureKey],
  );

  const existing = existingRows[0] || null;

  /*
   * Renewal stacking: when the current window is still active and in
   * the future, the new year starts where it ends - no lost days.
   */
  let startedAt = now;

  if (existing && existing.status === "active" && existing.expiresAt) {
    const previous = new Date(existing.expiresAt);

    if (!Number.isNaN(previous.getTime()) && previous > now) {
      startedAt = previous;
    }
  }

  const yearOn = new Date(startedAt);

  yearOn.setDate(yearOn.getDate() + 365);

  const expiresAt = lifetime ? null : yearOn.toISOString();

  if (existing) {
    /*
     * Renewal / re-activation: revive the same row.
     */
    await db.query(
      `
        UPDATE feature_activations
        SET
          status = 'active',
          "startedAt" = $3,
          "expiresAt" = $4,
          amount = $5,
          "paymentType" = $6,
          "paymentRef" = $7,
          "activatedBy" = $8,
          source = $9,
          "adminNote" = $10,
          "updatedAt" = $11
        WHERE id = $1 AND "tenantId" = $2
      `,
      [
        existing.id,
        tenantId,
        startedAt.toISOString(),
        expiresAt,
        chargeAmount,
        paymentType,
        paymentRef,
        activatedBy,
        effectiveSource,
        adminNote,
        now.toISOString(),
      ],
    );

    if (!client) await syncTenantFeatureCache(tenantId);

    return {
      ok: true,
      renewed: true,
      activation: {
        id: existing.id,
        featureKey,
        startedAt: startedAt.toISOString(),
        expiresAt,
        amount: chargeAmount,
      },
    };
  }

  const id = uuid();

  await db.query(
    `
      INSERT INTO feature_activations (
        id, "tenantId", "featureKey", status,
        "startedAt", "expiresAt", amount,
        "paymentType", "paymentRef", "activatedBy",
        source, "adminNote",
        "createdAt", "updatedAt"
      )
      VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
    `,
    [
      id,
      tenantId,
      featureKey,
      startedAt.toISOString(),
      expiresAt,
      chargeAmount,
      paymentType,
      paymentRef,
      activatedBy,
      effectiveSource,
      adminNote,
      now.toISOString(),
    ],
  );

  if (!client) await syncTenantFeatureCache(tenantId);

  return {
    ok: true,
    activation: {
      id,
      featureKey,
      startedAt: startedAt.toISOString(),
      expiresAt,
      amount: chargeAmount,
    },
  };
}

/**
 * Turn a feature off at the tenant's request. The row is kept with
 * status 'deactivated' so history (and renewal) stays available.
 *
 * Rows granted by a platform admin are locked: the tenant manages
 * what it paid for, the platform controls what it granted. Admins
 * revoke those through revokeFeature instead.
 */
export async function deactivateFeature(
  tenantId,
  featureKey,
  { byAdmin = false, client = null } = {},
) {
  if (isBaseFeature(featureKey)) {
    return { ok: false, error: "Customer Login is always included" };
  }

  /*
   * Refuse to switch off a feature others depend on. Deactivating
   * `customers` while Membership is live would leave the tenant paying
   * for a membership it can no longer service, with no warning - the
   * forward prerequisite check can't help because each activation is
   * individually valid. Naming the blockers keeps the message actionable.
   */
  const active = await getActiveFeatures(tenantId);

  const dependents = Object.keys(FEATURES).filter((key) => {
    if (!active.includes(key)) return false;

    return getRequiredFeatureKeys(key).includes(featureKey);
  });

  if (dependents.length) {
    const labels = dependents.map(
      (key) => FEATURES[key]?.label || key,
    );

    return {
      ok: false,
      error: `Turn off ${labels.join(" and ")} first - ${
        dependents.length === 1 ? "it depends" : "they depend"
      } on ${FEATURES[featureKey]?.label || featureKey}.`,
    };
  }

  await ensureSchema();

  const db = client || getDb();

  const { rowCount } = await db.query(
    `
      UPDATE feature_activations
      SET status = 'deactivated', "updatedAt" = $3
      WHERE "tenantId" = $1
        AND "featureKey" = $2
        AND status = 'active'
        AND ($4::boolean = true OR source <> 'admin')
    `,
    [tenantId, featureKey, new Date().toISOString(), byAdmin],
  );

  if (!rowCount) {
    return { ok: false, error: "Feature is not active" };
  }

  if (!client) await syncTenantFeatureCache(tenantId);

  return { ok: true };
}

/**
 * Platform grant / revoke for one tenant. Thin wrappers over the
 * engine so the platform route stays a dispatcher.
 *
 * A grant always needs payment proof, because granting IS how a
 * payment becomes access. Two accepted forms:
 *
 *   paid  - a UTR/reference plus the amount received. The normal case
 *           when the admin collected the money themselves.
 *   comp  - a deliberate no-cost grant (partner, test account). Records
 *           amount 0 and REQUIRES a note explaining why, so the audit
 *           log distinguishes a comp from a payment.
 *
 * There is no silent zero-amount grant: an admin who has neither a
 * reference nor a reason is refusing to say what the grant is.
 */
export async function grantFeature({
  tenantId,
  featureKey,
  adminId,
  adminNote = null,
  amount = null,
  paymentRef = null,
  isComp = false,
}) {
  const ref = paymentRef ? String(paymentRef).trim() : "";
  const note = adminNote ? String(adminNote).trim() : "";

  if (isComp) {
    if (!note) {
      return {
        ok: false,
        error: "A comp needs a note explaining why no payment was taken.",
      };
    }

    return activateFeature({
      tenantId,
      featureKey,
      paymentType: "comp",
      paymentRef: null,
      activatedBy: adminId || null,
      source: "admin",
      adminNote: note,
      amount: 0,
    });
  }

  if (!ref) {
    return {
      ok: false,
      error:
        "A payment reference (UPI UTR / transaction ID) is required, or mark this as a comp with a note.",
    };
  }

  const feature = await getFeatureRecord(featureKey);

  if (!feature) {
    return { ok: false, error: "Unknown feature" };
  }

  /*
   * The admin may record a discount or a partial payment, so the amount
   * is whatever was collected. Only fall back to the catalog price when
   * no amount was supplied at all.
   *
   * The explicit null/undefined/"" test matters: Number(null) and
   * Number("") are both 0, not NaN, so a "no amount given" would be
   * read as a zero-amount payment and silently book a free grant.
   */
  const hasRecordedAmount =
    amount !== null && amount !== undefined && String(amount).trim() !== "";

  const recorded = Number(amount);

  const chargeAmount =
    hasRecordedAmount && Number.isFinite(recorded) && recorded >= 0
      ? recorded
      : Math.max(0, Number(feature.yearlyPrice || 0));

  return activateFeature({
    tenantId,
    featureKey,
    paymentType: "admin-manual",
    paymentRef: ref,
    activatedBy: adminId || null,
    source: "admin",
    adminNote: note || null,
    amount: chargeAmount,
  });
}

export async function revokeFeature({ tenantId, featureKey }) {
  return deactivateFeature(tenantId, featureKey, { byAdmin: true });
}

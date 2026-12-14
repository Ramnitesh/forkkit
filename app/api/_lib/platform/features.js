/*
 * Feature catalog, per-store features and feature requests. Platform admin actions, called from
 * app/api/(private)/platform/route.js after it has checked the permission.
 * A handler returns nothing when the action is not one of its own.
 */
import {
  getPlatformFeatureCatalog,
  getFeatureRecord,
  updateFeature,
  setFeatureAvailability,
  grantFeature,
  revokeFeature,
} from "@/lib/growth/features";
import { logPlatformAction, PLATFORM_AUDIT_ACTIONS } from "@/lib/platform/platform-audit";
import {
  getFeatureRequests,
  countPendingFeatureRequests,
  approveFeatureRequest,
  rejectFeatureRequest,
} from "@/lib/growth/feature-payments";
import { BASE_FEATURE_KEY, STOREFRONT_PRO_KEY } from "@/lib/business/modules";
import { json, normalizeText } from "@/api/_lib/platform/shared";

export async function featuresGet(context) {
  const { url, db, action, tenantId } = context;

  /* =====================================================
     FEATURE CATALOG + PRICING

     The admin view of the Features marketplace: every feature
     with its price, global availability and how many tenants
     currently hold it. Powers /platform/features.
  ===================================================== */

  if (action === "features") {
    const catalog = await getPlatformFeatureCatalog();

    return json({
      features: catalog,
      baseFeatureKey: BASE_FEATURE_KEY,
      statuses: ["available", "hidden", "disabled"],
    });
  }

  /* =====================================================
     SINGLE TENANT'S FEATURES

     Per-tenant override grid inside the tenant modal - the same
     payload the tenant sees on its own Features page, but with
     hidden/disabled features included so an admin can see and
     revoke what the platform turned off.
  ===================================================== */

  if (action === "tenant-features") {
    const tenantId = url.searchParams.get("tenantId");

    if (!tenantId) {
      return json({ error: "tenantId is required." }, 400);
    }

    const { rows: tenantRows } = await db.query(
      `
          SELECT id, name, slug, status, "suspensionReason"
          FROM tenants
          WHERE id = $1
          LIMIT 1
        `,
      [tenantId],
    );

    if (!tenantRows[0]) {
      return json({ error: "Tenant not found." }, 404);
    }

    const catalog = await getPlatformFeatureCatalog();

    /*
     * Storefront Pro's card price lives on the plans, not the catalog:
     * it is billed through subscription_plans, so the cheapest paid
     * plan is its advertised "from" price (the static catalog anchor
     * only applies when no paid plan exists).
     */
    const { rows: priceRows } = await db.query(
      `
          SELECT MIN(price)::numeric AS "minPaidPrice"
          FROM subscription_plans
          WHERE active = TRUE
            AND price > 0
        `,
    );

    const minPaidPrice = Number(priceRows[0]?.minPaidPrice || 0);

    const { rows: activationRows } = await db.query(
      `
          SELECT
            "featureKey", status, "startedAt", "expiresAt",
            amount, "paymentType", "paymentRef", source, "adminNote"
          FROM feature_activations
          WHERE "tenantId" = $1
        `,
      [tenantId],
    );

    const byKey = Object.fromEntries(
      activationRows.map((row) => [row.featureKey, row]),
    );

    return json({
      tenant: tenantRows[0],
      features: catalog.map((feature) => {
        const activation = byKey[feature.key] || null;

        return {
          ...feature,
          yearlyPrice:
            feature.key === STOREFRONT_PRO_KEY && minPaidPrice > 0
              ? minPaidPrice
              : feature.yearlyPrice,
          state: activation
            ? activation.status === "active"
              ? "active"
              : activation.status
            : "available",
          activation: activation
            ? {
                status: activation.status,
                startedAt: activation.startedAt,
                expiresAt: activation.expiresAt,
                amount: Number(activation.amount || 0),
                paymentType: activation.paymentType,
                paymentRef: activation.paymentRef,
                source: activation.source || "tenant",
                adminNote: activation.adminNote || null,
              }
            : null,
        };
      }),
      baseFeatureKey: BASE_FEATURE_KEY,
    });
  }

  /* =====================================================
     FEATURE PAYMENT REQUESTS

     The queue that stands between "tenant paid" and "tenant has
     access". Separate from subscription-payment-requests because
     features are priced individually from the `features` table,
     not from a plan.
  ===================================================== */

  if (action === "feature-requests") {
    /*
     * The filter is `status`, not `action` - `action` already names
     * the dispatcher verb, the same collision the audit log hit.
     */
    const status = url.searchParams.get("status") || "pending";

    const [requests, pendingCount] = await Promise.all([
      getFeatureRequests({
        status,
        limit: url.searchParams.get("limit") || 100,
      }),
      countPendingFeatureRequests(),
    ]);

    return json({ requests, pendingCount, status });
  }
}

export async function featuresPut(context) {
  const { request, body, auth, db, action, tenantId } = context;

  /* =====================================================
     FEATURE PRICING

     Edit the admin-owned fields of a feature. Availability is a
     separate action so the audit log distinguishes "we repriced
     it" from "we turned it off".
  ===================================================== */

  if (action === "update-feature") {
    const featureKey = normalizeText(body.featureKey);

    if (!featureKey) {
      return json({ error: "featureKey is required." }, 400);
    }

    const before = await getPlatformFeatureCatalog().then((catalog) =>
      catalog.find((feature) => feature.key === featureKey),
    );

    const result = await updateFeature(featureKey, {
      label: body.label,
      description: body.description,
      icon: body.icon,
      yearlyPrice: body.yearlyPrice,
      sortOrder: body.sortOrder,
    });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    /*
     * Log only the fields that actually moved, so the entry reads
     * as a diff rather than a full snapshot.
     */
    const changes = {};

    for (const field of [
      "label",
      "description",
      "icon",
      "yearlyPrice",
      "sortOrder",
    ]) {
      const next = result.feature[field] ?? null;
      const previous = before?.[field] ?? null;

      if (String(next) !== String(previous)) {
        changes[field] = { from: previous, to: next };
      }
    }

    if (Object.keys(changes).length) {
      await logPlatformAction({
        action: PLATFORM_AUDIT_ACTIONS.feature_update,
        user: auth.user,
        targetType: "feature",
        targetId: featureKey,
        targetLabel: result.feature.label,
        summary: `Updated ${result.feature.label}`,
        detail: { changes },
      });
    }

    return json({ success: true, feature: result.feature });
  }

  /* =====================================================
     FEATURE AVAILABILITY

     available - in the marketplace
     hidden    - not purchasable, existing activations keep working
     disabled  - global kill switch, off for every tenant now
  ===================================================== */

  if (action === "set-feature-availability") {
    const featureKey = normalizeText(body.featureKey);
    const status = normalizeText(body.status);

    if (!featureKey) {
      return json({ error: "featureKey is required." }, 400);
    }

    const result = await setFeatureAvailability(featureKey, status);

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action: PLATFORM_AUDIT_ACTIONS.feature_availability,
      user: auth.user,
      targetType: "feature",
      targetId: featureKey,
      targetLabel: result.feature.label,
      summary: `${result.feature.label} set to ${status}`,
      detail: { status, affectedTenants: result.affectedTenants },
    });

    return json({
      success: true,
      feature: result.feature,
      affectedTenants: result.affectedTenants,
    });
  }

  /* =====================================================
     PER-TENANT FEATURE OVERRIDE

     Grant or revoke a feature for one store, outside the
     tenant's own Features page. Grants are recorded at zero with
     source='admin' and an audit note - used for comps and for
     payments taken offline.
  ===================================================== */

  /* =====================================================
     REVIEW A FEATURE PAYMENT REQUEST

     Approve = the money is confirmed, so the features switch on
     (atomically, as a bundle). Reject = nothing activates and the
     tenant is told why, so they can fix it and pay again.
  ===================================================== */

  if (action === "review-feature-request") {
    const requestId = normalizeText(body.requestId);
    const decision = normalizeText(body.decision);
    const note = normalizeText(body.note) || null;
    const reason = normalizeText(body.reason) || null;

    if (!requestId) {
      return json({ error: "requestId is required." }, 400);
    }

    if (!["approve", "reject"].includes(decision)) {
      return json({ error: "decision must be 'approve' or 'reject'." }, 400);
    }

    const result =
      decision === "approve"
        ? await approveFeatureRequest({
            requestId,
            admin: auth.user,
            adminNote: note,
          })
        : await rejectFeatureRequest({
            requestId,
            admin: auth.user,
            reason,
          });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    return json({
      success: true,
      message:
        decision === "approve"
          ? `Approved - ${result.activations?.length || 0} feature(s) are now active.`
          : "Request rejected. The tenant can submit a new payment.",
      request: result.request,
      activations: result.activations || null,
    });
  }

  if (action === "set-tenant-feature") {
    const featureKey = normalizeText(body.featureKey);
    const operation = normalizeText(body.operation);
    const adminNote = body.adminNote ? String(body.adminNote).trim() : null;

    if (!tenantId) {
      return json({ error: "tenantId is required." }, 400);
    }

    if (!featureKey) {
      return json({ error: "featureKey is required." }, 400);
    }

    /*
     * Note: the sub-operation is `operation`, not a second `action`
     * - `action` already names the dispatcher verb, and a duplicate
     * key in the JSON body would silently win over it.
     */
    if (!["activate", "deactivate"].includes(operation)) {
      return json(
        { error: "operation must be 'activate' or 'deactivate'." },
        400,
      );
    }

    const { rows: tenantRows } = await db.query(
      `
          SELECT id, name FROM tenants WHERE id = $1 LIMIT 1
        `,
      [tenantId],
    );

    if (!tenantRows[0]) {
      return json({ error: "Tenant not found." }, 404);
    }

    const feature = await getFeatureRecord(featureKey);

    if (!feature) {
      return json({ error: "Unknown feature." }, 400);
    }

    /*
     * Granting IS how a payment becomes access, so it carries proof.
     * `isComp` is the deliberate no-cost path and must come with a
     * note; grantFeature enforces both and explains the refusal.
     */
    const paymentRef = normalizeText(body.paymentRef) || null;
    const isComp = body.isComp === true || body.isComp === "true";

    const result =
      operation === "activate"
        ? await grantFeature({
            tenantId,
            featureKey,
            adminId: auth.user.id || auth.user.userId || null,
            adminNote,
            paymentRef,
            amount: body.amount,
            isComp,
          })
        : await revokeFeature({ tenantId, featureKey });

    if (!result.ok) {
      return json({ error: result.error }, 400);
    }

    await logPlatformAction({
      action:
        operation === "activate"
          ? PLATFORM_AUDIT_ACTIONS.feature_grant
          : PLATFORM_AUDIT_ACTIONS.feature_revoke,
      user: auth.user,
      targetType: "tenant",
      targetId: tenantId,
      targetLabel: tenantRows[0].name,
      summary: `${operation === "activate" ? "Granted" : "Revoked"} ${feature.label} for ${tenantRows[0].name}`,
      detail: {
        featureKey,
        featureLabel: feature.label,
        note: adminNote,
        isComp,
        paymentRef,
        amount: result.activation?.amount ?? null,
        expiresAt: result.activation?.expiresAt || null,
      },
    });

    return json({ success: true, ...result });
  }
}

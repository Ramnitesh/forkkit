import { ensureSchema } from "@/lib/core/mongodb";

import { json, refuseBody } from "@/api/_lib/helpers";
import { requireAuth } from "@/api/_lib/auth";
import { getTenantFeatureStates, deactivateFeature } from "@/lib/growth/features";
import {
  createFeatureRequest,
  getTenantFeaturePaymentHistory,
  getTenantPendingFeatureRequests,
  getFeatureBundlePrice,
} from "@/lib/growth/feature-payments";
import { purchaseFeaturesWithCashfree } from "@/lib/growth/feature-online-payment";
import { getCouponDiscount } from "@/lib/growth/coupon-codes";
import { logTenantActivity } from "@/lib/platform/platform-analytics";
import { addFreeFeature } from "@/lib/growth/feature-free";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/*
 * =========================================================
 * FEATURES MARKETPLACE

 * The plan layer was removed and every entitlement is now a
 * feature. This route is the tenant-side counterpart of
 * /platform/features: it reads the catalog joined with the
 * tenant's activation rows (state, expiry, payment reference)
 * and records the mutations the Features page performs - a
 * payment request for a bundle, turning on a free feature, and
 * switching a feature off.
 *
 * Reads are for the Features page only, so staff cannot browse
 * billing or the marketplace. Staff pages gate on the tenant's
 * enabled modules from /api/business/me instead. Mutations spend
 * or revoke money, so they remain owner-only.
 * =========================================================
 */

const FEATURE_READ_ROLES = ["owner", "manager", "super_admin"];

const FEATURE_BILLING_ROLES = ["owner", "super_admin"];

/** GET /api/business/features - catalog + per-tenant activation state. */
export async function GET(request) {
  try {
    await ensureSchema();

    const url = new URL(request.url);

    const action = url.searchParams.get("action") || "states";

    if (action === "billing-history") {
      const { user, error } = await requireAuth(request, FEATURE_READ_ROLES);

      if (error) return error;

      if (!user.tenantId) {
        return json({ error: "Business account is required." }, 403);
      }

      const history = await getTenantFeaturePaymentHistory(user.tenantId);

      return json({ history });
    }

    /*
     * Pricing a coupon against the cart is a billing read: it can
     * reveal a platform code's discount, so it stays owner-only.
     */
    if (action === "validate-coupon") {
      const { error } = await requireAuth(request, FEATURE_BILLING_ROLES);

      if (error) return error;

      const code = url.searchParams.get("code");

      const featureKeys = String(url.searchParams.get("featureKeys") || "")
        .split(",")
        .map((key) => String(key || "").trim())
        .filter(Boolean);

      if (!featureKeys.length) {
        return json({ error: "Choose at least one feature." }, 400);
      }

      const priced = await getFeatureBundlePrice(featureKeys);

      if (!priced.ok) {
        return json({ error: priced.error }, 400);
      }

      const discount = await getCouponDiscount(code, priced.amount);

      if (!discount) {
        return json({ error: "Invalid or expired coupon code." }, 400);
      }

      return json({ baseAmount: priced.amount, discount });
    }

    const { user, error } = await requireAuth(request, FEATURE_READ_ROLES);

    if (error) return error;

    const tenantId = user.tenantId;

    if (!tenantId) {
      return json({ error: "Business account is required." }, 403);
    }

    const pendingRequests = await getTenantPendingFeatureRequests(tenantId);
    const pendingKeys = [
      ...new Set(pendingRequests.flatMap((item) => item.featureKeys)),
    ];

    const features = await getTenantFeatureStates(tenantId, pendingKeys);

    return json({ features, pendingRequests });
  } catch (error) {
    console.error("BUSINESS FEATURES GET ERROR:", error);

    return json(
      { error: error?.message || "Unable to load features." },
      500,
    );
  }
}

/** POST /api/business/features - request a bundle, add a free feature or switch one off. */
export async function POST(request) {
  try {
    await ensureSchema();

    const { user, error } = await requireAuth(request, FEATURE_BILLING_ROLES);

    if (error) return error;

    const tenantId = user.tenantId;

    if (!tenantId) {
      return json({ error: "Business account is required." }, 403);
    }

    const body = await request.json();
    const invalid = refuseBody(privateBodies.featurePurchase, body);
    if (invalid) return invalid;

    const action = body.action;

    /* =====================================================
       REQUEST A FEATURE BUNDLE

       There is deliberately no instant activation of anything
       that costs money. A paid feature switches on only after a
       platform admin confirms the payment, so the tenant's job
       here is to submit proof, not to grant themselves access.
    ===================================================== */

    if (action === "request-feature") {
      /*
       * The coupon code is optional and re-priced server-side
       * inside createFeatureRequest against the catalog total -
       * a stale or forged client discount cannot survive it.
       */
      /*
       * Paid online: the system checks the payment with Cashfree and
       * approves it on the spot. UPI proof still waits for an admin.
       */
      const online = body.cashfreeOrderId
        ? await purchaseFeaturesWithCashfree({
            tenantId,
            featureKeys: body.featureKeys,
            couponCode: body.couponCode,
            cashfreeOrderId: body.cashfreeOrderId,
          })
        : null;

      const result =
        online ||
        (await createFeatureRequest({
          tenantId,
          featureKeys: body.featureKeys,
          upiTransactionId: body.upiTransactionId,
          paymentScreenshot: body.paymentScreenshot,
          couponCode: body.couponCode,
        }));

      if (!result.ok) {
        return json(
          { error: result.error, request: result.request || null },
          online ? result.status : 400,
        );
      }

      logTenantActivity({
        tenantId,
        actorId: user.userId,
        actorName: user.name || null,
        eventType: "feature_requested",
        pagePath: "/business/features",
        detail: {
          featureKeys: Array.isArray(body.featureKeys) ? body.featureKeys : [],
          couponCode: result.request?.couponCode || null,
          discountAmount: Number(result.request?.discountAmount || 0),
        },
      });

      return json({
        success: true,
        approved: result.approved === true,
        message:
          result.approved === true
            ? "Payment confirmed. Your features are now active."
            : "Payment submitted. Your features switch on as soon as our team confirms it.",
        request: result.request,
      });
    }

    /* =====================================================
       ADD A FREE FEATURE

       Priced at zero in the catalog, so it switches on at once.
    ===================================================== */

    if (action === "add-free-feature") {
      const featureKey = String(body.featureKey || "");

      const result = await addFreeFeature({
        tenantId,
        featureKey,
        userId: user.userId,
      });

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      logTenantActivity({
        tenantId,
        actorId: user.userId,
        actorName: user.name || null,
        eventType: "feature_activated",
        pagePath: "/business/features",
        detail: { key: featureKey },
      });

      return json({ success: true });
    }

    /* =====================================================
       SWITCH A FEATURE OFF

       The activation row is kept (status deactivated) so the
       tenant's data and payment history survive; paying again
       brings it back.
    ===================================================== */

    if (action === "deactivate-feature") {
      const featureKey = String(body.featureKey || "");

      const result = await deactivateFeature(tenantId, featureKey);

      if (!result.ok) {
        return json({ error: result.error }, 400);
      }

      logTenantActivity({
        tenantId,
        actorId: user.userId,
        actorName: user.name || null,
        eventType: "feature_deactivated",
        pagePath: "/business/features",
        detail: { key: featureKey },
      });

      return json({ success: true });
    }

    return json(
      {
        error: "Unknown features action.",
        availableActions: ["request-feature", "add-free-feature", "deactivate-feature"],
      },
      400,
    );
  } catch (error) {
    console.error("BUSINESS FEATURES POST ERROR:", error);

    return json(
      { error: error?.message || "Unable to update features." },
      500,
    );
  }
}

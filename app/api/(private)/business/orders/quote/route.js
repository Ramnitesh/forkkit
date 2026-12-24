import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { supportsDelivery } from "@/lib/business/business-capabilities";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { applyVariantCombinationPricing } from "@/lib/orders/order-product-pricing";
import { applyResourcePricing } from "@/lib/bookings/bookings";
import { applyMembershipDiscount } from "@/lib/growth/membership";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { computeOrderPricing } from "@/lib/orders/order-pricing";
import { loadGstContext } from "@/lib/orders/gst/order-gst";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

export async function POST(request) {
  const { user, error } = await requirePermission(
    request,
    "orders",
    "create",
  );

  if (error) return error;

  try {
    const db = getDb();
    const body = await request.json();
    const invalid = refuseBody(privateBodies.orderQuote, body);
    if (invalid) return invalid;

    let items = normalizeOrderItems(body.items)
      .filter((item) => item.name)
      .slice(0, 200);

    if (!items.length) {
      return err("Add at least one item", 400);
    }

    /*
     * Resource lines quote at the tenant's current price and unit count,
     * never the cart's cached copy. Same helper the write path uses, so the
     * preview and the saved total cannot drift apart.
     */
    const resourcePricing = await applyResourcePricing(db, {
      tenantId: user.tenantId,
      items,
      resourceQuantities: body.resourceQuantities,
      resourceIds: [
        body.resourceId,
        ...(Array.isArray(body.resourceIds) ? body.resourceIds : []),
      ],
      scheduledAt: body.scheduledAt,
      checkOut: body.checkOut,
      nights: body.nights,
      outletId: body.outletId,
      excludeOrderId: body.excludeOrderId,
    });

    if (!resourcePricing.ok) {
      return err(resourcePricing.error, 400);
    }

    items = resourcePricing.items;

    const mode = String(body.mode || "pickup").trim().toLowerCase();

    const { rows: tenantRows } = await db.query(
      `
        SELECT id, template, "deliveryFee"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Business not found", 404);
    }

    const combinationPricing = await applyVariantCombinationPricing(
      db,
      user.tenantId,
      items,
    );

    if (!combinationPricing.ok) {
      return err(combinationPricing.error, 400);
    }

    items = combinationPricing.items;

    const deliveryFee =
      mode === "delivery" && supportsDelivery(tenant.template)
        ? Number(tenant.deliveryFee || 0)
        : 0;

    const subtotal = items.reduce(
      (sum, item) =>
        sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
      0,
    );

    let customerId = String(body.customerId || "").trim() || null;

    if (customerId) {
      const { rows: customerRows } = await db.query(
        `
          SELECT id, "walletBalance", points
          FROM customers
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [customerId, user.tenantId],
      );

      if (!customerRows[0]) {
        return err("Customer not found", 400);
      }

      customerId = customerRows[0].id;
    }

    let membershipApplied = null;
    let membershipDiscount = 0;
    let membershipPlanId = null;
    let membershipId = null;
    let membershipItems = [];
    let membershipEligibleAmount = 0;

    if (body.applyMembership === true && customerId && subtotal > 0) {
      const modules = await getTenantEnabledModules(user.tenantId);

      if (modules.includes("membership")) {
        const result = await applyMembershipDiscount({
          tenantId: user.tenantId,
          customerId,
          items: items.map((item) => ({
            productId: String(item.productId || item.catalogId || ""),
            name: item.name,
            qty: item.qty,
            unitPrice: Number(item.unitPrice || 0),
          })),
          applyMembership: true,
          membershipId: body.membershipId || null,
        });

        membershipApplied = result.membershipApplied;
        membershipDiscount = Number(result.membershipDiscount || 0);
        membershipPlanId = result.membershipPlanId || null;
        membershipId = result.membershipId || null;
        membershipItems = result.membershipItems || [];
        membershipEligibleAmount = Number(
          result.membershipEligibleAmount || 0,
        );
      }
    }

    const pricing = computeOrderPricing({
      subtotal,
      deliveryFee,
      membershipDiscount,
      manualDiscount: body.manualDiscount,
      taxRate: body.taxRate,
      gst: await loadGstContext({ db, tenantId: user.tenantId, items, customerId }),
    });

    return json({
      ok: true,
      quote: {
        ...pricing,
        mode,
        customerId,
        itemCount: items.reduce(
          (sum, item) => sum + Number(item.qty || 0),
          0,
        ),
        membershipApplied,
        membershipDiscount: pricing.membershipDiscount,
        membershipPlanId,
        membershipId,
        membershipItems,
        membershipEligibleAmount,
      },
    });
  } catch (error) {
    console.error("Order quote error:", error);
    return err("Failed to calculate the order", 500);
  }
}

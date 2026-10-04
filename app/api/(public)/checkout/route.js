import { v4 as uuid } from "uuid";

import { getDb, ensureSchema } from "@/lib/mongodb";
import { formatDateTime } from "@/lib/utils";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { tenantSuspendedGuard } from "@/api/_lib/tenant-guard";
import { verifyToken } from "@/lib/auth";
import {
  tenantHasWallet,
  getLoyaltySettings,
  applyWalletTransaction,
  adjustCustomerPoints,
  computePointsDiscount,
  getTenantEnabledModules,
  getCustomerWalletBalance,
} from "@/lib/wallet";
import { ensureCustomerRecord } from "@/lib/customers";
import { applyMembershipDiscount } from "@/lib/membership";
import { getHeldReferredBonus, applyReferredBonusToOrder } from "@/lib/referrals";

/** POST /api/checkout — customer order that notifies the business via WhatsApp. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const body = await request.json();

  const {
    tenantSlug,
    customer,
    mode,
    scheduledAt,
    occasion,
    cakeMessage,
    notes,
    items,
    applyMembership,
  } = body;

  /*
   * Attach the order to the logged-in customer (optional).
   *
   * The storefront sends its customer JWT; we resolve it here instead of
   * trusting a raw customerId from the body.
   */
  let customerId = null;

  const authHeader = request.headers.get("authorization") || "";

  if (authHeader.startsWith("Bearer ")) {
    const payload = verifyToken(authHeader.slice(7));

    if (payload?.role === "customer" && payload.customerId) {
      customerId = payload.customerId;
    }
  }

  /*
   * Wallet/points stay limited to logged-in accounts; every order
   * still gets linked to a customer record below (guests included).
   */
  const jwtCustomerId = customerId;

  if (
    !tenantSlug ||
    !customer?.phone ||
    !Array.isArray(items) ||
    !items.length
  ) {
    return err("missing required fields", 400);
  }

  if (mode === "dine-in" && !customer?.tableNumber) {
    return err("table number is required", 400);
  }    const { rows: tenantRows } = await db.query(
      `
      SELECT
        id,
        name,
        "deliveryFee",
        "minOrder",
        "whatsappNumber",
        template
      FROM tenants
      WHERE slug=$1
    `,
      [tenantSlug],
    );

  const tenant = tenantRows[0];

  if (!tenant) {
    return err("tenant not found", 404);
  }

  /* Platform access control: no new orders for a suspended store. */
  const suspended = await tenantSuspendedGuard(tenant.id);

  if (suspended) return suspended;

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryFee =
    mode === "delivery" ? Number(tenant.deliveryFee || 0) : 0;

  let total = subtotal + deliveryFee;

  if (mode === "delivery" && subtotal < Number(tenant.minOrder || 0)) {
    return err(`Minimum order is ₹${tenant.minOrder}`, 400);
  }

  const orderId = uuid();

  /*
   * Outlet tagging (optional): the storefront selector sends the chosen
   * outlet's id; it must belong to this tenant. Orders keep NULL when
   * the business has no outlets or the customer didn't pick one.
   */
  let outletId = null;

  if (body.outletId) {
    const { rows: outletRows } = await db.query(
      `
        SELECT id FROM outlets
        WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
        LIMIT 1
      `,
      [String(body.outletId), tenant.id],
    );

    if (outletRows[0]) {
      outletId = outletRows[0].id;
    }
  }

  /* =========================================================
     CUSTOMER CAPTURE + MEMBERSHIP DISCOUNT

     Every order lands in the business's customer directory: the
     record is created (or refreshed) from the contact details, and
     the order is linked to it. Members then get their plan discount
     on the subtotal when the membership module is active.
  ========================================================= */

  const orderCustomerId = await ensureCustomerRecord({
    tenantId: tenant.id,
    phone: customer.phone,
    name: customer.name || null,
    email: customer.email || null,
    source: jwtCustomerId ? "signup" : "order",
  });

  let membershipApplied = null;

  let membershipDiscount = 0;

  let membershipPlanId = null;

  let membershipUsageId = null;

  let membershipItems = [];

  let membershipEligibleAmount = 0;

  if (orderCustomerId) {
    const modules = await getTenantEnabledModules(tenant.id);

    if (modules.includes("membership")) {
      /*
       * Opt-in by default: the discount is only computed when the
       * member agreed to deduct from their membership balance
       * (applyMembership). Scope-aware: only applicable
       * products/categories are discounted, and the plan's usage
       * limits are enforced here. When the member declined, the
       * order is still tagged membershipApplied=false so the payment
       * details can show "Membership not applied".
       */
      const result = await applyMembershipDiscount({
        tenantId: tenant.id,
        customerId: orderCustomerId,
        items: (Array.isArray(items) ? items : []).map((item) => ({
          productId: item.productId || item.id || "",
          name: item.name || "",
          qty: item.qty,
          unitPrice: item.unitPrice,
        })),
        applyMembership: body.applyMembership === true,
      });

      membershipApplied = result.membershipApplied;

      membershipDiscount = result.membershipDiscount;

      membershipPlanId = result.membershipPlanId;

      membershipUsageId = result.membershipId;

      membershipItems = result.membershipItems;

      membershipEligibleAmount = result.membershipEligibleAmount;
    }
  }

  /*
   * The membership discount is real money off the order: reduce the
   * stored total so invoices, the wallet payment cap and reported
   * usage all use the discounted amount.
   */
  total = Math.max(0, total - membershipDiscount);

  /* =========================================================
     WALLET PAYMENT + POINTS REDEMPTION (optional)

     Only for logged-in customers on plans with the wallet module.
     Points first (discount), then wallet covers part of the rest.
     Debits happen before the order row is written; on any failure
     earlier debits are reversed.
  ========================================================= */

  let walletApplied = 0;
  let pointsRedeemed = 0;
  let pointsDiscount = 0;
  let walletBalanceAfter = null;
  let referralBonusApplied = 0;

  if (jwtCustomerId) {
    customerId = jwtCustomerId;
    const hasWallet = await tenantHasWallet(tenant.id);

    if (hasWallet) {
      const requestedWallet = Math.max(0, Number(body.walletApplied || 0));
      const requestedPoints = Math.max(0, Math.floor(Number(body.pointsRedeemed || 0)));

      /*
       * A referred customer's signup bonus is spent on their order without
       * them touching a toggle. It is already in the wallet (credited at bind
       * time), so without this it just sits there and the whole point of
       * paying a referred customer immediately is lost — they would have to
       * find and tick a control they have no reason to know about.
       *
       * Only the bonus amount is applied, never the balance. A wallet mixes
       * this reward with the customer's own topped-up cash, and taking that
       * silently is not what "use the referral bonus" means.
       *
       * Clamped to the balance the customer actually has. The held bonus and
       * the balance can legitimately disagree — an admin adjustment can take
       * a wallet negative while `referredCreditedAt` is still set — and
       * unlike a customer ticking a toggle with a stale figure, a failed debit
       * here must not block the order. Clamping up front means the auto path
       * can never be the thing that 400s the checkout.
       *
       * `referralBonusOptOut` is the storefront's "don't apply my bonus", so
       * unticking the toggle in the UI actually turns this off.
       */
      const heldBonus = body.referralBonusOptOut
        ? null
        : await getHeldReferredBonus(tenant.id, jwtCustomerId);

      if (heldBonus) {
        const available = await getCustomerWalletBalance({
          tenantId: tenant.id,
          customerId: jwtCustomerId,
          db,
        });

        referralBonusApplied = Math.min(heldBonus.amount, available);
      }

      if (requestedWallet > 0 || requestedPoints > 0 || referralBonusApplied > 0) {
        /*
         * Points → discount (capped at the order total).
         */
        if (requestedPoints > 0) {
          const loyalty = await getLoyaltySettings(tenant.id);

          const rawDiscount = computePointsDiscount(requestedPoints, loyalty.pointValue);

          pointsDiscount = Math.min(rawDiscount, total);

          pointsRedeemed =
            loyalty.pointValue > 0 && pointsDiscount > 0
              ? Math.ceil(pointsDiscount / loyalty.pointValue)
              : 0;
        }

        /*
         * Wallet covers part of what remains. Whichever is larger — what the
         * customer asked for, or the bonus that applies itself — is what gets
         * spent, and either way it cannot exceed what is due.
         */
        const dueAfterPoints = Math.max(0, total - pointsDiscount);

        walletApplied = Math.min(
          Math.max(requestedWallet, referralBonusApplied),
          dueAfterPoints,
        );

        /* What the bonus actually contributed, which is less than the bonus
           when the order is cheaper than the bonus. */
        referralBonusApplied = Math.min(referralBonusApplied, walletApplied);

        if (pointsRedeemed > 0) {
          const result = await adjustCustomerPoints(
            tenant.id,
            customerId,
            -pointsRedeemed,
          );

          if (!result.ok) {
            return err(result.error || "Unable to redeem points", 400);
          }
        }

        if (walletApplied > 0) {
          const result = await applyWalletTransaction({
            tenantId: tenant.id,
            customerId,
            type: "debit",
            amount: walletApplied,
            reason: "Order payment",
            orderId,
          });

          if (!result.ok) {
            /*
             * Reverse the points debit so nothing is half-charged.
             */
            if (pointsRedeemed > 0) {
              await adjustCustomerPoints(tenant.id, customerId, pointsRedeemed);
            }

            return err(result.error || "Wallet payment failed", 400);
          }

          walletBalanceAfter = result.balance;
        }

        /*
         * Stop offering the bonus now that it has been drawn. Without this
         * the next order would offer it again, and the balance clamp would
         * quietly take the customer's own topped-up cash while reporting it
         * as the reward.
         */
        if (heldBonus && referralBonusApplied > 0) {
          await applyReferredBonusToOrder({
            tenantId: tenant.id,
            referralId: heldBonus.referralId,
            amount: referralBonusApplied,
            db,
          });
        }
      }
    }
  }

  await db.query(
    `
      INSERT INTO orders (
        id,
        "tenantId",
        "tenantSlug",
        "customerId",
        "outletId",
        customer,
        mode,
        "scheduledAt",
        occasion,
        "cakeMessage",
        notes,
        items,
        subtotal,
        "deliveryFee",
        total,
        status,
        "createdAt",
        "walletApplied",
        "pointsRedeemed",
        discount,
        "membershipDiscount",
        "membershipPlanId",
        "membershipId",
        "membershipApplied",
        "membershipItems",
        "membershipEligibleAmount"
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,
        $9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26
      )
    `,
    [
      orderId,
      tenant.id,
      tenantSlug,
      orderCustomerId || customerId,
      outletId,
      jsonValue(customer),
      mode,
      scheduledAt || null,
      occasion || null,
      cakeMessage || null,
      notes || null,
      jsonValue(items),
      subtotal,
      deliveryFee,
      total,
      "pending",
      new Date().toISOString(),
      walletApplied,
      pointsRedeemed,
      pointsDiscount,
      membershipDiscount,
      membershipPlanId,
      membershipUsageId,
      membershipApplied,
      jsonValue(membershipItems),
      membershipEligibleAmount,
    ],
  );

  /*
   * Membership usage is NOT recorded here — the discounted amount is
   * consumed from the member's balance only when the order is marked
   * completed (see business/orders/[id] PATCH), then shown in the
   * payment details ("Paid via membership amount").
   */

  const lines = [];
  const isSalon = tenant.template === "salon";

  lines.push(
    isSalon
      ? `📅 *New Appointment #${orderId.slice(0, 8).toUpperCase()}*`
      : `🎉 *New Order #${orderId.slice(0, 8).toUpperCase()}*`,
  );

  lines.push("");

  lines.push(`👋 *Hi ${tenant.name}!*`);

  lines.push("");

  if (mode === "delivery") {
    lines.push(`📍 ${customer.address || "-"}`);

    lines.push(`🔗 ${customer.googleMapsUrl || "-"}`);
  }

  if (mode === "dine-in") {
    lines.push(`🪑 *Table Number:* ${customer.tableNumber || "-"}`);
  }

  const modeLabel =
    mode === "delivery"
      ? "Delivery"
      : mode === "dine-in"
        ? "Dine-in"
        : mode === "appointment"
          ? "Appointment"
          : "Pickup";

  const modeIcon = isSalon
    ? "💆"
    : mode === "delivery"
      ? "🚚"
      : mode === "dine-in"
        ? "🍽️"
        : "🏪";

  lines.push(
    `${modeIcon} *${isSalon ? "Booking" : "Mode"}:* ${isSalon ? "Appointment" : modeLabel}`,
  );

  if (scheduledAt) {
    lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAt)}`);
  }

  if (occasion) {
    lines.push(`🎉 *Occasion:* ${occasion}`);
  }

  lines.push("");
  lines.push(isSalon ? "💆 *Services:*" : "🍽️ *Items:*");

  for (const item of items) {
    const options = [];

    if (item.variantLabel) {
      options.push(`📏 ${item.variantLabel}`);
    }

    if (Array.isArray(item.addons) && item.addons.length) {
      options.push(`➕ ${item.addons.map((addon) => addon.name).join(", ")}`);
    }

    lines.push(`🔹 *${item.qty} × ${item.name}*`);

    for (const option of options) {
      lines.push(`   ${option}`);
    }

    if (item.cakeMessage) {
      lines.push(`   💬 ${item.cakeMessage}`);
    }

    lines.push(
      `   💰 ₹${(
        Number(item.unitPrice || 0) * Number(item.qty || 0)
      ).toLocaleString("en-IN")}`,
    );
  }

  lines.push("");

  lines.push(
    isSalon
      ? `🧾 Services total: ₹${subtotal.toLocaleString("en-IN")}`
      : `🧾 Subtotal: ₹${subtotal.toLocaleString("en-IN")}`,
  );

  if (deliveryFee) {
    lines.push(`🚚 Delivery: ₹${deliveryFee.toLocaleString("en-IN")}`);
  }

  if (membershipDiscount > 0) {
    lines.push(`👑 Membership discount (-₹${membershipDiscount.toLocaleString("en-IN")})`);
  }

  if (pointsDiscount > 0) {
    lines.push(`⭐ Points redeemed (-${pointsDiscount.toLocaleString("en-IN")})`);
  }

  if (walletApplied > 0) {
    lines.push(`💳 Paid from wallet: ₹${walletApplied.toLocaleString("en-IN")}`);
  }

  /* Named separately so the tenant can see a referral bonus came off an
     order they were never told about, and so the customer recognises where
     the reduction came from. */
  if (referralBonusApplied > 0) {
    lines.push(
      `🎁 Referral bonus applied: -₹${referralBonusApplied.toLocaleString("en-IN")}`,
    );
  }

  /*
   * total is already the discounted total (membership discount was
   * subtracted above), so only points and wallet remain to settle.
   */
  const amountDue = Math.max(0, total - pointsDiscount - walletApplied);

  lines.push(`💰 *TOTAL: ₹${total.toLocaleString("en-IN")}*`);

  if (amountDue > 0) {
    lines.push(`✅ *Payable: ₹${amountDue.toLocaleString("en-IN")}*`);
  }

  if (notes) {
    lines.push("");
    lines.push("📝 *Customer Notes*");
    lines.push(notes);
  }

  lines.push("");
  lines.push("✨ *Looking forward to it! Thank you!*");

  const message = lines.join("\n");

  const whatsappUrl =
    `https://wa.me/91${tenant.whatsappNumber}` +
    `?text=${encodeURIComponent(message)}`;

  return json({
    orderId,
    whatsappUrl,
    message,
    total,
    walletApplied,
    referralBonusApplied,
    pointsRedeemed,
    pointsDiscount,
    membershipDiscount,
    membershipApplied,
    amountDue,
    walletBalanceAfter,
  });
}
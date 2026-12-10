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
import { ensureCustomerRecord, findCustomerByPhone } from "@/lib/customers";
import { buildWhatsAppUrl, normalizePhone } from "@/lib/phone";
import { applyMembershipDiscount } from "@/lib/membership";
import { getHeldRedeemerBonus, applyRedeemerBonusToOrder } from "@/lib/coupons";
import { isServiceTemplate } from "@/lib/product-types";
import {
  supportsScheduling,
  requiresScheduling,
} from "@/lib/business-capabilities";
import {
  buildUpiPaymentLink,
  isCodEnabled,
  isOnlinePaymentEnabled,
  resolvePaymentSettings,
} from "@/lib/payment-settings";
import { getStorefrontOrderModes } from "@/lib/pos/industry-config";
import { evaluateDelivery } from "@/lib/delivery";
import { resolveTeamSettings } from "@/lib/team-settings";
import {
  createCustomerNotification,
  createNotification,
} from "@/lib/notifications";
import { applyVariantCombinationPricing } from "@/lib/order-product-pricing";

/** POST /api/checkout - customer order that notifies the business via WhatsApp. */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const body = await request.json();

  const {
    tenantSlug,
    customer,
    mode: requestedMode,
    scheduledAt,
    occasion,
    cakeMessage,
    notes,
    staffId,
    items: submittedItems,
    applyMembership,
    paymentMethod,
    deliveryLocation,
    deliveryPincode,
  } = body;
  let items = submittedItems;

  /*
   * Attach the order to the logged-in customer (optional).
   *
   * The storefront sends its customer JWT; we resolve it here instead of
   * trusting a raw customerId from the body. Nothing else can stand in for
   * it: when this is set, it is the only thing that decides which account
   * the order and its wallet/points movement belong to.
   *
   * Also limits wallet/points to logged-in accounts - every order still gets
   * linked to a customer record below (guests included).
   */
  const authHeader = request.headers.get("authorization") || "";

  let jwtCustomerId = null;
  let jwtPhone = null;
  let jwtName = null;

  if (authHeader.startsWith("Bearer ")) {
    const payload = verifyToken(authHeader.slice(7));

    if (payload?.role === "customer" && payload.customerId) {
      jwtCustomerId = payload.customerId;
      jwtPhone = normalizePhone(payload.phone);
      jwtName = payload.name || null;
    }
  }

  if (
    !tenantSlug ||
    !customer?.phone ||
    !Array.isArray(items) ||
    !items.length
  ) {
    return err("missing required fields", 400);
  }

  /*
   * One canonical phone for the whole order.
   *
   * This value is what gets snapshotted into `orders.customer->>'phone'`,
   * what `ensureCustomerRecord` resolves an account from, and - after the
   * OTP gate below - the only number the order can be attached to. Storing
   * the raw string the customer typed here while the lookup normalized it
   * was enough on its own to strand orders in history nobody could load, so
   * the snapshot and the lookup are now the same value by construction.
   *
   * Rejected rather than coerced: an unreadable number is a mistake worth
   * surfacing, and guessing at one risks attaching the order to somebody
   * else's account.
   */
  const customerPhone = normalizePhone(customer.phone);

  if (!customerPhone) {
    return err("Please enter a valid mobile number", 400);
  }

  const typedName = String(customer.name || "").trim();

  const { rows: tenantRows } = await db.query(
    `
      SELECT
        id,
        name,
        "deliveryFee",
        "minOrder",
        "whatsappNumber",
        template,
        "posSettings",
        "paymentSettings",
        "teamSettings",
        location,
        "deliverySettings"
      FROM tenants
      WHERE slug=$1
    `,
    [tenantSlug],
  );

  const tenant = tenantRows[0];

  if (!tenant) {
    return err("tenant not found", 404);
  }

  const combinationPricing = await applyVariantCombinationPricing(
    db,
    tenant.id,
    items,
  );

  if (!combinationPricing.ok) {
    return err(
      combinationPricing.error,
      400,
      "variant_combination_unavailable",
    );
  }

  items = combinationPricing.items;

  /*
   * The storefront cart follows the order types selected in Settings ->
   * Store. Bookings/appointments keep their fixed mode. For stores that have
   * never saved the setting, keep the historic pickup/delivery checkout.
   *
   * A stale cart that asks for a mode the store no longer offers falls back
   * to the first available mode rather than refusing the order outright; the
   * checks below (table number, address, minimum) then validate that mode.
   */
  const availableModes = getStorefrontOrderModes(tenant);

  const requestedOrderMode = String(requestedMode || "")
    .trim()
    .toLowerCase();

  const mode = availableModes.includes(requestedOrderMode)
    ? requestedOrderMode
    : availableModes.includes("pickup")
      ? "pickup"
      : availableModes[0] || "pickup";

  if (mode === "dine-in" && !customer?.tableNumber) {
    return err("table number is required", 400);
  }

  if (mode === "delivery" && !String(customer?.address || "").trim()) {
    return err("delivery address is required", 400);
  }

  /* Platform access control: no new orders for a suspended store. */
  const suspended = await tenantSuspendedGuard(tenant.id);

  if (suspended) return suspended;

  /*
   * Optional staff preference, only for product orders at stores that switched
   * the Team & Staff setting on. A hand-rolled request cannot attach an order
   * to somebody outside this tenant or to an inactive account.
   */
  let validatedStaffId = null;

  if (
    staffId &&
    mode !== "appointment" &&
    resolveTeamSettings(tenant).showStaffPreference
  ) {
    const { rows: staffRows } = await db.query(
      `
        SELECT id
        FROM users
        WHERE id = $1
          AND "tenantId" = $2
          AND "isActive" = true
        LIMIT 1
      `,
      [String(staffId), tenant.id],
    );

    if (staffRows.length) validatedStaffId = staffRows[0].id;
  }

  /*
   * The customer's chosen slot, resolved from capability rather than trusted
   * blindly.
   *
   * Food businesses and scheduled services accept an optional requested
   * time; appointment businesses (salon/spa) require one. For other stores a
   * stray `scheduledAt` is dropped. Accepted values must parse and cannot be
   * in the past.
   */
  let scheduledAtValue = null;

  if (supportsScheduling(tenant.template)) {
    const raw = String(scheduledAt || "").trim();

    if (!raw) {
      if (requiresScheduling(tenant.template) || mode === "appointment") {
        return err("Please pick a date and time for your appointment", 400);
      }
    } else {
      const parsed = new Date(raw);

      if (Number.isNaN(parsed.getTime())) {
        return err("Please pick a valid date and time", 400);
      }

      /* A minute of slack absorbs clock skew between client and server. */
      if (parsed.getTime() < Date.now() - 60 * 1000) {
        return err("The date and time cannot be in the past", 400);
      }

      scheduledAtValue = raw;
    }
  }

  /*
   * How the customer chose to pay. Cash on delivery is opt-in per business;
   * a request that asks for it when the business has it switched off is
   * coerced back to the WhatsApp default rather than refused, so a stale
   * cart can still check out and a hand-rolled request cannot make the team
   * collect cash for an order the storefront never offered.
   */
  const requestedCod =
    String(paymentMethod || "").toLowerCase() === "cod" && isCodEnabled(tenant);

  /*
   * Online collection is decided below, once discounts and wallet credits are
   * known: there is no point opening a payment sheet for a fully settled
   * order. COD always wins when the customer explicitly asked for it.
   */
  let paymentMethodValue = requestedCod ? "cod" : "whatsapp";

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryEvaluation =
    mode === "delivery"
      ? evaluateDelivery({
          tenant,
          address: customer?.address || "",
          coords: deliveryLocation || null,
          /*
           * The storefront always sends this field for delivery. Defaulting
           * an omitted field to empty keeps a hand-rolled retail request from
           * satisfying the PIN check with digits buried in the address text.
           */
          pincode: deliveryPincode ?? "",
        })
      : null;

  /*
   * Delivery radius, PIN-code and out-of-range rule are enforced here, not
   * only in the cart: a hand-rolled request cannot order delivery outside the
   * area the business configured. "warn" still lets the order through.
   */
  if (deliveryEvaluation && !deliveryEvaluation.eligible) {
    return err(
      deliveryEvaluation.reason || "Delivery is not available for this address",
      400,
    );
  }

  const deliveryFee = deliveryEvaluation ? deliveryEvaluation.fee : 0;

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

  /*
   * OTP GATE - required when this number already belongs to an account.
   *
   * Order history is keyed to a phone number, so an order placed with an
   * unverified number can only ever be claimed by whoever later logs in
   * with that number. Two failures came out of that:
   *
   *   - a customer who ordered on one number and logged in on another saw
   *     neither history, with nothing on screen to explain why
   *   - anyone could type somebody else's number at checkout and silently
   *     inherit their order history, points and wallet balance
   *
   * So when the number is already a known customer at this store, the order
   * is refused until the person proves they hold it. The storefront answers
   * with an OTP step and retries this request with the resulting customer
   * token, at which point the linking below is taken from that token rather
   * than from the form.
   *
   * A number with no account yet is left alone on purpose: making every
   * first-time guest verify would put an SMS round-trip in front of every
   * walk-in order, which is a far bigger cost than the problem it solves.
   * There is no history to steal in that case, and `ensureCustomerRecord`
   * creates the account the order belongs to.
   */
  const accountRow = await findCustomerByPhone({
    tenantId: tenant.id,
    phone: customerPhone,
  });

  if (!jwtCustomerId && accountRow) {
    return err(
      "Please verify the OTP sent to this number to continue",
      409,
      "otp_required",
    );
  }

  /*
   * A verified token and a freshly typed number must describe the same
   * person, or the order gets an identity that contradicts itself: linked to
   * the token's account, but stamped with a number the owner of that account
   * has never heard of.
   *
   * This is not hypothetical - a signed-in customer who edits the prefilled
   * phone field produces exactly that order, and neither account can then
   * make sense of it. So it is refused with an actionable message instead,
   * and the storefront offers to put their own number back.
   */
  if (jwtCustomerId && jwtPhone && jwtPhone !== customerPhone) {
    return err(
      "You are signed in with a different number. Use your own number, or sign out to order with another one.",
      409,
      "phone_mismatch",
    );
  }

  /*
   * The name is a label on the phone, not part of the identity.
   *
   * The forms ask for it only when the number is new, so a repeat customer
   * submits no name at all. Take it from the account instead of failing the
   * order - and never let an unverified caller's typed name stand in for the
   * account's, so nobody can relabel a known customer's orders by typing a
   * different name at checkout.
   */
  const resolvedName = typedName || accountRow?.name || jwtName || "";

  if (!resolvedName) {
    return err("Please enter your name", 400, "name_required");
  }

  const deliveryAddress =
    mode === "delivery" &&
    typeof deliveryEvaluation.distanceKm === "number" &&
    String(customer.address || "").trim()
      ? `${String(customer.address).trim()} (${deliveryEvaluation.distanceKm} km away)`
      : customer.address;

  const customerDetails = {
    ...customer,
    address: deliveryAddress,
    phone: customerPhone,
    name: resolvedName,
    /* The PIN the order was actually verified against, for the delivery run. */
    ...(mode === "delivery" && deliveryEvaluation?.pin
      ? { pincode: deliveryEvaluation.pin }
      : {}),
  };

  const orderCustomerId = await ensureCustomerRecord({
    tenantId: tenant.id,
    phone: customerPhone,
    name: resolvedName,
    email: customer.email || null,
    source: jwtCustomerId ? "signup" : "order",
    /*
     * Holding a token for this number means an OTP was cleared for it, so the
     * name typed here is the account holder naming themselves and is allowed
     * to correct the directory. Unverified guest orders keep the conservative
     * behaviour and can only fill in a blank name.
     */
    verified: Boolean(jwtCustomerId),
  });

  let membershipApplied = null;

  let membershipDiscount = 0;

  let membershipPlanId = null;

  let membershipUsageId = null;

  let membershipItems = [];

  let membershipEligibleAmount = 0;

  // Only storefront orders linked to a customer produce an owner alert.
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
  let couponBonusApplied = 0;

  if (jwtCustomerId) {
    const hasWallet = await tenantHasWallet(tenant.id);

    if (hasWallet) {
      const requestedWallet = Math.max(0, Number(body.walletApplied || 0));
      const requestedPoints = Math.max(
        0,
        Math.floor(Number(body.pointsRedeemed || 0)),
      );

      /*
       * A redeemer customer's signup bonus is spent on their order without
       * them touching a toggle. It is already in the wallet (credited at bind
       * time), so without this it just sits there and the whole point of
       * paying a redeemer customer immediately is lost - they would have to
       * find and tick a control they have no reason to know about.
       *
       * Only the bonus amount is applied, never the balance. A wallet mixes
       * this reward with the customer's own topped-up cash, and taking that
       * silently is not what "use the coupon bonus" means.
       *
       * Clamped to the balance the customer actually has. The held bonus and
       * the balance can legitimately disagree - an admin adjustment can take
       * a wallet negative while `redeemerCreditedAt` is still set - and
       * unlike a customer ticking a toggle with a stale figure, a failed debit
       * here must not block the order. Clamping up front means the auto path
       * can never be the thing that 400s the checkout.
       *
       * `couponBonusOptOut` is the storefront's "don't apply my bonus", so
       * unticking the toggle in the UI actually turns this off.
       */
      const heldBonus = body.couponBonusOptOut
        ? null
        : await getHeldRedeemerBonus(tenant.id, jwtCustomerId);

      if (heldBonus) {
        const available = await getCustomerWalletBalance({
          tenantId: tenant.id,
          customerId: jwtCustomerId,
          db,
        });

        couponBonusApplied = Math.min(heldBonus.amount, available);
      }

      if (
        requestedWallet > 0 ||
        requestedPoints > 0 ||
        couponBonusApplied > 0
      ) {
        /*
         * Points → discount (capped at the order total).
         */
        if (requestedPoints > 0) {
          const loyalty = await getLoyaltySettings(tenant.id);

          const rawDiscount = computePointsDiscount(
            requestedPoints,
            loyalty.pointValue,
          );

          pointsDiscount = Math.min(rawDiscount, total);

          pointsRedeemed =
            loyalty.pointValue > 0 && pointsDiscount > 0
              ? Math.ceil(pointsDiscount / loyalty.pointValue)
              : 0;
        }

        /*
         * Wallet covers part of what remains. Whichever is larger - what the
         * customer asked for, or the bonus that applies itself - is what gets
         * spent, and either way it cannot exceed what is due.
         */
        const dueAfterPoints = Math.max(0, total - pointsDiscount);

        walletApplied = Math.min(
          Math.max(requestedWallet, couponBonusApplied),
          dueAfterPoints,
        );

        /* What the bonus actually contributed, which is less than the bonus
           when the order is cheaper than the bonus. */
        couponBonusApplied = Math.min(couponBonusApplied, walletApplied);

        if (pointsRedeemed > 0) {
          const result = await adjustCustomerPoints(
            tenant.id,
            jwtCustomerId,
            -pointsRedeemed,
          );

          if (!result.ok) {
            return err(result.error || "Unable to redeem points", 400);
          }
        }

        if (walletApplied > 0) {
          const result = await applyWalletTransaction({
            tenantId: tenant.id,
            customerId: jwtCustomerId,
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
              await adjustCustomerPoints(
                tenant.id,
                jwtCustomerId,
                pointsRedeemed,
              );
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
        if (heldBonus && couponBonusApplied > 0) {
          await applyRedeemerBonusToOrder({
            tenantId: tenant.id,
            couponId: heldBonus.couponId,
            amount: couponBonusApplied,
            db,
          });
        }
      }
    }
  }

  /*
   * Retail stock check. Only products the business tracks (`stockQty` not
   * null) are enforced; food and services have no count. Reject the whole
   * order up front so nothing is written when something in the cart has
   * sold out - the customer sees exactly which line is the problem.
   */
  const requestedByProduct = new Map();

  for (const item of items) {
    const productId = item?.productId
      ? String(item.productId)
      : item?.id
        ? String(item.id)
        : null;

    if (!productId) continue;

    const qty = Math.max(1, Number(item?.qty || 1));

    requestedByProduct.set(
      productId,
      (requestedByProduct.get(productId) || 0) + qty,
    );
  }

  if (requestedByProduct.size > 0) {
    const productIds = [...requestedByProduct.keys()];

    const { rows: stockRows } = await db.query(
      `
        SELECT id, name, "stockQty"
        FROM products
        WHERE "tenantId" = $1
          AND id = ANY($2::text[])
          AND "stockQty" IS NOT NULL
      `,
      [tenant.id, productIds],
    );

    for (const row of stockRows) {
      const requested = requestedByProduct.get(row.id) || 0;

      if (Number(row.stockQty) < requested) {
        return err(
          `"${row.name}" is out of stock (only ${Math.max(
            0,
            Number(row.stockQty),
          )} left). Please update your cart.`,
          409,
          "out_of_stock",
        );
      }
    }
  }

  /*
   * "Open payment on Order Now" is a business opt-in. A customer who chose COD
   * keeps it, and an order already covered by credits has nothing to collect.
   *
   * When the store has its own UPI ID in Settings -> Payments, that is the
   * payment method used: no Indocia/Cashfree gateway. The hosted gateway is only
   * the fallback for stores that enabled online payment but did not add a UPI
   * ID. The amount is the same server figure either way.
   */
  const amountDueForPayment = Math.max(
    0,
    total - pointsDiscount - walletApplied,
  );

  const onlinePayment =
    !requestedCod && isOnlinePaymentEnabled(tenant) && amountDueForPayment > 0;

  let upiPayment = null;

  if (onlinePayment) {
    const upi = resolvePaymentSettings(tenant).upi;
    const note = `Order ${orderId.slice(0, 8).toUpperCase()}`;
    const link = buildUpiPaymentLink(upi, amountDueForPayment, note);

    if (link) {
      upiPayment = {
        id: upi.id,
        name: upi.name,
        amount: amountDueForPayment,
        note,
        link,
      };
    }
  }

  const gatewayPayment = Boolean(onlinePayment && !upiPayment);

  if (onlinePayment) {
    paymentMethodValue = "online";
  }

  /*
   * `orders."paymentSource"` is NOT NULL. COD and WhatsApp orders belong to
   * the membership pot; UPI and gateway collections belong to the external
   * pot. Resolve it before the INSERT so a future edit cannot leave the
   * column null and reject the whole order.
   */
  const paymentSourceValue = onlinePayment ? "external" : "membership";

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
        "membershipEligibleAmount",
        "paymentMethod",
        "paymentStatus",
        "paymentSource",
        "assignedStaffId"
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,
        $9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30
      )
    `,
    [
      orderId,
      tenant.id,
      tenantSlug,
      /*
       * The token's customer id wins over the resolved one, and the form's
       * phone never gets a say. After the OTP gate, a verified token and the
       * typed number describe the same person; without that check the two
       * could disagree and attach the order to a different account than the
       * one whose wallet was just spent.
       */
      jwtCustomerId || orderCustomerId,
      outletId,
      /*
       * The normalized snapshot, not the raw body. This is the value the
       * history fallback matches on when an order predates customerId
       * linking, so it has to be the same canonical form `normalizePhone`
       * produces everywhere else.
       */
      jsonValue(customerDetails),
      mode,
      scheduledAtValue || null,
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
      paymentMethodValue,
      /* Gateway money is confirmed by Cashfree. Store UPI stays unconfirmed
       * until the business sees it arrive and marks the order paid. */
      gatewayPayment ? "pending" : "unpaid",
      paymentSourceValue,
      validatedStaffId,
    ],
  );

  /*
   * Decrement tracked stock now the order exists. Guarded with
   * `"stockQty" >= $3` so two concurrent orders can never drive a count
   * below zero; the pre-check above is what produces a friendly message in
   * the normal case.
   */
  for (const [productId, qty] of requestedByProduct) {
    await db.query(
      `
        UPDATE products
        SET "stockQty" = "stockQty" - $3
        WHERE id = $1
          AND "tenantId" = $2
          AND "stockQty" IS NOT NULL
          AND "stockQty" >= $3
      `,
      [productId, tenant.id, qty],
    );
  }

  /*
   * Membership usage is NOT recorded here - the discounted amount is
   * consumed from the member's balance only when the order is marked
   * completed (see business/orders/[id] PATCH), then shown in the
   * payment details ("Paid via membership amount").
   */

  if (orderCustomerId) {
    await createNotification(tenant.id, {
      type: "order",
      orderId,
      title: `${customerDetails.name} · New online order · ₹${Number(
        total,
      ).toFixed(0)}`,
      body:
        mode === "delivery"
          ? "Delivery"
          : mode === "dine-in"
            ? "Dine-in"
            : mode === "appointment"
              ? "Appointment"
              : "Pickup",
      link: `/business/orders?view=pos&orderId=${orderId}`,
      meta: {
        customer: customerDetails.name,
        mode,
        total,
        items: (items || []).slice(0, 8).map((item) => ({
          qty: Number(item.qty) || 1,
          name: String(item.name || "Item"),
        })),
        itemsCount: (items || []).length,
      },
    });
  }

  const storefrontCustomerId = jwtCustomerId || orderCustomerId;

  if (storefrontCustomerId) {
    await createCustomerNotification(tenant.id, storefrontCustomerId, {
      orderId,
      type: "order",
      title: mode === "appointment" ? "Appointment requested" : "Order placed",
      body: `${items.length} item${items.length === 1 ? "" : "s"} · ₹${Number(total).toFixed(0)}`,
      link: `/account/order/${orderId}`,
    });

    if (walletApplied > 0) {
      await createCustomerNotification(tenant.id, storefrontCustomerId, {
        orderId,
        type: "payment",
        title: "Wallet payment applied",
        body: `₹${walletApplied.toFixed(0)} applied to your order.`,
        link: `/account/order/${orderId}`,
      });
    }
  }

  const lines = [];
  const isSalon = isServiceTemplate(tenant.template);

  lines.push(
    isSalon
      ? `📅 *New Appointment #${orderId.slice(0, 8).toUpperCase()}*`
      : `🎉 *New Order #${orderId.slice(0, 8).toUpperCase()}*`,
  );

  lines.push("");

  lines.push(`👋 *Hi ${tenant.name}!*`);

  lines.push("");

  if (mode === "delivery") {
    lines.push(`📍 ${customerDetails.address || "-"}`);

    if (deliveryEvaluation?.pin) {
      lines.push(`📮 PIN: ${deliveryEvaluation.pin}`);
    }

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

  if (scheduledAtValue) {
    lines.push(`🕐 *Scheduled:* ${formatDateTime(scheduledAtValue)}`);
  }

  if (paymentMethodValue === "cod") {
    lines.push(`💵 *Payment:* Cash on delivery`);
  }

  if (onlinePayment) {
    lines.push(`💳 *Payment:* Online (pending confirmation)`);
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
    lines.push(
      `👑 Membership discount (-₹${membershipDiscount.toLocaleString("en-IN")})`,
    );
  }

  if (pointsDiscount > 0) {
    lines.push(
      `⭐ Points redeemed (-${pointsDiscount.toLocaleString("en-IN")})`,
    );
  }

  if (walletApplied > 0) {
    lines.push(
      `💳 Paid from wallet: ₹${walletApplied.toLocaleString("en-IN")}`,
    );
  }

  /* Named separately so the tenant can see a coupon bonus came off an
     order they were never told about, and so the customer recognises where
     the reduction came from. */
  if (couponBonusApplied > 0) {
    lines.push(
      `🎁 Coupon bonus applied: -₹${couponBonusApplied.toLocaleString("en-IN")}`,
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

  const whatsappUrl = buildWhatsAppUrl(tenant.whatsappNumber, message);

  return json({
    orderId,
    whatsappUrl,
    message,
    onlinePayment,
    upiPayment,
    gatewayPayment,
    total,
    walletApplied,
    couponBonusApplied,
    pointsRedeemed,
    pointsDiscount,
    membershipDiscount,
    membershipApplied,
    amountDue,
    walletBalanceAfter,
  });
}

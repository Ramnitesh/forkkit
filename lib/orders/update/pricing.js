/*
 * Totals for an edited record: catalog combinations, resources, membership
 * discount, delivery fee, manual discount and tax.
 */
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { applyMembershipDiscount } from "@/lib/growth/membership";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { applyVariantCombinationPricing } from "@/lib/orders/order-product-pricing";
import { applyResourcePricing } from "@/lib/bookings/bookings";
import { supportsDelivery } from "@/lib/business/business-capabilities";
import { computeOrderPricing } from "@/lib/orders/order-pricing";
import { loadGstContext } from "@/lib/orders/gst/order-gst";

/** Line subtotal for a normalised item list. */
function itemsSubtotal(items) {
  return items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
}

/**
 * Re-derive the membership discount for an edited item set.
 *
 * The discount is scope-aware - plan scope, per-item usage limits and the
 * shared-run cap are all resolved server-side - so the browser can only
 * ever show a preview of it. `applyMembershipDiscount` is read-only (the
 * balance is consumed separately, on completion), which makes it safe to
 * call both for the live preview and when persisting an edit.
 *
 * Consent (`applyMembership`) is the owner's live choice from the edit
 * screen's "Apply membership discount" toggle, mirroring the counter at
 * creation. A member who declined stays declined until the toggle moves,
 * and un-ticking clears the stored discount so the bill returns to
 * subtotal + delivery fee. A store with the membership module disabled is
 * left untouched.
 *
 * Returns the full membership set - including membershipId /
 * membershipPlanId, which completion keys off to settle the credit - so
 * applying a discount in an edit actually records the run behind it.
 */
async function recomputeMembership({
  tenantId,
  order,
  items,
  applyMembership = false,
  recompute = true,
  /*
   * Defaults to the record's stored link, but the caller can pass the
   * id this request is *about to* establish, so a record that wasn't
   * linked yet still gets a real figure instead of silently bailing.
   */
  customerId = order.customerId,
  /* The counter's pick; the record's own membership is kept without one. */
  membershipId = null,
}) {
  const stored = {
    membershipApplied:
      order.membershipApplied === undefined ? null : order.membershipApplied,
    membershipDiscount: Math.max(0, Number(order.membershipDiscount || 0)),
    membershipItems: Array.isArray(order.membershipItems)
      ? order.membershipItems
      : [],
    membershipEligibleAmount: Number(order.membershipEligibleAmount || 0),
    membershipPlanId: order.membershipPlanId || null,
    membershipId: order.membershipId || null,
    recomputed: false,
  };

  if (!recompute) {
    return stored;
  }

  const status = String(order.status || "").toLowerCase();

  if (status === "completed" || status === "cancelled") {
    return stored;
  }

  if (!customerId) {
    return stored;
  }

  const modules = await getTenantEnabledModules(tenantId);

  if (!modules.includes("membership")) {
    return stored;
  }

  /* Once credit has been drawn, the record stays on that membership. */
  const drawn = Number(order.membershipWalletPaid || 0) > 0.01;
  const chosen = drawn ? order.membershipId : membershipId;

  let result = await applyMembershipDiscount({
    tenantId,
    customerId: String(customerId),
    items: items.map((item) => ({
      productId: String(item.productId || item.id || ""),
      name: item.name,
      qty: item.qty,
      unitPrice: item.unitPrice,
    })),
    applyMembership: applyMembership === true,
    membershipId: chosen || order.membershipId || null,
  });

  /* The record's old membership has ended and nothing else was picked. */
  if (!chosen && order.membershipId && applyMembership === true && !result.membershipId) {
    result = await applyMembershipDiscount({
      tenantId,
      customerId: String(customerId),
      items: items.map((item) => ({
        productId: String(item.productId || item.id || ""),
        name: item.name,
        qty: item.qty,
        unitPrice: item.unitPrice,
      })),
      applyMembership: true,
    });
  }

  return {
    membershipApplied: result.membershipApplied,
    membershipDiscount: Math.max(0, Number(result.membershipDiscount || 0)),
    membershipItems: Array.isArray(result.membershipItems)
      ? result.membershipItems
      : [],
    membershipEligibleAmount: Number(result.membershipEligibleAmount || 0),
    membershipPlanId: result.membershipPlanId,
    membershipId: result.membershipId,
    recomputed: true,
  };
}

export async function previewEdit({ db, user, body, beforeSnapshot, effectiveCustomerId }) {
  /* -------------------------------------------------------
   PREVIEW (no writes)

   The POS recalculates the membership discount while the business
   edits items, so the "Membership discount" row is not frozen until
   the next save. Deliberately placed before any write: the preview
   runs the same recompute as the real edit below and returns early
   without persisting a thing.

   One thing does reach the database ahead of it - the find-or-create
   above, when the owner has picked a customer this record was not on.
   That row is what the save is about to create anyway, so a preview
   arriving first changes nothing but the order of two identical
   writes. Worth stating rather than leaving to be rediscovered as
   "the preview is not read-only after all".
  ------------------------------------------------------- */

  if (!Array.isArray(body.items)) {
    return { error: "Items are required for a preview", status: 400 };
  }

  const previewItems = normalizeOrderItems(body.items);
  const combinationPricing = await applyVariantCombinationPricing(
    db,
    user.tenantId,
    previewItems,
  );

  if (!combinationPricing.ok) {
    return { error: combinationPricing.error, status: 400 };
  }

  const subtotal = itemsSubtotal(combinationPricing.items);

  const deliveryFee = Number(beforeSnapshot.deliveryFee || 0);

  const membership = await recomputeMembership({
    tenantId: user.tenantId,
    order: beforeSnapshot,
    customerId: effectiveCustomerId,
    items: combinationPricing.items,
    applyMembership: body.applyMembership === true,
    membershipId: body.membershipId || null,
  });

  const pricing = computeOrderPricing({
    subtotal,
    deliveryFee,
    membershipDiscount: membership.membershipDiscount,
    manualDiscount:
      body.manualDiscount !== undefined
        ? body.manualDiscount
        : beforeSnapshot.manualDiscount,
    taxRate:
      body.taxRate !== undefined ? body.taxRate : beforeSnapshot.taxRate,
    gst: await loadGstContext({
      db,
      tenantId: user.tenantId,
      items: combinationPricing.items,
      customerId: effectiveCustomerId,
    }),
  });

  return { body: {
    ok: true,
    preview: {
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      total: pricing.total,
      manualDiscount: pricing.manualDiscount,
      taxRate: pricing.taxRate,
      taxAmount: pricing.taxAmount,
      gstApplied: Boolean(pricing.gstApplied),
      membershipApplied: membership.membershipApplied,
      membershipDiscount: pricing.membershipDiscount,
      membershipItems: membership.membershipItems,
      membershipEligibleAmount: membership.membershipEligibleAmount,
      recomputed: membership.recomputed,
    },
  } };
}

export async function applyPricing({ db, user, body, orderId, beforeSnapshot, effectiveCustomerId, consentProvided, consentChanged, draft }) {
  const { setParts, values, events } = draft;

  /* -------------------------------------------------------
     ITEMS + PRICES (recompute subtotal/total server-side)
  ------------------------------------------------------- */

  const itemsProvided = Array.isArray(body.items);

  /*
   * Resource lines on a saved booking are re-priced from the resource row,
   * not trusted from the edit form. The same helper the create/quote paths
   * use also caps each unit count at `stockQty` and validates active ids.
   */
  const resourcePricingProvided =
    itemsProvided ||
    body.resourceIds !== undefined ||
    body.resourceId !== undefined ||
    body.resourceQuantities !== undefined;

  let resourcePricing = {
    ok: true,
    items: null,
    resourceIds: null,
    resourceId: null,
    resourceQuantities: null,
  };

  if (resourcePricingProvided) {
    resourcePricing = await applyResourcePricing(db, {
      tenantId: user.tenantId,
      items: itemsProvided
        ? normalizeOrderItems(body.items)
        : normalizeOrderItems(beforeSnapshot.items),
      resourceQuantities: body.resourceQuantities,
      resourceIds: [
        body.resourceId,
        ...(Array.isArray(body.resourceIds) ? body.resourceIds : []),
      ],
      scheduledAt: body.scheduledAt,
      checkOut: body.checkOut,
      nights: body.nights,
      outletId: body.outletId,
      /* The record being edited must not count against itself. */
      excludeOrderId: orderId,
    });

    if (!resourcePricing.ok) {
      return { error: resourcePricing.error, status: 400 };
    }

    if (itemsProvided) {
      const combinationPricing = await applyVariantCombinationPricing(
        db,
        user.tenantId,
        resourcePricing.items,
      );

      if (!combinationPricing.ok) {
        return { error: combinationPricing.error, status: 400 };
      }

      resourcePricing.items = combinationPricing.items;
    }
  }

  /*
   * A draw from the membership pot, resolved here rather than at the wallet
   * block further down because it changes what this block has to do.
   *
   * Settling from membership credit requires the record to carry its
   * membership run - that id is what `recordMembershipUsage` books the draw
   * against - and the run is only ever written by the recompute below. So a
   * bare draw (which sends no items and no consent) used to arrive at a record
   * with no membershipId and be refused with "not on a membership, so there
   * is no credit to draw from it": the pot the owner could see, and the one
   * the server would allow, were decided by different things.
   *
   * The fix is not to relax `moveMembershipCredit` - a record genuinely
   * without a run must not have credit taken from it. It is to make the draw
   * imply the membership state it depends on, which is the same rule the
   * edit screen now derives: the membership pot implies the discount, and the
   * discount implies the run. One rule, enforced on both sides of the wire.
   */
  const membershipDrawRequested =
    body.walletDraw !== undefined &&
    String(body.walletPot || "wallet")
      .trim()
      .toLowerCase() === "membership";

  /*
   * Hoisted out of the block below because the wallet draw needs it, and the
   * draw happens BEFORE the order UPDATE that would have persisted it.
   *
   * `moveOrderWallet` is deliberately its own transaction so a failure leaves
   * the record untouched, which means it cannot see anything this request has
   * computed - only what was already on the row. A draw that implies a
   * discount therefore has to be handed its own figures explicitly, or it
   * prices the draw against the bill as it was before the discount and takes
   * credit for money the member was never going to owe.
   */
  let membership = null;

  /*
   * The bill as this request re-prices it. Null until the block below has
   * run, and only ever read by a wallet draw - which is what guarantees the
   * block has run by then: `membershipDrawRequested` is one of the block's
   * three triggers, and a general draw only reads it after sending a consent
   * of its own, which is the second.
   */
  let recomputedTotal = null;

  const pricingProvided =
    body.manualDiscount !== undefined || body.taxRate !== undefined;

  const modeProvided = body.mode !== undefined;

  const nextMode = modeProvided
    ? String(body.mode || "pickup").trim()
    : beforeSnapshot.mode;

  let nextDeliveryFee = Number(beforeSnapshot.deliveryFee || 0);

  if (modeProvided) {
    const { rows: tenantRows } = await db.query(
      `
        SELECT template, "deliveryFee"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    nextDeliveryFee =
      nextMode === "delivery" && supportsDelivery(tenantRows[0]?.template)
        ? Number(tenantRows[0]?.deliveryFee || 0)
        : 0;
  }

  if (
    itemsProvided ||
    consentProvided ||
    membershipDrawRequested ||
    pricingProvided ||
    modeProvided
  ) {
    /*
     * Normalized: when the request carries no item list, the bill is
     * re-derived from what is STORED, and a booking written before the
     * booking route stored canonical lines would otherwise re-price to
     * ₹0 the moment anything else on it was touched - membership
     * consent or a draw is enough to reach this block.
     */
    const beforeItems = normalizeOrderItems(beforeSnapshot.items);

    const normalizedItems = itemsProvided
      ? resourcePricing.items || normalizeOrderItems(body.items)
      : beforeItems;

    const subtotal = itemsSubtotal(normalizedItems);

    const deliveryFee = nextDeliveryFee;

    const itemsChanged =
      itemsProvided &&
      (normalizedItems.length !== beforeItems.length ||
        normalizedItems.some((item, i) => {
          const prev = beforeItems[i];

          return (
            !prev ||
            (prev.name || "") !== (item.name || "") ||
            Number(prev.qty || 0) !== Number(item.qty || 0) ||
            Number(prev.unitPrice || 0) !== Number(item.unitPrice || 0)
          );
        }));

    /*
     * Re-derive the membership discount for the edited item set rather
     * than reusing the snapshot taken when the order was created: the
     * discount only applies to eligible items and is capped by the
     * member's remaining balance, so adding or removing a line has to
     * move the number. The stored total convention still holds -
     * total = subtotal + deliveryFee − membershipDiscount.
     *
     * Recomputed only when the lines actually moved or the owner
     * flipped the toggle: a save that touches just the payment fields
     * must not quietly shrink the total because the member's balance
     * happened to change elsewhere in between.
     *
     * A membership draw is the third trigger. Not for the discount's sake -
     * this is the only path that puts `membershipId` on the record, and
     * without it the draw has nothing to book against and is refused.
     */
    membership = await recomputeMembership({
      tenantId: user.tenantId,
      order: beforeSnapshot,
      customerId: effectiveCustomerId,
      items: normalizedItems,
      /*
       * Consent wins when it was sent: the body said which way the toggle
       * is, and guessing over an explicit answer would be worse than
       * honouring it. Failing that a membership draw means the discount is
       * on - the pot and the discount are one decision, and a draw that
       * quietly left the bill at full price while booking the run would
       * charge the member the credit without giving them the benefit.
       */
      applyMembership: consentProvided
        ? body.applyMembership === true
        : membershipDrawRequested || beforeSnapshot.membershipApplied === true,
      membershipId: body.membershipId || null,
      recompute:
        itemsChanged ||
        consentChanged ||
        membershipDrawRequested ||
        Boolean(body.membershipId && body.membershipId !== beforeSnapshot.membershipId),
    });

    const membershipDiscount = membership.membershipDiscount;

    const pricing = computeOrderPricing({
      subtotal,
      deliveryFee,
      membershipDiscount,
      manualDiscount:
        body.manualDiscount !== undefined
          ? body.manualDiscount
          : beforeSnapshot.manualDiscount,
      taxRate:
        body.taxRate !== undefined ? body.taxRate : beforeSnapshot.taxRate,
      gst: await loadGstContext({
        db,
        tenantId: user.tenantId,
        items: normalizedItems,
        customerId: effectiveCustomerId,
      }),
    });

    const total = pricing.total;

    recomputedTotal = total;

    if (itemsProvided) {
      setParts.push(`"items"=$${draft.index++}::jsonb`);
      values.push(JSON.stringify(normalizedItems));
    }

    if (modeProvided) {
      setParts.push(`"mode"=$${draft.index++}`);
      values.push(nextMode);

      setParts.push(`"deliveryFee"=$${draft.index++}`);
      values.push(nextDeliveryFee);
    }

    setParts.push(`"subtotal"=$${draft.index++}`);
    values.push(pricing.subtotal);

    setParts.push(`"manualDiscount"=$${draft.index++}`);
    values.push(pricing.manualDiscount);

    setParts.push(`"taxRate"=$${draft.index++}`);
    values.push(pricing.taxRate);

    setParts.push(`"taxAmount"=$${draft.index++}`);
    values.push(pricing.taxAmount);

    setParts.push(`"total"=$${draft.index++}`);
    values.push(total);

    if (membership.recomputed) {
      setParts.push(`"membershipApplied"=$${draft.index++}`);
      values.push(membership.membershipApplied);

      setParts.push(`"membershipDiscount"=$${draft.index++}`);
      values.push(membershipDiscount);

      setParts.push(`"membershipItems"=$${draft.index++}::jsonb`);
      values.push(JSON.stringify(membership.membershipItems));

      setParts.push(`"membershipEligibleAmount"=$${draft.index++}`);
      values.push(membership.membershipEligibleAmount);

      /*
       * The run behind the discount. Completion settles the credit
       * against membershipId, so applying a discount without it
       * would grant the benefit and never draw the allowance -
       * and withdrawing one must clear it so nothing settles.
       */
      setParts.push(`"membershipPlanId"=$${draft.index++}`);
      values.push(membership.membershipPlanId);

      setParts.push(`"membershipId"=$${draft.index++}`);
      values.push(membership.membershipId);
    }

    /*
     * The discount can move without consent being sent, when a membership
     * draw implied it. `consentChanged` alone would leave that re-price
     * unlogged - a bill that got cheaper with nothing in the timeline to
     * say why.
     */
    const discountWasOn = beforeSnapshot.membershipApplied === true;
    const discountIsOn = membership.membershipApplied === true;

    const membershipStateMoved =
      consentChanged ||
      (membership.recomputed &&
        !consentProvided &&
        discountWasOn !== discountIsOn);

    if (membershipStateMoved) {
      events.push({
        eventType: "membership_changed",
        summary: discountIsOn
          ? `Membership discount applied (−${Math.round(membershipDiscount)})`
          : "Membership discount removed",
        detail: {
          before: discountWasOn,
          after: discountIsOn,
          membershipDiscount,
          /*
           * Why there was no toggle to click. Without this the entry reads
           * as a consent the owner gave, on a screen that no longer offers
           * one - the kind of history that cannot be reconciled with the
           * screen it was produced by.
           */
          ...(consentChanged ? {} : { impliedBy: "membership_wallet_draw" }),
        },
      });
    }

    if (itemsChanged) {
      events.push({
        eventType: "items_changed",
        summary: `Items updated (${normalizedItems.length} line item${normalizedItems.length === 1 ? "" : "s"})`,
        detail: {
          beforeCount: beforeItems.length,
          afterCount: normalizedItems.length,
          subtotal,
          total,
        },
      });
    }
  }

  return { resourcePricing, membershipDrawRequested, membership, recomputedTotal, nextMode };
}

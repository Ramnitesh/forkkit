"use client";

import { orderBalanceDue } from "@/lib/payments/order-payments";
import { pointsValueOf } from "@/lib/payments/points-value";
import { useMemo, useEffect, useCallback } from "react";
import { supportsDelivery } from "@/lib/business/business-capabilities";
import {
  orderItemsFromCart,
  resourceQuantitiesFromCart,
  computeCartPricing,
} from "@/components/pos/shared/pos-utils";
import { quoteOrder, apiJson, refreshHeldOrders } from "@/lib/pos/api";
import { getRecordKind } from "@/lib/auth/record-access";
import { isResourceMode } from "./helpers";

/* Prices the cart and keeps held orders and resources current. */
export function useCartPricing({
  mode,
  tenant,
  paymentMode,
  splitPayments,
  cart,
  posSchedule,
  outletId,
  draft,
  customer,
  manualDiscount,
  taxRate,
  setQuote,
  setQuoteLoading,
  quote,
  resources,
  bookingsEnabled,
  posConfig,
  setResourceAvailability,
  currentOutlet,
  setHeldOrders,
  refreshTimer,
  cartRef,
  setCart,
  membership,
}) {
  const deliveryFee =
    mode === "delivery" ? Number(tenant?.deliveryFee || 0) : 0;

  const deliveryAvailable = supportsDelivery(tenant?.template);

  const membershipTender =
    paymentMode === "membership" && splitPayments.length === 0;

  const quoteItems = useMemo(() => orderItemsFromCart(cart), [cart]);

  const quoteResourceQuantities = useMemo(
    () => resourceQuantitiesFromCart(cart),
    [cart],
  );

  const quoteKey = useMemo(
    () =>
      JSON.stringify({
        items: quoteItems,
        resourceQuantities: quoteResourceQuantities,
        scheduledAt: posSchedule,
        outletId,
        excludeOrderId: draft?.id || null,
        customerId: customer?.id || null,
        applyMembership: membershipTender,
        membershipId: membershipTender ? membership?.id : null,
        manualDiscount,
        taxRate,
        mode,
      }),
    [
      quoteItems,
      quoteResourceQuantities,
      posSchedule,
      outletId,
      draft?.id,
      customer?.id,
      membershipTender,
      membership?.id,
      manualDiscount,
      taxRate,
      mode,
    ],
  );

  useEffect(() => {
    if (!cart.length) {
      setQuote(null);
      setQuoteLoading(false);
      return;
    }

    let active = true;
    setQuoteLoading(true);

    const timer = window.setTimeout(async () => {
      try {
        const payload = await quoteOrder({
          items: quoteItems,
          resourceQuantities: quoteResourceQuantities,
          scheduledAt: posSchedule ? new Date(posSchedule).toISOString() : null,
          outletId: outletId && outletId !== "all" ? outletId : null,
          excludeOrderId: draft?.id || null,
          customerId: customer?.id || null,
          applyMembership: membershipTender,
          ...(membershipTender && membership ? { membershipId: membership.id } : {}),
          manualDiscount,
          taxRate,
          mode,
        });

        if (active) setQuote(payload.quote || null);
      } catch {
        if (active) setQuote(null);
      } finally {
        if (active) setQuoteLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [quoteKey]);

  /* A collected bill keeps the discount it was billed with, whatever method is selected now. */
  const settledDiscount =
    draft && String(draft.paymentStatus || "") === "paid" && orderBalanceDue(draft) <= 0.01
      ? Number(draft.membershipDiscount || 0)
      : 0;

  const pricing = useMemo(() => {
    const local = computeCartPricing({
      cart,
      deliveryFee,
      membershipDiscount: membershipTender
        ? Number(quote?.membershipDiscount || 0)
        : settledDiscount,
      manualDiscount,
      taxRate,
    });

    /*
     * A GST-registered business is taxed per item on the server, so the
     * server's figures win - but only while they describe this cart: a
     * quote still in flight for an older cart must not size the bill.
     */
    const server =
      quote?.gstApplied &&
      !settledDiscount &&
      Math.abs(Number(quote.subtotal) - local.subtotal) < 0.005 &&
      Math.abs(Number(quote.manualDiscount) - local.manualDiscount) < 0.005 &&
      Math.abs(Number(quote.deliveryFee) - local.deliveryFee) < 0.005
        ? {
            taxRate: quote.taxRate,
            taxable: quote.taxable,
            taxAmount: quote.taxAmount,
            total: quote.total,
            gstApplied: true,
            gstRates: quote.gstRates || [],
            gstIncluded: Number(quote.gstIncluded || 0),
          }
        : {};

    return {
      ...local,
      ...server,
      /* Points redeemed on this record: off what is charged, not off total. */
      pointsValue: pointsValueOf(draft),
    };
  },
    [
      draft,
      cart,
      deliveryFee,
      membershipTender,
      quote,
      settledDiscount,
      manualDiscount,
      taxRate,
    ],
  );

  const membershipDiscount = Number(pricing.membershipDiscount || 0);

  const maxDiscount = Math.max(0, pricing.subtotal - membershipDiscount);

  const cartQuantities = useMemo(() => {
    const result = {};

    for (const item of cart) {
      result[item.productId] = (result[item.productId] || 0) + item.qty;
    }

    return result;
  }, [cart]);

  /*
   * Resource lines are the single source of truth for which resources a
   * booking is attached to. Removing the line unlinks the resource on the
   * next order write; adding a zero-priced one still links it.
   *
   * A record's kind is authoritative: getRecordKind() reads the stored
   * mode and falls back to the schedule, matching the Orders screen. A
   * new record uses the register's configured type (booking/appointment)
   * rather than assuming the `mode` state is already the right value.
   */
  const hasActiveResources = resources.some(
    (resource) => resource.isActive !== false,
  );

  const isBookingRegister = Boolean(
    bookingsEnabled || posConfig?.allowBookings || posConfig?.allowAppointments,
  );

  const bookingRecord = useMemo(() => {
    if (draft) {
      return (
        getRecordKind({ ...draft, mode: mode || draft.mode }) === "booking"
      );
    }

    return isBookingRegister && isResourceMode(mode);
  }, [draft, isBookingRegister, mode]);

  const resourceRequired = bookingRecord && hasActiveResources;

  /*
   * Refresh the live count whenever the operator changes the booking time,
   * branch or the record being edited. The same slot is sent to the write
   * path, so what the card shows and what the server accepts agree.
   */
  useEffect(() => {
    if (resources.length === 0) {
      setResourceAvailability({});
      return undefined;
    }

    let active = true;
    const params = new URLSearchParams();
    const scheduledAt = posSchedule
      ? new Date(posSchedule).toISOString()
      : new Date().toISOString();

    params.set("scheduledAt", scheduledAt);

    if (outletId && outletId !== "all") {
      params.set("outletId", outletId);
    }

    if (draft?.id) {
      params.set("excludeOrderId", draft.id);
    }

    const timer = window.setTimeout(() => {
      apiJson(`/api/business/resources/availability?${params.toString()}`)
        .then((data) => {
          if (active) setResourceAvailability(data.resourceAvailability || {});
        })
        .catch(() => {
          if (active) setResourceAvailability({});
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [resources.length, posSchedule, outletId, draft?.id]);

  const reloadHeld = useCallback(() => {
    const targetOutlet = outletId;

    refreshHeldOrders(targetOutlet)
      .then((orders) => {
        if (currentOutlet.current === targetOutlet) setHeldOrders(orders);
      })
      .catch(() => {});
  }, [outletId]);

  const scheduleHeldReload = useCallback(() => {
    window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(reloadHeld, 600);
  }, [reloadHeld]);

  useEffect(
    () => () => {
      window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  const changeNotes = useCallback((id, patch) => {
    const nextCart = (cartRef.current || []).map((item) =>
      item.lineId === id ? { ...item, ...patch } : item,
    );

    // Update the ref immediately so the save handler always reads
    // the latest note, even before the next render.
    cartRef.current = nextCart;
    setCart(nextCart);
  }, []);

  return {
    deliveryAvailable,
    membershipTender,
    pricing,
    maxDiscount,
    cartQuantities,
    isBookingRegister,
    bookingRecord,
    resourceRequired,
    reloadHeld,
    scheduleHeldReload,
    changeNotes,
  };
}

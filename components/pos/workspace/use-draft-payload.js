"use client";

import { useCallback, useRef, useEffect } from "react";
import { getRecordKind } from "@/lib/auth/record-access";
import {
  resourceIdsFromCart,
  resourceQuantitiesFromCart,
  orderItemsFromCart,
} from "@/components/pos/shared/pos-utils";
import { localBusinessDate } from "@/lib/pos/api";
import {
  isResourceMode,
  DEFAULT_TAX_RATE,
  orderEditSnapshot,
  cartSnapshot,
} from "./helpers";

/* What an order write carries, and emptying the register. */
export function useDraftPayload({
  cart,
  mode,
  draftRef,
  isBookingRegister,
  customer,
  posAddress,
  posSchedule,
  posNotes,
  manualDiscount,
  taxRate,
  billing,
  membershipTender,
  outletId,
  canAssignStaff,
  isStaffUser,
  assignedStaffId,
  busy,
  charging,
  cartRef,
  customerRequest,
  setMode,
  setCart,
  setSuccess,
  setCustomer,
  setMembership,
  membership,
  setWalletInfo,
  setManualDiscount,
  setTaxRate,
  setTender,
  setSplitPayments,
  setPaymentMode,
  saveGeneration,
  setDraft,
  setAssignedStaffId,
  setPosAddress,
  setPosSchedule,
  setPosNotes,
  setStatusNote,
  setPendingStatus,
  setQuote,
  markSavedEditSnapshot,
  markSavedCartSnapshot,
  refreshTimer,
  setLastPaidBill,
}) {
  /*
   * Declared before the save callbacks that depend on it: referencing a
   * callback in a later useCallback dep array would otherwise read this
   * const before initialization on the first render.
   */
  const buildPayload = useCallback(
    (cartOverride = cart, modeOverride = mode) => {
      /*
       * Order modes (dine-in / pickup / delivery) never carry resource
       * links; only booking-like records do. Use the same record-kind
       * rule as the Orders screen, and fall back to the register's
       * configured type while no record exists yet.
       */
      const currentRecord = draftRef.current;
      const booking = currentRecord?.id
        ? getRecordKind({
            ...currentRecord,
            mode: modeOverride || currentRecord.mode,
          }) === "booking"
        : isBookingRegister && isResourceMode(modeOverride);
      const resourceIds = booking ? resourceIdsFromCart(cartOverride) : [];
      const resourceQuantities = booking
        ? resourceQuantitiesFromCart(cartOverride)
        : {};

      return {
        items: orderItemsFromCart(cartOverride),
        mode: modeOverride,
        customer: {
          name: customer?.name || customer?.phone || "Walk-in",
          phone: customer?.phone || null,
          /*
           * Order-scoped location: typed against THIS order in the register,
           * never copied from the directory. Empty is allowed - it is the
           * same "(optional)" field the New Order dialog ships.
           */
          address: posAddress.trim() || null,
        },
        /*
         * Schedule slot. Optional for every mode the register can start -
         * the server validates bookings separately, and it stores whatever
         * parses (ISO), else nothing.
         */
        scheduledAt: posSchedule ? new Date(posSchedule).toISOString() : null,
        notes: posNotes.trim() || null,
        customerId: customer?.id || null,
        manualDiscount,
        taxRate,
        docTypeOverride: billing?.docType || null,
        buyerGstin: billing?.buyerGstin || null,
        applyMembership: membershipTender,
        ...(membershipTender && membership ? { membershipId: membership.id } : {}),
        businessDate: localBusinessDate(),
        outletId: outletId && outletId !== "all" ? outletId : null,
        /*
         * Keep the pot a record already settled with. Re-labelling a
         * wallet-paid record "external" on an ordinary item save would trip
         * the server's "return the wallet money first" guard and make the
         * record un-editable. A record with no pot money keeps the old
         * membership/external answer.
         */
        paymentSource:
          Number(currentRecord?.walletApplied || 0) > 0.01 ||
          Number(currentRecord?.membershipWalletPaid || 0) > 0.01
            ? String(currentRecord?.paymentSource || "membership")
            : membershipTender
              ? "membership"
              : "external",
        resourceId: resourceIds[0] || null,
        resourceIds,
        resourceQuantities,
        /* A staff member with no assignee yet leaves it to the server, which assigns them. */
        ...(canAssignStaff && (assignedStaffId || !isStaffUser)
          ? { assignedStaffId: assignedStaffId || null }
          : {}),
      };
    },
    [
      cart,
      mode,
      customer,
      posAddress,
      posSchedule,
      posNotes,
      manualDiscount,
      taxRate,
      billing,
      membershipTender,
      membership?.id,
      outletId,
      canAssignStaff,
      isStaffUser,
      assignedStaffId,
      isBookingRegister,
    ],
  );

  /*
   * The note text is already staged on the cart line by the cart editor.
   * "Done" only leaves the inline editor; nothing is written until the
   * header's Save button is pressed.
   */
  const saveItemNote = useCallback(
    (id) => {
      if (busy || charging) return false;

      return Boolean(
        (cartRef.current || []).some((item) => item.lineId === id),
      );
    },
    [busy, charging],
  );

  const clearCart = useCallback(
    (nextMode = mode) => {
      customerRequest.current += 1;
      setMode(nextMode);
      setCart([]);
      setSuccess(null);
      setCustomer(null);
      setMembership(null);
      setWalletInfo(null);
      setManualDiscount(0);
      setTaxRate(DEFAULT_TAX_RATE);
      setTender("");
      setSplitPayments([]);
      setPaymentMode("cash");
      saveGeneration.current += 1;
      cartRef.current = [];
      draftRef.current = null;
      setDraft(null);
      setAssignedStaffId("");
      setPosAddress("");
      setPosSchedule("");
      setPosNotes("");
      setStatusNote("");
      setPendingStatus("");
      setQuote(null);
      markSavedEditSnapshot(
        orderEditSnapshot({ taxRate: DEFAULT_TAX_RATE, mode: nextMode }),
      );
      markSavedCartSnapshot(cartSnapshot([]));
    },
    [markSavedCartSnapshot, markSavedEditSnapshot, mode],
  );

  const previousOutlet = useRef(outletId);

  useEffect(() => {
    if (previousOutlet.current === outletId) return;

    previousOutlet.current = outletId;
    window.clearTimeout(refreshTimer.current);
    clearCart();
    setLastPaidBill(null);
  }, [outletId, clearCart]);

  return { buildPayload, saveItemNote, clearCart };
}

"use client";

import { useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";
import { canEditRecord } from "@/lib/orders/order-status";
import { orderEditSnapshot, DEFAULT_TAX_RATE } from "./helpers";

/* Warns before leaving with edits, and keeps the refs the actions read. */
export function useUnsavedGuard({
  hasUnsavedChanges,
  outletId,
  cart,
  draft,
  completedEditUnlocked,
  setCart,
  tenant,
  loadOrderId,
  posConfig,
  setMode,
  markSavedEditSnapshot,
}) {
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    // Native prompt for refreshes/tab closes; in-app exits use ConfirmDialog.
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedChanges]);

  const refreshTimer = useRef(null);

  const currentOutlet = useRef(outletId);

  currentOutlet.current = outletId;

  // Keep the latest cart/order available to queued saves without waiting for
  // a React render, and serialize writes so rapid clicks cannot race.
  const cartRef = useRef(cart);

  const draftRef = useRef(draft);

  const orderSaveQueue = useRef(Promise.resolve());

  const saveGeneration = useRef(0);

  const modeInitialized = useRef(false);

  /*
   * Cart edits are staged locally now. Adds, quantity changes, removals and
   * item notes all stay pending until the header's Save button (or an action
   * like KOT / bill / charge, which saves first) writes the whole order.
   */
  const stageCart = useCallback(
    (nextCart) => {
      const existingOrder = draftRef.current;
      const completedUnlocked =
        String(existingOrder?.status || "")
          .trim()
          .toLowerCase() === "completed" && completedEditUnlocked;

      if (
        existingOrder &&
        !canEditRecord(existingOrder) &&
        !completedUnlocked
      ) {
        toast.error("This order is locked. Unlock it to make changes.");
        return false;
      }

      cartRef.current = nextCart;
      setCart(nextCart);
      return true;
    },
    [completedEditUnlocked],
  );

  /*
   * The initial mode was computed before the tenant (and therefore the
   * industry config) had loaded, so it could still be the retail default
   * "pickup" in a booking/appointment register. Once the tenant arrives,
   * adopt the register's configured order type unless an order is being
   * opened - that one supplies its own mode from the record.
   */
  useEffect(() => {
    if (modeInitialized.current || !tenant) return;

    modeInitialized.current = true;

    if (loadOrderId) return;

    const configuredMode = posConfig?.modes?.[0];

    if (configuredMode) {
      setMode(configuredMode);
      markSavedEditSnapshot(
        orderEditSnapshot({ taxRate: DEFAULT_TAX_RATE, mode: configuredMode }),
      );
    }
  }, [tenant, posConfig, loadOrderId, markSavedEditSnapshot]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  return {
    refreshTimer,
    currentOutlet,
    cartRef,
    draftRef,
    orderSaveQueue,
    saveGeneration,
    stageCart,
  };
}

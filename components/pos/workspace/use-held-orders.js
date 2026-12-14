"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import {
  cartLineFromOrderItem,
  firstImageUrl,
  cartLineFromResource,
  recordKindLabel,
} from "@/components/pos/shared/pos-utils";
import { getRecordKind } from "@/lib/auth/record-access";
import { updateOrder } from "@/lib/pos/api";
import {
  cartSnapshot,
  DEFAULT_TAX_RATE,
  toLocalInput,
  orderEditSnapshot,
} from "./helpers";

/* Recalling and discarding held orders. */
export function useHeldOrders({
  products,
  resources,
  saveGeneration,
  cartRef,
  draftRef,
  setCart,
  markSavedCartSnapshot,
  setDraft,
  setMobilePane,
  setMode,
  setManualDiscount,
  setTaxRate,
  setSplitPayments,
  setTender,
  setPaymentMode,
  setPosAddress,
  setPosSchedule,
  setPosNotes,
  setStatusNote,
  setPendingStatus,
  markSavedEditSnapshot,
  selectCustomer,
  setCustomer,
  setMembership,
  searchParams,
  router,
  charging,
  cart,
  hasUnsavedChanges,
  setConfirmAction,
  setHeldOpen,
  draft,
  clearCart,
  setHeldOrders,
}) {
  const applyRecall = useCallback(
    (order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const nextCart = items.map(cartLineFromOrderItem);
      const productImageById = new Map(
        (products || []).map((product) => [product.id, firstImageUrl(product?.images)]),
      );
      for (const line of nextCart) {
        if (!line.image && line.productId) {
          line.image = productImageById.get(line.productId) || null;
        }
      }
      const linkedResourceIds =
        getRecordKind(order) === "booking"
          ? [
              ...(Array.isArray(order.resourceIds) ? order.resourceIds : []),
              order.resourceId,
            ].filter(Boolean)
          : [];
      const storedResourceQuantities = {
        ...(order.customer?.resourceQuantities || {}),
        ...(order.resourceQuantities || {}),
      };

      const represented = new Set(
        nextCart
          .filter((item) => item._resource)
          .map((item) => item.resourceId),
      );

      for (const resourceId of linkedResourceIds) {
        if (represented.has(resourceId)) continue;

        const resource = resources.find((item) => item.id === resourceId);

        if (resource) {
          nextCart.push({
            ...cartLineFromResource(resource),
            qty: Math.max(
              1,
              Math.floor(Number(storedResourceQuantities[resourceId] || 1)),
            ),
          });
          represented.add(resourceId);
        }
      }

      // A recall replaces the whole ticket: discard queued writes from the
      // bill that was on screen, and treat the recalled record as clean.
      saveGeneration.current += 1;
      cartRef.current = nextCart;
      draftRef.current = order;

      setCart(nextCart);
      markSavedCartSnapshot(cartSnapshot(nextCart));
      setDraft(order);
      setMobilePane("cart");
      const savedMode =
        order.mode ||
        (getRecordKind(order) === "booking" ? "booking" : "dine-in");
      setMode(savedMode);
      setManualDiscount(Number(order.manualDiscount || 0));
      setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
      setSplitPayments([]);
      setTender("");
      setPaymentMode("cash");
      // The recalled order's own optional details read back into the
      // register, so they can be edited and saved again unchanged.
      const savedAddress = order.customer?.address || "";
      const savedSchedule = toLocalInput(order.scheduledAt);
      const savedNotes = order.notes || "";
      setPosAddress(savedAddress);
      setPosSchedule(savedSchedule);
      setPosNotes(savedNotes);
      setStatusNote(order.trackingNote || "");
      setPendingStatus(String(order.status || ""));

      const nextCustomer = order.customer
        ? {
            id: order.customerId || null,
            ...order.customer,
          }
        : null;

      markSavedEditSnapshot(
        orderEditSnapshot({
          mode: savedMode,
          customer: nextCustomer,
          posAddress: savedAddress,
          posSchedule: savedSchedule,
          posNotes: savedNotes,
          manualDiscount: Number(order.manualDiscount || 0),
          taxRate: Number(order.taxRate ?? DEFAULT_TAX_RATE),
        }),
      );

      if (nextCustomer) {
        selectCustomer(nextCustomer);
      } else {
        setCustomer(null);
        setMembership(null);
      }

      if (order?.id) {
        const params = new URLSearchParams(searchParams.toString());

        params.delete("id");
        params.delete("newOrder");
        params.set("view", "pos");
        params.set("orderId", order.id);

        router.replace(`/business/orders?${params.toString()}`, {
          scroll: false,
        });
      }

      return true;
    },
    [
      products,
      resources,
      selectCustomer,
      router,
      searchParams,
      markSavedCartSnapshot,
      markSavedEditSnapshot,
    ],
  );

  /*
   * Recall always confirms: the operator is opening a specific held record,
   * which may be an order, booking or appointment. Name that type in the copy
   * so the switch from the currently opened item is unambiguous.
   */
  const recallOrder = useCallback(
    (order) => {
      if (charging) return false;

      const typeLabel = recordKindLabel(order?.mode).toLowerCase();
      const description = cart.length
        ? `The current POS will be set aside and this held ${typeLabel} will be opened in the register.`
        : hasUnsavedChanges
          ? `Your unsaved changes will be discarded and this held ${typeLabel} will be opened in the register.`
          : `This held ${typeLabel} will be opened in the register.`;

      setConfirmAction({
        title: `Open this held ${typeLabel} instead of the current POS?`,
        description,
        confirmLabel: "Open item",
        onConfirm: () => {
          setConfirmAction(null);
          setHeldOpen(false);
          applyRecall(order);
        },
      });

      return true;
    },
    [applyRecall, cart.length, charging, hasUnsavedChanges],
  );

  const performDiscard = useCallback(
    async (order) => {
      try {
        await updateOrder(order.id, { status: "cancelled" });

        if (draft?.id === order.id) clearCart();

        setHeldOrders((current) =>
          current.filter((item) => item.id !== order.id),
        );
        toast.success("Held order cancelled");
      } catch (error) {
        toast.error(error.message);
      }
    },
    [charging, draft?.id, clearCart],
  );

  const discardHeld = useCallback(
    (order) => {
      if (charging) return;

      setConfirmAction({
        title: "Cancel this held order?",
        description: `${order?.token || "This held order"} will be marked cancelled.`,
        confirmLabel: "Cancel order",
        onConfirm: () => {
          setConfirmAction(null);
          setHeldOpen(false);
          performDiscard(order);
        },
      });
    },
    [charging, performDiscard],
  );

  return { recallOrder, discardHeld };
}

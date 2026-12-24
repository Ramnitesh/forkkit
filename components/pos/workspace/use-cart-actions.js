"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { canEditRecord } from "@/lib/orders/order-status";
import {
  resourceIdsFromCart,
  resourceAvailableLimit,
  cartLineFromProduct,
  cartLineFromResource,
} from "@/components/pos/shared/pos-utils";
import { updateOrder, createOrder } from "@/lib/pos/api";
import { orderItemOptionSignature, productHasOptions } from "@/lib/catalog/product-options";
import { orderEditSnapshot, cartSnapshot, isResourceMode } from "./helpers";

/* Saving the draft and changing its lines. */
export function useCartActions({
  editFieldsRef,
  cartRef,
  orderSaveQueue,
  draftRef,
  completedEditUnlocked,
  resourceRequired,
  buildPayload,
  setDraft,
  setAssignedStaffId,
  markSavedEditSnapshot,
  markSavedCartSnapshot,
  scheduleHeldReload,
  resources,
  resourceAvailability,
  stageCart,
  setOptionProduct,
  setMode,
  saveGeneration,
  setCart,
}) {
  const ensureDraft = useCallback(
    ({ tokenize = true } = {}) => {
      const writtenSnapshot = orderEditSnapshot(editFieldsRef.current);
      const writtenCartSnapshot = cartSnapshot(cartRef.current);

      // Join the same queue so a save cannot race a preceding one. Actions
      // like KOT, bill, hold or charge intentionally save the staged cart.
      const saveTask = orderSaveQueue.current
        .catch(() => {})
        .then(async () => {
          const latestCart = cartRef.current;

          if (!latestCart.length) {
            throw new Error("Add at least one item");
          }

          const latestDraft = draftRef.current;
          if (
            latestDraft &&
            !canEditRecord(latestDraft) &&
            !(
              String(latestDraft?.status || "")
                .trim()
                .toLowerCase() === "completed" && completedEditUnlocked
            )
          ) {
            throw new Error("This order is locked. Unlock it to make changes.");
          }

          /*
           * A booking/appointment has to name the table, room, chair or
           * other resource it holds. Zero-priced resources count - the
           * link is the requirement, not the charge.
           */
          if (
            resourceRequired &&
            resourceIdsFromCart(latestCart).length === 0
          ) {
            throw new Error(
              "Select at least one resource for this booking or appointment",
            );
          }

          const payload = buildPayload(latestCart);
          const existingOrder = draftRef.current;
          let result;

          if (existingOrder?.id) {
            result = await updateOrder(existingOrder.id, payload);
          } else {
            result = await createOrder({
              ...payload,
              status: "pending",
              tokenize,
            });
          }

          const order = result.order || result;

          if (!order?.id) {
            throw new Error("Order could not be saved");
          }

          draftRef.current = order;
          setDraft(order);
          setAssignedStaffId(order.assignedStaffId || "");
          markSavedEditSnapshot(writtenSnapshot);
          markSavedCartSnapshot(writtenCartSnapshot);
          scheduleHeldReload();

          return order;
        });

      orderSaveQueue.current = saveTask;
      return saveTask;
    },
    [
      buildPayload,
      scheduleHeldReload,
      resourceRequired,
      completedEditUnlocked,
      markSavedCartSnapshot,
      markSavedEditSnapshot,
    ],
  );

  // Product cards, resource cards and barcode scans all enter this path.
  const addCartLine = useCallback(
    (next) => {
      const current = cartRef.current || [];

      // A catalog item already in the cart must remain a single line. Match
      // by productId as well as lineId so the same product/resource
      // increments even if its cart-line key was generated differently.
      // Different add-ons are a different line, not extra quantity of the
      // plain item.
      const optionSignature = (line) => orderItemOptionSignature(line);
      const nextProductId = String(next.productId ?? next.resourceId ?? "");
      const nextSignature = optionSignature(next);
      const index = current.findIndex((item) => {
        const sameOptions = optionSignature(item) === nextSignature;
        const sameLine = item.lineId === next.lineId && sameOptions;
        const sameProduct =
          nextProductId &&
          String(item.productId ?? "") === nextProductId &&
          sameOptions;

        return sameLine || sameProduct;
      });

      if (next._resource) {
        const resourceId = next.resourceId || next.productId;
        const resource = resources.find((item) => item.id === resourceId);
        const limit = resourceAvailableLimit(resource, resourceAvailability);
        const currentQty = index === -1 ? 0 : Number(current[index].qty || 1);

        if (currentQty + Number(next.qty || 1) > limit) {
          toast.error(
            `Only ${limit} ${resource?.name || "resource"} can be added`,
          );
          return;
        }
      }

      const nextCart =
        index === -1
          ? [...current, next]
          : current.map((item, itemIndex) =>
              itemIndex === index
                ? {
                    ...item,
                    qty: Number(item.qty || 1) + Number(next.qty || 1),
                  }
                : item,
            );

      stageCart(nextCart);
    },
    [resources, resourceAvailability, stageCart],
  );

  const changeQty = useCallback(
    (id, qty) => {
      const current = cartRef.current || [];
      const line = current.find((item) => item.lineId === id);

      if (!line) return;

      const nextQty = Math.max(0, Math.floor(Number(qty) || 0));

      if (nextQty === Number(line.qty || 0)) return;

      if (line._resource) {
        const resourceId = line.resourceId || line.productId;
        const resource = resources.find((item) => item.id === resourceId);
        const limit = resourceAvailableLimit(resource, resourceAvailability);

        if (nextQty > limit) {
          toast.error(
            `Only ${limit} ${resource?.name || "resource"} can be added`,
          );
          return;
        }
      }

      const nextCart =
        nextQty <= 0
          ? current.filter((item) => item.lineId !== id)
          : current.map((item) =>
              item.lineId === id ? { ...item, qty: nextQty } : item,
            );

      stageCart(nextCart);
    },
    [resources, resourceAvailability, stageCart],
  );

  /* Another line of the same item beside this one, so each can carry its own note, staff or price. */
  const addNewLine = useCallback(
    (id) => {
      const current = cartRef.current || [];
      const index = current.findIndex((item) => item.lineId === id);

      if (index === -1 || current[index]._resource) return;

      const source = current[index];
      const copy = {
        ...source,
        lineId: `${String(source.lineId).split("~")[0]}~${Date.now().toString(36)}`,
        qty: 1,
        notes: "",
        _editingNotes: false,
      };

      stageCart([...current.slice(0, index + 1), copy, ...current.slice(index + 1)]);
    },
    [stageCart],
  );

  const changeProductQty = useCallback(
    (productId, qty) => {
      const line = (cartRef.current || []).find(
        (item) => item.productId === productId,
      );

      if (line) changeQty(line.lineId, qty);
    },
    [changeQty],
  );

  /*
   * Every product entry point - catalog card, barcode, scanner and quick
   * search - lands here. If the product carries options and the caller did
   * not already supply a selection, open the shared options sheet instead of
   * silently adding the base product.
   */
  const addProduct = useCallback(
    (product, options) => {
      if (!product) return;

      if (productHasOptions(product) && !options) {
        setOptionProduct(product);
        return;
      }

      addCartLine(cartLineFromProduct(product, options));
    },
    [addCartLine],
  );

  const addResource = useCallback(
    (resource) => addCartLine(cartLineFromResource(resource)),
    [addCartLine],
  );

  /*
   * Resource quantities are changed from both the catalog card and the cart
   * stepper. Both routes land in `changeQty`, which caps the count at the
   * resource's own `stockQty`.
   */
  const changeResourceQty = useCallback(
    (resourceId, qty) => {
      const line = (cartRef.current || []).find(
        (item) =>
          item._resource && (item.resourceId || item.productId) === resourceId,
      );

      if (line) changeQty(line.lineId, qty);
    },
    [changeQty],
  );

  /*
   * Resources belong only to booking/appointment records. Leaving those
   * modes removes their cart lines so an invisible resource cannot stay
   * charged on an order; the next save also clears resourceIds.
   */
  const handleModeChange = useCallback((nextMode) => {
    setMode(nextMode);

    if (isResourceMode(nextMode)) return;

    const current = cartRef.current || [];
    const nextCart = current.filter((item) => !item._resource);

    if (nextCart.length === current.length) return;

    saveGeneration.current += 1;
    cartRef.current = nextCart;
    setCart(nextCart);
  }, []);

  return {
    ensureDraft,
    changeQty,
    addNewLine,
    changeProductQty,
    addProduct,
    addResource,
    changeResourceQty,
    handleModeChange,
  };
}

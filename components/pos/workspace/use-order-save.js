"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { canEditRecord } from "@/lib/orders/order-status";
import { canonicalStatusKey } from "@/lib/orders/order-status-config";
import { updateOrder, createOrder } from "@/lib/pos/api";
import { cartLineFromOrderItem, firstImageUrl, cartLineFromResource } from "@/components/pos/shared/pos-utils";
import { getRecordKind } from "@/lib/auth/record-access";
import {
  toLocalInput,
  DEFAULT_TAX_RATE,
  cartSnapshot,
  orderEditSnapshot,
} from "./helpers";

/* The status editor, Save and discarding changes. */
export function useOrderSave({
  draftRef,
  setStatusOpen,
  setConfirmAction,
  completedEditUnlocked,
  pendingStatus,
  statusNoteRef,
  setStatusSaving,
  orderSaveQueue,
  setDraft,
  setStatusNote,
  setPendingStatus,
  scheduleHeldReload,
  hasUnsavedChanges,
  saving,
  charging,
  busy,
  saveGeneration,
  products,
  resources,
  cartRef,
  setCart,
  setMode,
  setManualDiscount,
  setTaxRate,
  setSplitPayments,
  setTender,
  setPaymentMode,
  setPosAddress,
  setPosSchedule,
  setPosNotes,
  markSavedCartSnapshot,
  markSavedEditSnapshot,
  selectCustomer,
  customerRequest,
  setCustomer,
  setMembership,
  setWalletInfo,
  mode,
  setSaving,
  editFieldsRef,
  buildPayload,
  setAssignedStaffId,
}) {
  /*
   * The status dialog saves itself. Its button writes only status and the
   * tracking note - other staged bill edits stay dirty - then refreshes the
   * draft so the header badge changes without another Save click. It joins
   * the same write queue as Save so the two cannot land out of order.
   */
  const saveStatusDialog = useCallback(async () => {
    const latest = draftRef.current;

    if (!latest?.id) {
      setStatusOpen(false);
      setConfirmAction(null);
      return;
    }

    const unlockedCompleted =
      String(latest.status || "")
        .trim()
        .toLowerCase() === "completed" && completedEditUnlocked;

    if (!canEditRecord(latest) && !unlockedCompleted) {
      toast.error("This order is locked. Unlock it to make changes.");
      return;
    }

    const nextStatus = String(
      canonicalStatusKey(pendingStatus) || pendingStatus || "",
    ).trim();
    const nextNote = String(statusNoteRef.current || "").trim();
    const currentStatus = String(
      canonicalStatusKey(latest.status) || latest.status || "",
    ).trim();

    const changes = {};

    if (nextStatus && nextStatus !== currentStatus) {
      changes.status = nextStatus;
    }
    if (nextNote !== String(latest.trackingNote || "").trim()) {
      changes.trackingNote = nextNote;
    }

    if (Object.keys(changes).length === 0) {
      setStatusOpen(false);
      setConfirmAction(null);
      return;
    }

    setStatusSaving(true);

    const saveTask = orderSaveQueue.current
      .catch(() => {})
      .then(async () => {
        const result = await updateOrder(latest.id, changes);
        const order = result.order || result;

        if (!order?.id) throw new Error("Status could not be saved");

        draftRef.current = order;
        setDraft(order);
        setStatusNote(order.trackingNote || "");
        setPendingStatus(String(order.status || ""));
        setStatusOpen(false);
        setConfirmAction(null);
        scheduleHeldReload();

        return order;
      });

    orderSaveQueue.current = saveTask;

    try {
      await saveTask;
      toast.success("Status updated");
    } catch (error) {
      toast.error(error?.message || "Could not update status");
    } finally {
      setStatusSaving(false);
    }
  }, [completedEditUnlocked, pendingStatus, scheduleHeldReload]);

  /*
   * Save commits the rest of the staged bill: cart lines, customer, address,
   * slot and order notes. Status and the tracking note have their own save
   * button in the status dialog, though a still-pending edit can ride along
   * here. Both writes share this queue, and only snapshots actually written
   * are marked clean - edits typed during the request stay dirty.
   */
  const handleResetUnsaved = useCallback(() => {
    if (!hasUnsavedChanges || saving || charging || busy) return;

    setConfirmAction({
      title: "Discard unsaved changes?",
      description: "This will reset the order to the last saved state.",
      confirmLabel: "Discard changes",
      onConfirm: () => {
        setConfirmAction(null);
        saveGeneration.current += 1;

        const order = draftRef.current;

        if (order?.id) {
          const items = Array.isArray(order.items) ? order.items : [];
          const nextCart = items.map(cartLineFromOrderItem);
          const productImageById = new Map(
            (products || []).map((product) => [
              product.id,
              firstImageUrl(product?.images),
            ]),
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

          const savedMode =
            order.mode ||
            (getRecordKind(order) === "booking" ? "booking" : "dine-in");
          const savedAddress = order.customer?.address || "";
          const savedSchedule = toLocalInput(order.scheduledAt);
          const savedNotes = order.notes || "";
          const nextCustomer = order.customer
            ? { id: order.customerId || null, ...order.customer }
            : null;

          cartRef.current = nextCart;
          setCart(nextCart);
          setMode(savedMode);
          setManualDiscount(Number(order.manualDiscount || 0));
          setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
          setSplitPayments([]);
          setTender("");
          setPaymentMode("cash");
          setPosAddress(savedAddress);
          setPosSchedule(savedSchedule);
          setPosNotes(savedNotes);
          setStatusNote(order.trackingNote || "");
          setPendingStatus(String(order.status || ""));

          markSavedCartSnapshot(cartSnapshot(nextCart));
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
            customerRequest.current += 1;
            setCustomer(null);
            setMembership(null);
            setWalletInfo(null);
          }

          toast.success("Unsaved changes discarded");
          return;
        }

        cartRef.current = [];
        setCart([]);
        setManualDiscount(0);
        setTaxRate(DEFAULT_TAX_RATE);
        setSplitPayments([]);
        setTender("");
        setPaymentMode("cash");
        setPosAddress("");
        setPosSchedule("");
        setPosNotes("");
        setStatusNote("");
        setPendingStatus("");
        customerRequest.current += 1;
        setCustomer(null);
        setMembership(null);
        setWalletInfo(null);
        markSavedCartSnapshot(cartSnapshot([]));
        markSavedEditSnapshot(
          orderEditSnapshot({
            mode,
            customer: null,
            posAddress: "",
            posSchedule: "",
            posNotes: "",
            manualDiscount: 0,
            taxRate: DEFAULT_TAX_RATE,
          }),
        );
        toast.success("Unsaved changes cleared");
      },
    });
  }, [
    busy,
    charging,
    hasUnsavedChanges,
    markSavedCartSnapshot,
    markSavedEditSnapshot,
    mode,
    products,
    resources,
    saving,
    selectCustomer,
  ]);

  const handleSave = useCallback(async () => {
    if (saving || charging || busy || !hasUnsavedChanges) return;

    const unlockedCompleted =
      String(draftRef.current?.status || "")
        .trim()
        .toLowerCase() === "completed" && completedEditUnlocked;

    if (
      draftRef.current &&
      !canEditRecord(draftRef.current) &&
      !unlockedCompleted
    ) {
      toast.error("This order is locked. Unlock it to make changes.");
      return;
    }

    if (!draftRef.current?.id && !(cartRef.current || []).length) {
      toast.error("Add an item before saving this order");
      return;
    }

    setSaving(true);
    const generation = saveGeneration.current;
    const note = String(statusNoteRef.current || "").trim();
    const writtenSnapshot = orderEditSnapshot(editFieldsRef.current);
    const writtenCartSnapshot = cartSnapshot(cartRef.current);

    const saveTask = orderSaveQueue.current
      .catch(() => {})
      .then(async () => {
        if (generation !== saveGeneration.current) {
          throw new Error("This bill changed. Review it and save again.");
        }

        const latestCart = cartRef.current || [];
        const latestOrder = draftRef.current;

        if (latestOrder && !canEditRecord(latestOrder) && !unlockedCompleted) {
          throw new Error("This order is locked. Unlock it to make changes.");
        }
        if (!latestOrder?.id && !latestCart.length) {
          throw new Error("Add an item before saving this order");
        }

        const payload = buildPayload(latestCart);

        if (note !== String(latestOrder?.trackingNote || "").trim()) {
          payload.trackingNote = note;
        }
        if (
          String(canonicalStatusKey(pendingStatus) || pendingStatus || "") !==
          String(
            canonicalStatusKey(latestOrder?.status) ||
              latestOrder?.status ||
              "",
          )
        ) {
          payload.status = pendingStatus;
        }

        const result = latestOrder?.id
          ? await updateOrder(latestOrder.id, payload)
          : await createOrder({
              ...payload,
              status: "pending",
              tokenize: true,
            });
        const order = result.order || result;

        if (!order?.id) throw new Error("Order could not be saved");
        if (generation !== saveGeneration.current) return false;

        draftRef.current = order;
        setDraft(order);
        setAssignedStaffId(order.assignedStaffId || "");

        if (String(statusNoteRef.current || "").trim() === note) {
          setStatusNote(order.trackingNote || "");
        }
        setPendingStatus(String(order.status || ""));
        markSavedEditSnapshot(writtenSnapshot);
        markSavedCartSnapshot(writtenCartSnapshot);
        scheduleHeldReload();

        return true;
      });

    orderSaveQueue.current = saveTask;

    try {
      const saved = await saveTask;
      if (saved) toast.success("Order saved");
    } catch (error) {
      toast.error(error?.message || "Could not save order");
    } finally {
      setSaving(false);
    }
  }, [
    saving,
    charging,
    busy,
    hasUnsavedChanges,
    completedEditUnlocked,
    pendingStatus,
    buildPayload,
    markSavedCartSnapshot,
    markSavedEditSnapshot,
    scheduleHeldReload,
  ]);

  return { saveStatusDialog, handleResetUnsaved, handleSave };
}

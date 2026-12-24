"use client";

import { useCallback, useRef } from "react";
import { toast } from "sonner";
import { canEditRecord } from "@/lib/orders/order-status";
import { updateOrder } from "@/lib/pos/api";
import { findProductByCode } from "@/components/pos/shared/pos-utils";

/* Staff assignment, barcode scans and starting a new record. */
export function useNewOrder({
  canAssignStaff,
  assignmentSaving,
  assignmentLocked,
  draftRef,
  isCompletedDraft,
  completedEditUnlocked,
  assignedStaffId,
  setAssignedStaffId,
  draft,
  setAssignmentSaving,
  setDraft,
  staffList,
  user,
  products,
  addProduct,
  saleMode,
  clearCart,
  loadOrderId,
  searchParams,
  router,
  setNewPosChoiceOpen,
  setCustomerOpen,
  showNewPosChoice,
  canOpenBooking,
  bookingMode,
  charging,
  cart,
  hasUnsavedChanges,
  setConfirmAction,
  cartRef,
  setCart,
}) {
  /*
   * Assignment can be chosen before the first save (it rides along with the
   * create payload) or changed on an existing live record. Settled records
   * are read-only for the same reason the API refuses the write.
   */
  const handleAssignStaff = useCallback(
    async (value) => {
      if (!canAssignStaff || assignmentSaving || assignmentLocked) return;
      const latest = draftRef.current;
      if (
        latest &&
        !canEditRecord(latest) &&
        !(isCompletedDraft && completedEditUnlocked)
      )
        return;

      const nextStaffId = value === "__unassigned" ? "" : value;
      const previousStaffId = assignedStaffId;

      /*
       * Handing the bill to someone else must not move the services already on
       * it: lines with no tag of their own stay with the staff member who had
       * the bill. (The owner is not on the roster and has no commission, so
       * lines are left to follow whoever the bill goes to.)
       */
      if (
        previousStaffId &&
        previousStaffId !== nextStaffId &&
        staffList.some((member) => member.id === previousStaffId)
      ) {
        const lines = cartRef?.current || cart || [];

        if (lines.some((line) => !line.staffId && !line._resource)) {
          const frozen = lines.map((line) =>
            line.staffId || line._resource ? line : { ...line, staffId: previousStaffId },
          );

          if (cartRef) cartRef.current = frozen;
          setCart?.(frozen);
        }
      }

      setAssignedStaffId(nextStaffId);

      if (!draft?.id) return;

      setAssignmentSaving(true);

      try {
        const result = await updateOrder(draft.id, {
          assignedStaffId: nextStaffId || null,
        });
        const order = result.order || result;

        setDraft(order);
        setAssignedStaffId(order.assignedStaffId || "");
        toast.success("Staff assignment updated");
      } catch (error) {
        setAssignedStaffId(previousStaffId);
        toast.error(error.message);
      } finally {
        setAssignmentSaving(false);
      }
    },
    [
      canAssignStaff,
      assignmentSaving,
      assignmentLocked,
      assignedStaffId,
      draft?.id,
    ],
  );

  const staffNameById = (staffId) => {
    if (!staffId) return null;

    const member = staffList.find((candidate) => candidate.id === staffId);

    if (member) return member.name;

    /*
     * The owner is a legitimate default assignee but is not part of the
     * staff roster the endpoint returns. Keep the label instead of showing
     * "Unassigned" over a record that holds an assignee.
     */
    if (user?.id === staffId) return user?.name || "Owner";

    return null;
  };

  const assignedStaffName = staffNameById(assignedStaffId);

  const scanBarcode = useCallback(
    (code) => {
      const product = findProductByCode(products, code);

      if (!product) {
        toast.error("No product matches that code");
        return;
      }

      addProduct(product);
      toast.success(`${product.name} added`);
    },
    [products, addProduct],
  );

  const performNewOrder = useCallback(
    (nextMode = saleMode) => {
      clearCart(nextMode);

      /*
       * While the URL still carries ?orderId=, a reload would resurrect the
       * opened order into what the user just cleared. Drop the param so the
       * register behaves like a genuinely new ticket.
       */
      if (loadOrderId) {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("orderId");

        const query = params.toString();

        router.replace(
          query ? `/business/orders?${query}` : "/business/orders",
          {
            scroll: false,
          },
        );
      }
    },
    [clearCart, loadOrderId, router, saleMode, searchParams],
  );

  const startNewPos = useCallback(
    (nextMode) => {
      setNewPosChoiceOpen(false);
      performNewOrder(nextMode);
      setCustomerOpen(true);
    },
    [performNewOrder],
  );

  const beginNewPos = useCallback(() => {
    if (showNewPosChoice) {
      setNewPosChoiceOpen(true);
      return;
    }

    startNewPos(canOpenBooking ? bookingMode : saleMode);
  }, [bookingMode, canOpenBooking, saleMode, showNewPosChoice, startNewPos]);

  const handleNewOrder = useCallback(() => {
    if (charging) return;

    /* A completed, locked bill has nothing left to lose: starting a new one never needs the warning. */
    const settledAndLocked = isCompletedDraft && !completedEditUnlocked;

    if (hasUnsavedChanges && !settledAndLocked) {
      setConfirmAction({
        title: "Leave without saving?",
        description:
          "Any items or order details not already saved will be lost.",
        confirmLabel: "Leave without saving",
        onConfirm: () => {
          setConfirmAction(null);
          beginNewPos();
        },
      });

      return;
    }

    beginNewPos();
  }, [beginNewPos, charging, hasUnsavedChanges, isCompletedDraft, completedEditUnlocked]);

  /*
   * Arriving via the header's "New POS" link: wait for bootstrap so the
   * tenant's POS capabilities and bookings entitlement are known before
   * choosing the initial dialog.
   * Removing the query prevents a refresh from reopening either dialog.
   */
  const freshEntry = searchParams.get("newOrder") === "1";

  const freshEntryHandled = useRef(false);

  return {
    handleAssignStaff,
    performNewOrder,
    assignedStaffName,
    scanBarcode,
    startNewPos,
    beginNewPos,
    handleNewOrder,
    freshEntry,
    freshEntryHandled,
  };
}

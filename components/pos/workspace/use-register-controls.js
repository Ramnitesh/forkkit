"use client";

import { useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { safeInvoiceReturnTo } from "@/lib/orders/invoice-share";
import { printPaymentSlip } from "@/lib/pos/print";

/* Clearing, leaving, the payment slip and keyboard shortcuts. */
export function useRegisterControls({
  freshEntry,
  freshEntryHandled,
  loadOrderId,
  loading,
  beginNewPos,
  startNewPos,
  bookingMode,
  resources,
  addResource,
  searchParams,
  router,
  charging,
  cart,
  hasUnsavedChanges,
  clearCart,
  setConfirmAction,
  readOnlyOrderView,
  visibleHeldOrders,
  fullscreen,
  handleNewOrder,
  setHeldOpen,
  setStatusOpen,
  setStatusNote,
  draftRef,
  setPendingStatus,
  statusDirty,
  statusNoteDirty,
  success,
  printing,
  setPrinting,
  tenant,
  setPrinterReady,
  setDraft,
  setSuccess,
  setLastPaidBill,
  setBarcodeOpen,
  handleKot,
  handlePrintBill,
  handleHold,
  handleCharge,
}) {
  useEffect(() => {
    if (!freshEntry) {
      freshEntryHandled.current = false;
      return;
    }

    if (freshEntryHandled.current || loadOrderId || loading) return;
    freshEntryHandled.current = true;

    /*
     * Arriving from a resource's + button: open a booking register with that
     * resource already on the bill instead of asking which kind of POS.
     */
    const resourceId = searchParams.get("resourceId");
    const resource = resourceId
      ? (resources || []).find((item) => item.id === resourceId)
      : null;

    if (resource) {
      startNewPos(bookingMode);
      addResource(resource);
    } else {
      beginNewPos();
    }

    const params = new URLSearchParams(searchParams.toString());
    params.delete("newOrder");
    params.delete("resourceId");

    const query = params.toString();

    router.replace(query ? `/business/orders?${query}` : "/business/orders", {
      scroll: false,
    });
  }, [
    addResource,
    beginNewPos,
    bookingMode,
    freshEntry,
    loadOrderId,
    loading,
    resources,
    router,
    searchParams,
    startNewPos,
  ]);

  const handleClearCart = useCallback(() => {
    if (charging) return;

    if (!cart.length && !hasUnsavedChanges) {
      clearCart();
      return;
    }

    setConfirmAction({
      title: "Clear this bill?",
      description: cart.length
        ? "Every item on this bill will be removed. This cannot be undone."
        : "Your unsaved changes to this order will be lost.",
      confirmLabel: "Clear bill",
      onConfirm: () => {
        setConfirmAction(null);
        clearCart();
      },
    });
  }, [cart.length, charging, clearCart, hasUnsavedChanges]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      toast.error("Fullscreen is not available");
    }
  }, []);

  /*
   * The shared business header carries Held / fullscreen for the register.
   * Publish the live callbacks while this workspace is mounted and clear them
   * on the way out, so the controls never linger on unrelated pages.
   */
  useEffect(() => {
    if (readOnlyOrderView) {
      window.__forkkitPosActions = null;
      window.dispatchEvent(
        new CustomEvent("forkkit:pos-actions", { detail: null }),
      );
      return;
    }

    const actions = {
      heldCount: visibleHeldOrders.length,
      fullscreen,
      onNewOrder: handleNewOrder,
      onHeldOrders: () => setHeldOpen(true),
      onToggleFullscreen: toggleFullscreen,
    };

    window.__forkkitPosActions = actions;
    window.dispatchEvent(
      new CustomEvent("forkkit:pos-actions", { detail: actions }),
    );

    return () => {
      if (window.__forkkitPosActions === actions) {
        window.__forkkitPosActions = null;
      }

      window.dispatchEvent(
        new CustomEvent("forkkit:pos-actions", { detail: null }),
      );
    };
  }, [
    fullscreen,
    visibleHeldOrders.length,
    handleNewOrder,
    toggleFullscreen,
    readOnlyOrderView,
  ]);

  const exitNow = useCallback(() => {
    const returnResourceId = searchParams.get("resource");
    const explicitReturnTo = safeInvoiceReturnTo(searchParams.get("returnTo"));

    if (explicitReturnTo) {
      if (window.history.length > 1) router.back();
      else router.push(explicitReturnTo);
      return;
    }

    if (returnResourceId) {
      const params = new URLSearchParams(searchParams.toString());

      params.delete("view");
      params.delete("orderId");
      params.delete("newOrder");
      params.set("type", "resource");
      params.set("resource", returnResourceId);

      router.push(`/business/orders?${params.toString()}`, { scroll: false });
      return;
    }

    if (window.history.length > 1) router.back();
    else router.push("/business/orders");
  }, [router, searchParams]);

  const exit = useCallback(() => {
    if (!hasUnsavedChanges) {
      exitNow();
      return;
    }

    setConfirmAction({
      title: "Leave without saving?",
      description:
        "Your customer, address, schedule, order notes or status note changes have not been saved yet.",
      confirmLabel: "Leave without saving",
      onConfirm: () => {
        setConfirmAction(null);
        exitNow();
      },
    });
  }, [exitNow, hasUnsavedChanges]);

  /*
   * Closing the status dialog without using its Save button must not silently
   * throw away an edited status or note. The button commits both directly;
   * this path is the explicit discard.
   */
  const requestStatusClose = useCallback(() => {
    const discard = () => {
      setStatusOpen(false);
      setStatusNote(String(draftRef.current?.trackingNote || ""));
      setPendingStatus(String(draftRef.current?.status || ""));
      setConfirmAction(null);
    };

    if (statusDirty || statusNoteDirty) {
      setConfirmAction({
        title: "Discard these changes?",
        description:
          "The status or note you entered has not been saved to this order.",
        confirmLabel: "Discard changes",
        onConfirm: discard,
      });
      return;
    }

    discard();
  }, [statusDirty, statusNoteDirty]);

  const handlePrintPaymentSlip = useCallback(async () => {
    if (!success || printing) return;
    setPrinting(true);

    try {
      const result = await printPaymentSlip(success, tenant);

      if (result.direct) setPrinterReady(true);

      toast.success(
        result.direct
          ? `Payment slip printed on ${result.name}`
          : "Payment slip sent to the print dialog",
      );
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPrinting(false);
    }
  }, [success, printing, tenant]);

  const successHasUpi = useMemo(() => {
    const type = String(success?.paymentType || "").toLowerCase();

    if (type.includes("upi")) return true;

    return (success?.payments || []).some((payment) =>
      String(payment?.method || "")
        .toLowerCase()
        .includes("upi"),
    );
  }, [success]);

  const handleProofUploaded = useCallback((url, settled = {}) => {
    const patch = { paymentScreenshot: url };

    if (settled.paymentType) patch.paymentType = settled.paymentType;

    if (settled.paymentStatus) patch.paymentStatus = settled.paymentStatus;

    if (settled.paymentSource) patch.paymentSource = settled.paymentSource;

    if (typeof settled.paymentAmount === "number") {
      patch.paymentAmount = settled.paymentAmount;
    }

    if (Array.isArray(settled.payments)) patch.payments = settled.payments;

    if (settled.orderStatus) patch.status = settled.orderStatus;

    const apply = (prev) => (prev?.id ? { ...prev, ...patch } : prev);

    setDraft(apply);
    setSuccess(apply);
    setLastPaidBill(apply);
  }, []);

  useEffect(() => {
    const handler = (event) => {
      if (charging || readOnlyOrderView) return;

      if (event.key === "F1") {
        event.preventDefault();
        document.querySelector("input[data-pos-search]")?.focus();
        return;
      }

      if (event.key === "F2") {
        event.preventDefault();
        setBarcodeOpen(true);
        return;
      }

      if (event.key === "F7") {
        event.preventDefault();
        handleKot();
        return;
      }

      if (event.key === "F8") {
        event.preventDefault();
        handlePrintBill();
        return;
      }

      if (event.key === "F9") {
        event.preventDefault();
        handleHold();
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        handleCharge();
      }
    };

    window.addEventListener("keydown", handler);

    return () => window.removeEventListener("keydown", handler);
  }, [
    charging,
    handleKot,
    handlePrintBill,
    handleHold,
    handleCharge,
    readOnlyOrderView,
  ]);

  return {
    handleClearCart,
    exit,
    requestStatusClose,
    handlePrintPaymentSlip,
    successHasUpi,
    handleProofUploaded,
  };
}

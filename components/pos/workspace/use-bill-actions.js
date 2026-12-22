"use client";

import { useCallback } from "react";
import { toast } from "sonner";
import { printKitchenTicket, printOrderBill } from "@/lib/pos/print";
import { absoluteInvoiceUrl, buildInvoiceShareUrl } from "@/lib/orders/invoice-share";
import { canEditRecord } from "@/lib/orders/order-status";
import { orderBalanceDue } from "@/lib/payments/order-payments";
import { formatInvoiceWhatsAppMessage, resolvePaymentSettings } from "@/lib/payments/payment-settings";
import { inr, recordKindLabel } from "@/components/pos/shared/pos-utils";
import { buildWhatsAppUrl, openExternalUrl } from "@/lib/core/phone";

/* Kitchen ticket, bill, invoice and hold. */
export function useBillActions({
  busy,
  charging,
  setBusy,
  ensureDraft,
  tenant,
  setPrinterReady,
  draft,
  success,
  loadOrderId,
  customer,
  pricing,
  mode,
  clearCart,
  reloadHeld,
  stashCurrentCart,
  markHeld,
  router,
  searchParams,
}) {
  const handleKot = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      const order = await ensureDraft({ tokenize: true });
      const result = await printKitchenTicket(order, tenant);

      if (result.direct) setPrinterReady(true);

      toast.success(
        result.direct
          ? `KOT printed on ${result.name}`
          : "KOT sent to the print dialog",
      );
    } catch (error) {
      if (error?.code !== "cancel") toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, tenant]);

  const handlePrintBill = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      const order = await ensureDraft({ tokenize: true });
      const result = await printOrderBill(order, tenant);

      if (result.direct) setPrinterReady(true);

      toast.success(
        result.direct
          ? `Bill printed on ${result.name}`
          : "Bill sent to the print dialog",
      );
    } catch (error) {
      if (error?.code !== "cancel") toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, tenant]);

  const resolveInvoiceSharePath = useCallback(async () => {
    const invoiceUrlForToken = (token) =>
      buildInvoiceShareUrl(tenant?.slug || "", token);

    const authHeaders = () => ({
      Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}`,
    });

    const loadInvoiceToken = async (orderId) => {
      const res = await fetch(
        `/api/business/orders/${encodeURIComponent(orderId)}`,
        { headers: authHeaders() },
      );

      if (!res.ok) throw new Error("Could not load this order");

      const data = await res.json().catch(() => ({}));

      return (
        data.order?.invoiceNumber ||
        data.invoiceNumber ||
        data.invoice?.number ||
        data.order?.invoiceId ||
        data.invoiceId ||
        data.invoice?.id
      );
    };

    /*
     * A settled order can be missing its invoice on older data. This endpoint
     * creates it idempotently without touching the locked order itself.
     */
    const ensureInvoice = async (orderId) => {
      const res = await fetch(
        `/api/business/orders/${encodeURIComponent(orderId)}/invoice`,
        { method: "POST", headers: authHeaders() },
      );

      if (!res.ok) return null;

      const data = await res.json().catch(() => ({}));

      return (
        data.shareUrl ||
        invoiceUrlForToken(data.invoice?.number || data.invoice?.id)
      );
    };

    /*
     * The cart is cleared the moment the charge succeeds, so the paid
     * order lives in `success` by the time the header's invoice button is
     * pressed. Prefer its invoice over creating a brand-new draft.
     */
    const existingInvoiceToken =
      draft?.invoiceNumber ||
      success?.invoiceNumber ||
      draft?.invoiceId ||
      success?.invoiceId;

    if (existingInvoiceToken) {
      const url = invoiceUrlForToken(existingInvoiceToken);
      if (!url)
        throw new Error("Storefront link is unavailable for this business");
      return url;
    }

    /*
     * A completed (or cancelled) record is read-only. `ensureDraft` writes
     * the cart back with PATCH, which the API correctly refuses with
     * "A completed record can't be edited...". Read the saved order instead
     * - and backfill the invoice if an older record never got one.
     */
    const settledRecord =
      (draft && !canEditRecord(draft)) ||
      String(success?.status || "").toLowerCase() === "completed";
    const settledOrderId =
      draft?.id || success?.id || success?.orderId || loadOrderId;

    if (settledRecord && settledOrderId) {
      let invoiceUrl = invoiceUrlForToken(
        await loadInvoiceToken(settledOrderId),
      );

      if (!invoiceUrl) invoiceUrl = await ensureInvoice(settledOrderId);

      if (!invoiceUrl) {
        throw new Error(
          "Invoice could not be created for this completed order.",
        );
      }

      return invoiceUrl;
    }

    /*
     * A paid order can still be pending delivery when the owner keeps payment
     * and fulfilment separate. It has no GST invoice yet, and must not fall
     * through to ensureDraft with the now-empty post-payment cart.
     */
    const paidOrderId = success?.id || draft?.id;
    if (paidOrderId && orderBalanceDue(draft || success) <= 0.01) {
      const invoiceUrl = invoiceUrlForToken(
        await loadInvoiceToken(paidOrderId),
      );

      if (invoiceUrl) return invoiceUrl;

      throw new Error(
        "Invoice will be available when this order is completed.",
      );
    }

    const order = await ensureDraft({ tokenize: true });
    const orderId = order.id || draft?.id;
    if (!orderId) throw new Error("No order to open");

    const invoiceToken =
      (await loadInvoiceToken(orderId)) ||
      order.invoiceNumber ||
      order.invoiceId;

    if (!invoiceToken) {
      throw new Error(
        "Invoice not created yet. Complete payment to generate invoice.",
      );
    }

    const url = invoiceUrlForToken(invoiceToken);
    if (!url)
      throw new Error("Storefront link is unavailable for this business");
    return url;
  }, [ensureDraft, draft, success, loadOrderId, tenant]);

  const handleOpenInvoice = useCallback(async () => {
    try {
      const invoiceUrl = await resolveInvoiceSharePath();
      const absolute = absoluteInvoiceUrl(invoiceUrl, tenant?.slug);
      const href = `${absolute}${absolute.includes("?") ? "&" : "?"}print=1`;
      window.open(href, "_blank", "noopener");
    } catch (error) {
      toast.error(error.message || "Could not open invoice");
    }
  }, [resolveInvoiceSharePath]);

  const handleSendInvoice = useCallback(async () => {
    try {
      const invoicePath = await resolveInvoiceSharePath();
      const invoiceHref = absoluteInvoiceUrl(invoicePath, tenant?.slug);
      const order = draft || success || {};
      const name = order.customer?.name || customer?.name || "Customer";
      const invoiceLabel =
        order.invoiceNumber ||
        order.invoiceId ||
        draft?.invoiceNumber ||
        success?.invoiceNumber ||
        "Invoice";
      const total =
        order.total ?? success?.total ?? draft?.total ?? pricing.total ?? 0;
      const message = formatInvoiceWhatsAppMessage(
        resolvePaymentSettings(tenant).invoiceMessage,
        {
          customerName: name,
          invoiceNumber: invoiceLabel,
          total: inr(total),
          invoiceLink: invoiceHref,
        },
      );
      const url = buildWhatsAppUrl(
        order.customer?.phone || customer?.phone,
        message,
      );

      if (!openExternalUrl(url)) window.location.assign(url);
    } catch (error) {
      toast.error(error.message || "Could not send invoice");
    }
  }, [
    resolveInvoiceSharePath,
    draft,
    success,
    customer,
    pricing.total,
    tenant,
  ]);

  const handleHold = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      /*
       * A bill that was never saved is held on this device only - no record is created until it is
       * recalled and saved or charged. A bill that is already a saved record is updated and marked held.
       */
      if (!draft?.id) {
        if (!stashCurrentCart?.()) throw new Error("Add at least one item");
        toast.success(`${recordKindLabel(mode)} held on this device`);
        clearCart();
        return;
      }

      const order = await ensureDraft({ tokenize: true });
      markHeld?.(order.id);

      toast.success(`${recordKindLabel(mode)} ${order.token || ""} held`);
      clearCart();
      reloadHeld();

      /*
       * A record opened with ?orderId= counts as "open in the register" and is hidden from Held items,
       * so leave that address once it has been put on hold.
       */
      if (searchParams?.get("orderId")) {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("orderId");
        params.delete("id");
        router.replace(`/business/orders?${params.toString()}`, { scroll: false });
      }
    } catch (error) {
      /* Could not save it online: keep the bill on this device so it is not lost. */
      if (stashCurrentCart?.({ force: true })) {
        toast.warning("Could not save online - kept on this device in Held items");
        clearCart();
      } else {
        toast.error(error.message);
      }
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, clearCart, reloadHeld, mode, stashCurrentCart, markHeld, draft?.id, router, searchParams]);

  return {
    handleKot,
    handlePrintBill,
    handleOpenInvoice,
    handleSendInvoice,
    handleHold,
  };
}

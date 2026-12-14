"use client";

import { Check, MessageCircle, Printer, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inr } from "@/components/pos/shared/pos-utils";
import { buildInvoiceShareUrl, withInvoiceReturnTo } from "@/lib/orders/invoice-share";
import { buildWhatsAppUrl, openExternalUrl, whatsappNumber } from "@/lib/core/phone";
import {
  DEFAULT_INVOICE_WHATSAPP_MESSAGE,
  formatInvoiceWhatsAppMessage,
} from "@/lib/payments/payment-settings";
import { getOrderStatusLabel } from "@/lib/orders/order-status";
import { getStatusLabel, kindForMode } from "@/lib/orders/order-status-config";

export function PaymentSuccessDialog({
  open,
  onOpenChange,
  order,
  onPrintSlip,
  printing,
  tenantSlug,
  invoiceMessage,
  showUpiProof = false,
  onProofUploaded,
  statusConfig,
  statusMode,
}) {
  const invoiceToken = order?.invoiceNumber || order?.invoiceId;
  const resolvedTenantSlug = tenantSlug || order?.tenantSlug || "";

  const invoiceUrl =
    resolvedTenantSlug && invoiceToken
      ? `/t/${resolvedTenantSlug}/invoice/${encodeURIComponent(invoiceToken)}`
      : invoiceToken
        ? `/api/tenant/invoice/${encodeURIComponent(invoiceToken)}`
        : null;

  const sharePath = buildInvoiceShareUrl(
    resolvedTenantSlug,
    order?.invoiceId,
    order?.invoiceNumber || order?.invoiceId,
  );
  const invoiceHref =
    sharePath && typeof window !== "undefined"
      ? `${window.location.origin}${sharePath}`
      : sharePath;
  const customerPhone = whatsappNumber(order?.customer?.phone);

  const openInvoice = () => {
    if (!invoiceToken) return;
    const href =
      invoiceUrl && resolvedTenantSlug
        ? `${new URL(invoiceUrl, window.location.origin).href}?print=1`
        : `${window.location.origin}/t/invoice/${encodeURIComponent(invoiceToken)}?print=1`;
    window.location.assign(withInvoiceReturnTo(href));
  };

  const sendWhatsAppInvoice = () => {
    if (!invoiceHref) return;

    const name = order?.customer?.name || "Customer";
    const invoiceLabel = order?.invoiceNumber || order?.invoiceId || "Invoice";
    const message = formatInvoiceWhatsAppMessage(
      invoiceMessage || DEFAULT_INVOICE_WHATSAPP_MESSAGE,
      {
        customerName: name,
        invoiceNumber: invoiceLabel,
        total: inr(order?.total),
        invoiceLink: new URL(invoiceHref, window.location.origin).href,
      },
    );
    const url = buildWhatsAppUrl(order?.customer?.phone, message);
    if (!openExternalUrl(url)) window.location.assign(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <DialogHeader>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-surface text-success">
            <Check className="h-6 w-6" />
          </div>
          <DialogTitle className="mt-2 text-center">
            Payment received
          </DialogTitle>
          <DialogDescription className="text-center">
            Token {order?.token || "—"} • {inr(order?.total)}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl bg-muted px-3 py-2 text-left text-[11px] text-muted-foreground">
          <div className="flex justify-between">
            <span>Order</span>
            <span className="font-semibold text-foreground">
              {String(order?.id || "").slice(0, 8)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Customer</span>
            <span className="font-semibold text-foreground">
              {order?.customer?.name || "Walk-in"}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Order status</span>
            <span className="font-semibold text-foreground">
              {getStatusLabel(
                statusConfig,
                kindForMode(statusMode || order?.mode),
                order?.status,
              ) ||
                getOrderStatusLabel(order?.status) ||
                "Pending"}
            </span>
          </div>
          {order?.invoiceNumber && (
            <div className="flex justify-between">
              <span>Invoice</span>
              <span className="font-semibold text-foreground">
                {order.invoiceNumber}
              </span>
            </div>
          )}
        </div>

        {showUpiProof && order?.id ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-left">
            <p className="mb-1.5 text-[11px] font-semibold text-emerald-800">
              UPI payment screenshot
            </p>

            <PaymentProofUpload
              mode="business"
              orderId={order.id}
              value={order.paymentScreenshot || ""}
              onChange={onProofUploaded}
              compact
            />
          </div>
        ) : null}

        <DialogFooter className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 px-2 text-[11px]"
            onClick={onPrintSlip}
            disabled={printing}
          >
            <Printer className="mr-1 h-3.5 w-3.5 shrink-0" />
            Payment slip
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-9 px-2 text-[11px]"
            onClick={openInvoice}
            disabled={!order?.invoiceId}
          >
            <ReceiptText className="mr-1 h-3.5 w-3.5 shrink-0" />
            View invoice
          </Button>
        </DialogFooter>
        <Button
          type="button"
          className="mt-2 h-9 w-full bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 disabled:opacity-50"
          onClick={sendWhatsAppInvoice}
          disabled={!invoiceHref}
        >
          <MessageCircle className="mr-1.5 h-4 w-4" />
          {customerPhone
            ? "Send invoice on WhatsApp"
            : "Share invoice on WhatsApp"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="mt-1 h-8 w-full"
          onClick={() => onOpenChange(false)}
        >
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

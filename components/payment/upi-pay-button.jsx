"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, Loader2, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * Pay Now button for one unpaid order.
 *
 * `payment` is the object returned by getUpiPaymentForOrder(tenant, order).
 * The component renders nothing when UPI is not configured or nothing is
 * due, so callers can place it on every row without their own guard.
 *
 * No gateway is involved: we build the standard UPI deep link and show its QR
 * so a desktop user can scan it with a phone. The business still marks the
 * order paid after confirming the money arrived.
 */
export default function UpiPayButton({
  payment,
  label = "Pay Now",
  size = "sm",
  variant = "default",
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !payment?.link) return undefined;

    let active = true;
    setQr("");

    QRCode.toDataURL(payment.link, {
      width: 240,
      margin: 1,
      color: { dark: "#111827ff", light: "#ffffffff" },
    })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQr("");
      });

    return () => {
      active = false;
    };
  }, [open, payment?.link]);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  if (!payment?.link) return null;

  const copy = async (value, message) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(message);
    } catch {
      toast.error("Could not copy automatically. Please select and copy it.");
    }
  };

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        className={className}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Smartphone />
        {label}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Pay with UPI</DialogTitle>
            <DialogDescription>
              Pay {inr(payment.amount)} to {payment.name || payment.id} using any
              UPI app.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-3">
            <div className="flex h-[240px] w-[240px] items-center justify-center rounded-xl border bg-white p-2">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="UPI payment QR code" className="h-full w-full" />
              ) : (
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              )}
            </div>

            <p className="text-center text-xs text-muted-foreground">
              Scan this code with your UPI app, or open the payment link on a
              phone that has one installed. After paying, share the UTR with the
              store so they can confirm your order.
            </p>
          </div>

          <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">UPI ID</span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="break-all">{payment.id}</span>
                <button
                  type="button"
                  aria-label="Copy UPI ID"
                  title="Copy UPI ID"
                  onClick={() => copy(payment.id, "UPI ID copied")}
                  className="rounded p-1 text-muted-foreground transition hover:bg-background hover:text-foreground"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Amount</span>
              <span className="font-semibold">{inr(payment.amount)}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Reference</span>
              <span className="text-right text-xs font-medium">{payment.note}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="flex-1">
              <a href={payment.link}>
                <ExternalLink />
                Open UPI app
              </a>
            </Button>

            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() =>
                copy(payment.link, "UPI payment link copied — share it with the customer")
              }
            >
              <Copy />
              Copy link
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

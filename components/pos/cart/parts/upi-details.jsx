"use client";

import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { inr } from "@/components/pos/shared/pos-utils";
import { buildUpiPaymentLink } from "@/lib/payments/payment-settings";

/*
 * The business's own UPI details, for the customer to pay at the counter. Shows
 * the uploaded QR; without one, a QR for this exact amount is generated.
 */
export default function UpiDetails({ upi, amount }) {
  const [generated, setGenerated] = useState("");
  const link = upi?.qr ? null : buildUpiPaymentLink(upi, amount);

  useEffect(() => {
    let active = true;
    setGenerated("");

    if (link) {
      import("qrcode")
        .then(({ default: QRCode }) => QRCode.toDataURL(link, { width: 240, margin: 1 }))
        .then((url) => active && setGenerated(url))
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [link]);

  if (!upi?.enabled || (!upi.id && !upi.qr)) return null;

  const image = upi.qr || generated;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upi.id);
      toast.success("UPI ID copied");
    } catch {
      toast.error("Could not copy. Select the UPI ID instead.");
    }
  };

  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-muted/60 p-3 text-center">
      <p className="text-xs font-semibold text-foreground">Pay {inr(amount)} by UPI</p>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="UPI QR code" className="h-44 w-44 rounded-lg border bg-white object-contain p-1" />
      ) : null}
      {upi.name ? <p className="break-all text-sm font-semibold text-foreground">{upi.name}</p> : null}
      {upi.id ? (
        <button
          type="button"
          onClick={copy}
          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 py-1.5 text-xs font-medium text-foreground"
          aria-label="Copy UPI ID"
        >
          <span className="break-all">{upi.id}</span>
          <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </button>
      ) : null}
    </div>
  );
}

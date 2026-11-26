"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import { getTenantUrl } from "@/lib/navigation";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * The UPI collection UI, without the dialog wrapper.
 *
 * The cart used to open this as a popup and the account order page opens the
 * same content as a Pay Now dialog. After checkout the cart now sends the
 * shopper here instead, so the payment step has a shareable URL and can offer
 * links on to the order or the full order list.
 */
export default function UpiPaymentPanel({
  payment,
  orderId,
  slug,
  phone,
  proofValue,
  onProofChange,
  onProofUploaded,
  showOrderLinks = false,
}) {
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!payment?.link) return undefined;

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
  }, [payment?.link]);

  useEffect(() => {
    setCopied(false);
  }, [payment?.link]);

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
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Pay {inr(payment.amount)} to {payment.name || payment.id} using any UPI
        app.
      </p>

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
          Scan this code with your UPI app, or open the payment link on a phone
          that has one installed. After paying, share the UTR with the store so
          they can confirm your order.
        </p>
      </div>

      {orderId ? (
        <div className="rounded-lg border bg-muted/20 p-3">
          <p className="mb-2 text-xs font-semibold">Payment screenshot</p>

          <PaymentProofUpload
            orderId={orderId}
            slug={slug}
            phone={phone}
            mode="customer"
            value={proofValue}
            onChange={(url, data) => {
              onProofChange?.(url, data);
              onProofUploaded?.(data);
            }}
            compact
          />
        </div>
      ) : null}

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
          onClick={() => copy(payment.link, "UPI payment link copied")}
        >
          <Copy />
          Copy link
        </Button>
      </div>

      {showOrderLinks && orderId && slug ? (
        <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row">
          <Button asChild variant="outline" className="flex-1">
            <Link href={getTenantUrl(slug, `/account/order/${orderId}`)}>
              Go to order
            </Link>
          </Button>
          <Button asChild variant="ghost" className="flex-1">
            <Link href={getTenantUrl(slug, "/account?tab=orders")}>
              Order list
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

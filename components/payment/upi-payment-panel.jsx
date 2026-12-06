"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowRight, Check, Copy, ExternalLink, Loader2 } from "lucide-react";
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
  themeColor = "",
}) {
  const [qr, setQr] = useState("");
  const [copiedField, setCopiedField] = useState("");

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
    setCopiedField("");
  }, [payment?.link]);

  if (!payment?.link) return null;

  const copy = async (value, message, field = "") => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const el = document.createElement("textarea");
        el.value = value;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.focus();
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopiedField(field || message);
      toast.success(message);
    } catch {
      toast.error("Could not copy automatically. Please select and copy it.");
    }
  };

  const sharePayment = async () => {
    // Share/copy only the UPI payment link (no extra name/order text).
    const text = payment.link;

    // Copy first so the link is available even if share is unavailable.
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payment.link);
      } else {
        const el = document.createElement("textarea");
        el.value = payment.link;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.focus();
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopiedField("link");
    } catch {
      // Ignore copy failure here; share may still work.
    }

    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ text });
        return;
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
    }

    // Fallback when Web Share is unavailable: open UPI link (OS app chooser on mobile).
    window.location.href = payment.link;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={sharePayment}
          className="flex h-[240px] w-[240px] items-center justify-center rounded-xl border bg-white p-2"
          aria-label="Share UPI payment"
          title="Share UPI payment"
        >
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="UPI payment QR code" className="h-full w-full" />
          ) : (
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          )}
        </button>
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
              onClick={() => copy(payment.id, "UPI ID copied", "upi")}
              className="rounded p-1 text-muted-foreground transition hover:bg-background hover:text-foreground"
            >
              {copiedField === "upi" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Amount</span>
          <span className="flex items-center gap-1.5 font-semibold">
            <span>{inr(payment.amount)}</span>
            <button
              type="button"
              aria-label="Copy amount"
              title="Copy amount"
              onClick={() =>
                copy(String(Number(payment.amount || 0).toFixed(2)), "Amount copied", "amount")
              }
              className="rounded p-1 text-muted-foreground transition hover:bg-background hover:text-foreground"
            >
              {copiedField === "amount" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </span>
        </div>

        {payment.note ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Reference</span>
            <span className="text-right text-xs font-medium">{payment.note}</span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => copy(payment.link, "UPI payment link copied", "link")}
        >
          <Copy />
          Copy link
        </Button>

        <Button
          type="button"
          className="flex-1 bg-green-600 text-white hover:bg-green-700"
          onClick={sharePayment}
        >
          <ExternalLink />
          Open UPI App
        </Button>
      </div>

      {orderId ? (
        <div className="rounded-lg border bg-muted/20 p-3">
          <p className="mb-2 text-xs font-semibold">Add screenshot</p>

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
            themeColor={themeColor}
          />
        </div>
      ) : null}

      {showOrderLinks && orderId && slug ? (
        <div className="border-t pt-4">
          <Button asChild variant="outline" className="w-full">
            <Link href={getTenantUrl(slug, `/account/order/${orderId}`)}>
              Go to order
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

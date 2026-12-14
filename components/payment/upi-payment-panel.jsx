"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getTenantUrl } from "@/lib/business/navigation";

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
  /*
   * The account order checkout keeps ONLY the QR images in a swipeable strip
   * (generated next to the business's own upload) and leaves everything else
   * static, so it can ask this panel to:
   *
   *   - showQr={false}      skip the QR + caption block (the page draws it),
   *   - onQrGenerated       receive the generated image data URL to draw,
   *   - panelRef            call openChooser() when that image is tapped.
   *
   * All three default to today's behaviour, so other callers are untouched.
   */
  showQr = true,
  onQrGenerated,
  panelRef = null,
}) {
  const [qr, setQr] = useState("");
  const [copiedField, setCopiedField] = useState("");
  const [chooserOpen, setChooserOpen] = useState(false);

  /*
   * Held in a ref so the caller may pass an inline function: including it in
   * the generation effect's deps would re-run the effect (and re-render the
   * parent) on every render.
   */
  const onQrGeneratedRef = useRef(onQrGenerated);

  useEffect(() => {
    onQrGeneratedRef.current = onQrGenerated;
  });

  /* Lets the page's copy of the QR image open the app picker on tap. */
  useImperativeHandle(
    panelRef,
    () => ({
      openChooser: () => setChooserOpen(true),
    }),
    [],
  );

  useEffect(() => {
    if (!payment?.link) {
      onQrGeneratedRef.current?.("");
      return undefined;
    }

    let active = true;
    setQr("");

    import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(payment.link, {
          width: 240,
          margin: 1,
          color: { dark: "#111827ff", light: "#ffffffff" },
        }),
      )
      .then((url) => {
        if (active) {
          setQr(url);
          onQrGeneratedRef.current?.(url);
        }
      })
      .catch(() => {
        if (active) {
          setQr("");
          onQrGeneratedRef.current?.("");
        }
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

  const upiQuery = payment.link.includes("?") ? payment.link.split("?")[1] : "";
  const upiApps = [
    {
      name: "Google Pay",
      short: "GPay",
      color: "#4285F4",
      logo: "https://upload.wikimedia.org/wikipedia/commons/f/f2/Google_Pay_Logo.svg",
      href: upiQuery ? `tez://upi/pay?${upiQuery}` : payment.link,
    },
    {
      name: "PhonePe",
      short: "PhonePe",
      color: "#5F259F",
      logo: "https://upload.wikimedia.org/wikipedia/commons/7/71/PhonePe_Logo.svg",
      href: upiQuery ? `phonepe://pay?${upiQuery}` : payment.link,
    },
    {
      name: "Paytm",
      short: "Paytm",
      color: "#00BAF2",
      logo: "https://upload.wikimedia.org/wikipedia/commons/2/24/Paytm_Logo_%28standalone%29.svg",
      href: upiQuery ? `paytmmp://pay?${upiQuery}` : payment.link,
    },
    {
      name: "BHIM",
      short: "BHIM",
      color: "#0E7A3F",
      logo: "https://upload.wikimedia.org/wikipedia/commons/e/e1/BHIM_UPI_Logo.svg",
      href: upiQuery ? `bhim://pay?${upiQuery}` : payment.link,
    },
    {
      name: "Amazon Pay",
      short: "Amazon",
      color: "#FF9900",
      logo: "https://upload.wikimedia.org/wikipedia/commons/2/29/Amazon_Pay_logo.svg",
      href: upiQuery ? `amazonpay://pay?${upiQuery}` : payment.link,
    },
    {
      name: "Other app",
      short: "Share",
      color: "#16A34A",
      href: payment.link,
      generic: true,
    },
  ];

  const openUpiApp = async (app) => {
    if (app.generic) {
      // Share the UPI link so the device shows available apps for the user to choose.
      try {
        if (
          typeof navigator !== "undefined" &&
          typeof navigator.share === "function"
        ) {
          const payload = { title: "UPI Payment", text: payment.link };
          if (!navigator.canShare || navigator.canShare(payload)) {
            await navigator.share(payload);
            return;
          }
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        // Fall through to copy fallback.
      }

      await copy(
        payment.link,
        "UPI link copied. Open your UPI app and paste it to pay.",
        "link",
      );
      return;
    }

    window.location.href = app.href;
  };

  return (
    <div className="space-y-4">
      {showQr ? (
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setChooserOpen(true)}
            className="flex h-[240px] w-[240px] items-center justify-center rounded-xl border bg-white p-2"
            aria-label="Open UPI app options"
            title="Open UPI app options"
          >
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt="UPI payment QR code"
                className="h-full w-full"
              />
            ) : (
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            )}
          </button>
          <p className="text-xs text-muted-foreground">
            Scan QR or tap it to choose a UPI app
          </p>
        </div>
      ) : null}

      <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Payee Name</span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="break-all">{payment.name}</span>
            <button
              type="button"
              aria-label="Copy Payee Name"
              title="Copy Payee Name"
              onClick={() => copy(payment.name, "Payee Name copied", "name")}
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
                copy(
                  String(Number(payment.amount || 0).toFixed(2)),
                  "Amount copied",
                  "amount",
                )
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
            <span className="text-right text-xs font-medium">
              {payment.note}
            </span>
          </div>
        ) : null}
      </div>
      {/*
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
          onClick={() => setChooserOpen(true)}
        >
          <ExternalLink />
          Pay using UPI App
        </Button>
      </div> */}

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
          <Button
            variant="outline"
            className="w-full flex items-center justify-center gap-2"
            onClick={() => {
              const url = getTenantUrl(slug, `/account/order/${orderId}`);
              window.location.href = url;
            }}
          >
            <ArrowRight className="h-4 w-4" />
            Go to order
          </Button>
        </div>
      ) : null}

      <Dialog open={chooserOpen} onOpenChange={setChooserOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Choose UPI App</DialogTitle>
            <DialogDescription>
              Select your preferred UPI app to pay {inr(payment.amount)}.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-3">
            {upiApps.map((app) => (
              <button
                key={app.name}
                type="button"
                onClick={() => openUpiApp(app)}
                className="flex flex-col items-center gap-2 rounded-xl border bg-background p-3 text-center transition hover:bg-muted/50"
              >
                <span
                  className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border bg-white"
                  style={
                    app.generic
                      ? { backgroundColor: "#16A34A", borderColor: "#16A34A" }
                      : undefined
                  }
                  aria-hidden="true"
                >
                  {app.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={app.logo}
                      alt=""
                      className="h-8 w-8 object-contain"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                        const fallback = e.currentTarget.nextElementSibling;
                        if (fallback) fallback.style.display = "flex";
                      }}
                    />
                  ) : null}
                  <span
                    className={
                      app.logo
                        ? "hidden h-full w-full items-center justify-center text-xs font-bold"
                        : "flex h-full w-full items-center justify-center text-xs font-bold"
                    }
                    style={
                      app.generic ? { color: "#fff" } : { color: app.color }
                    }
                  >
                    {app.short}
                  </span>
                </span>
                <span className="text-xs font-medium leading-tight">
                  {app.name}
                </span>
              </button>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            Amount and UPI ID are already filled in. You can also scan the QR
            code from any UPI app.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

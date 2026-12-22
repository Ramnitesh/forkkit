"use client";

import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import QRCode from "qrcode";
import { Crown, Download, Loader2, ScanLine } from "lucide-react";
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { getReadableColor } from "@/lib/utils";
import { toTitleCase } from "@/lib/core/title-case.mjs";
import { buildCustomerQrCode } from "@/lib/pos/customer-qr.mjs";

const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/*
 * The customer's QR profile as a vertical card: the business on top, the
 * customer, their QR, and a membership badge when they hold a plan.
 * The QR carries only a customer reference, never their phone or name.
 */
export function CustomerQrModal({
  open,
  onClose,
  customer,
  business,
  membership,
  code: givenCode = "",
  color,
  textColor,
}) {
  const [image, setImage] = useState("");
  const [layout, setLayout] = useState("horizontal");
  const [saving, setSaving] = useState(false);
  const cardRef = useRef(null);
  const vertical = layout === "vertical";
  const code = givenCode || buildCustomerQrCode(customer?.id);
  /* The hero is always the business's own colour, wherever the card opens. */
  const heroColor = color || business?.primaryColor || "#111827";
  const heroText = color && textColor ? textColor : getReadableColor(heroColor);

  useEffect(() => {
    if (!open || !code) return undefined;

    let cancelled = false;

    QRCode.toDataURL(code, { width: 520, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => !cancelled && setImage(url))
      .catch(() => !cancelled && setImage(""));

    return () => {
      cancelled = true;
    };
  }, [open, code]);

  const fileName = `${(customer?.name || "customer").replace(/\s+/g, "-")}-qr-card.png`;

  /* Saves the whole card (logo, name, membership, QR), not just the QR. */
  async function downloadCard() {
    if (!cardRef.current || saving) return;
    setSaving(true);

    try {
      const node = cardRef.current;
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      /* Fix the size outright: the on-screen card sizes itself by aspect ratio,
         which the capture does not reproduce, and it came out half height. */
      const dataUrl = await toPng(node, {
        pixelRatio: 3,
        cacheBust: true,
        width,
        height,
        style: {
          width: `${width}px`,
          height: `${height}px`,
          maxWidth: "none",
          aspectRatio: "auto",
          margin: "0",
        },
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = fileName;
      link.click();
    } catch {
      toast.error("Could not download the card. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Customer QR"
      description="Scan at the POS to add this customer to a bill."
      maxWidth="max-w-sm"
      /* Opens from the storefront menu drawer (z-[200]); sit above it. */
      layerClass="z-[250]"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={downloadCard} disabled={!image || saving}>
            {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
            Download card
          </Button>
        </>
      }
    >
      <div className="mx-auto mb-3 flex w-fit rounded-lg border border-border p-0.5 text-xs font-medium">
        {[
          ["horizontal", "Horizontal"],
          ["vertical", "Vertical"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={layout === value}
            onClick={() => setLayout(value)}
            className={`rounded-md px-3 py-1 ${layout === value ? "bg-foreground text-background" : "text-muted-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* A standard bank-card shape: 85.6 x 54 mm, landscape or portrait. */}
      <div
        ref={cardRef}
        className={`mx-auto flex w-full flex-col justify-between overflow-hidden rounded-2xl p-4 shadow-lg ${vertical ? "max-w-[14rem]" : "max-w-[22rem]"}`}
        style={{
          aspectRatio: vertical ? "54 / 85.6" : "85.6 / 54",
          backgroundColor: heroColor,
          color: heroText,
        }}
      >
        <div className={`flex items-center gap-2 ${vertical ? "flex-col text-center" : ""}`}>
          {business?.logo ? (
            <img
              src={business.logo}
              alt=""
              className={`shrink-0 rounded-lg bg-white object-cover ${vertical ? "h-10 w-10" : "h-8 w-8"}`}
            />
          ) : null}
          <div className="max-w-full min-w-0 truncate text-sm font-bold tracking-wide">
            {toTitleCase(business?.name) || "Your Business"}
          </div>
        </div>

        <div className={`flex gap-3 ${vertical ? "flex-col items-center text-center" : "items-end justify-between"}`}>
          <div className={`min-w-0 ${vertical ? "w-full" : "flex-1"} order-2 ${vertical ? "" : "order-1"}`}>
            <h3 className="truncate text-base font-bold leading-tight">
              {toTitleCase(customer?.name) || "Unnamed Customer"}
            </h3>

            {membership ? (
              <div className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-2.5 py-0.5 text-[10px] font-bold text-amber-950 shadow-sm">
                <Crown className="h-3 w-3 shrink-0" />
                <span className="truncate">{toTitleCase(membership.planName)} Member</span>
              </div>
            ) : null}

            {membership?.expiresAt ? (
              <p className="mt-1 text-[10px] opacity-80">
                Valid Until {formatDate(membership.expiresAt)}
              </p>
            ) : null}

            <p className={`mt-1.5 flex items-center gap-1 text-[10px] opacity-80 ${vertical ? "justify-center" : ""}`}>
              <ScanLine className="h-3 w-3" /> Scan At The Counter
            </p>
          </div>

          <div
            className={`order-1 flex shrink-0 items-center justify-center rounded-xl bg-white p-1.5 ${vertical ? "h-32 w-32" : "order-2 h-24 w-24"}`}
          >
            {image ? (
              <img src={image} alt={`QR code of ${customer?.name || "customer"}`} className="h-full w-full" />
            ) : (
              <Loader2 className="h-5 w-5 animate-spin text-neutral-500" />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Crown, Download, Loader2, ScanLine } from "lucide-react";
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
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
  const code = givenCode || buildCustomerQrCode(customer?.id);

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

  const initials = (customer?.name || customer?.phone || "?").slice(0, 1).toUpperCase();
  const fileName = `${(customer?.name || "customer").replace(/\s+/g, "-")}-qr.png`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Customer QR"
      description="Scan at the POS to add this customer to a bill."
      maxWidth="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button asChild disabled={!image}>
            <a href={image || undefined} download={fileName}>
              <Download className="mr-1.5 h-4 w-4" /> Download QR
            </a>
          </Button>
        </>
      }
    >
      <div className="mx-auto w-full max-w-64 overflow-hidden rounded-3xl border border-border bg-card shadow-lg">
        <div
          className="flex flex-col items-center gap-2 bg-primary px-5 pb-10 pt-5 text-primary-foreground"
          style={color ? { backgroundColor: color, color: textColor } : undefined}
        >
          {business?.logo ? (
            <img
              src={business.logo}
              alt=""
              className="h-10 w-10 rounded-xl bg-white object-cover"
            />
          ) : null}
          <div className="max-w-full truncate text-sm font-bold tracking-wide">
            {toTitleCase(business?.name) || "Your Business"}
          </div>
        </div>

        <div className="-mt-7 flex flex-col items-center px-5 pb-5">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-card bg-muted text-xl font-bold text-foreground">
            {initials}
          </div>

          <h3 className="mt-2 max-w-full truncate text-base font-bold text-foreground">
            {toTitleCase(customer?.name) || "Unnamed Customer"}
          </h3>

          {membership ? (
            <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-3 py-1 text-[11px] font-bold text-amber-950 shadow-sm">
              <Crown className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{toTitleCase(membership.planName)} Member</span>
            </div>
          ) : null}

          <div className="mt-4 flex h-44 w-44 items-center justify-center rounded-2xl border border-border bg-white p-2">
            {image ? (
              <img src={image} alt={`QR code of ${customer?.name || "customer"}`} className="h-full w-full" />
            ) : (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            )}
          </div>

          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ScanLine className="h-3.5 w-3.5" /> Scan At The Counter
          </p>

          {membership?.expiresAt ? (
            <p className="mt-1 text-[10px] text-muted-foreground">
              Valid Until {formatDate(membership.expiresAt)}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { customerAuthHeaders, getStoredCustomer } from "@/lib/auth/customer-session";
import { getTenantUrl } from "@/lib/business/navigation";
import { getReadableColor } from "@/lib/utils";

/**
 * Attach a screenshot of the UPI payment confirmation to an order.
 *
 * `customer` is used by the storefront (cart and account order); `business` is
 * used by the POS operator. Both write the same orders.paymentScreenshot URL.
 */
export function PaymentProofUpload({
  orderId,
  slug,
  phone = "",
  mode = "customer",
  value = "",
  onChange,
  readOnly = false,
  compact = false,
  themeColor = "",
}) {
  const inputRef = useRef(null);
  const [url, setUrl] = useState(value);
  const [uploading, setUploading] = useState(false);
  const isCustomer = mode === "customer";

  const upload = async (event) => {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    setUploading(true);

    try {
      const form = new FormData();

      form.append("file", file);

      const endpoint = isCustomer
        ? "/api/order-payment-proof"
        : `/api/business/orders/${encodeURIComponent(orderId)}/payment-proof`;

      const headers = {};

      if (isCustomer && slug) {
        const stored = getStoredCustomer(slug);

        Object.assign(headers, customerAuthHeaders(slug, stored?.token));
      }

      if (isCustomer) {
        form.append("orderId", orderId);

        if (slug) form.append("tenantSlug", slug);

        if (phone) form.append("phone", phone);
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: form,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Could not attach the screenshot");
      }

      setUrl(data.url);
      onChange?.(data.url, data);

      toast.success("UPI payment screenshot attached · order marked paid");

      if (data.statusSkipped === "delivery-only") {
        toast.info(
          "Payment marked paid. The configured status only applies to delivery orders.",
        );
      }
    } catch (error) {
      toast.error(error.message || "Could not attach the screenshot");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={upload}
      />

      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-fit overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50"
          title="View payment screenshot"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="UPI payment screenshot"
            className={compact ? "h-20 w-28 object-cover" : "h-32 w-full max-w-xs object-contain"}
          />
        </a>
      ) : null}

      {!readOnly && (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant={themeColor ? "default" : "outline"}
            size="sm"
            disabled={!orderId || uploading}
            onClick={() => inputRef.current?.click()}
            className="w-full"
            style={
              themeColor
                ? {
                    backgroundColor: themeColor,
                    borderColor: themeColor,
                    color: getReadableColor(themeColor),
                  }
                : undefined
            }
          >
            {uploading ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : url ? (
              <Check className="mr-1.5 h-4 w-4 text-emerald-600" />
            ) : (
              <Upload className="mr-1.5 h-4 w-4" />
            )}
            {uploading
              ? "Uploading…"
              : url
                ? "Replace screenshot"
                : "Add UPI screenshot"}
          </Button>

          {url && isCustomer && slug && orderId ? (
            <Button asChild type="button" variant="outline" size="sm" className="w-full">
              <Link href={getTenantUrl(slug, `/account/order/${orderId}/checkout?repay=1`)}>
                <RotateCcw className="mr-1.5 h-4 w-4" />
                Repay
              </Link>
            </Button>
          ) : null}
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-slate-400">
        {isCustomer
          ? "Screenshot of the UPI confirmation (optional, up to 5 MB)."
          : "Attaching the UPI confirmation marks this order paid (up to 5 MB)."}
      </p>
    </div>
  );
}

export default PaymentProofUpload;

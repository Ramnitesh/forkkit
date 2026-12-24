"use client";

import { useEffect, useState } from "react";

import { loadTaxProfile } from "@/components/business/products/gst-section";
import { isValidGstin, normalizeGstin } from "@/lib/orders/gst/gstin";

const CHOICES = [
  ["", "Auto"],
  ["tax_invoice", "Tax invoice"],
  ["bill_of_supply", "Bill of supply"],
  ["receipt", "Receipt"],
];

/*
 * Which document this bill becomes, and the buyer's GSTIN for a business
 * customer. Only shown to GST-registered businesses; everyone else always
 * issues a receipt. "Auto" follows the Tax settings (and falls back to a bill
 * of supply when nothing on the bill is taxable).
 */
export default function BillAs({ billing, onChange, disabled }) {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let live = true;

    loadTaxProfile().then((payload) => live && setProfile(payload));

    return () => {
      live = false;
    };
  }, []);

  if (!profile?.settings?.gstRegistered || profile.settings.composition || !onChange) return null;

  const docType = billing?.docType || "";
  const gstin = billing?.buyerGstin || "";
  const incomplete = gstin.length > 0 && !isValidGstin(gstin);

  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
      <span className="font-semibold uppercase tracking-wide text-muted-foreground">Bill as</span>

      <div role="radiogroup" aria-label="Bill as" className="inline-flex overflow-hidden rounded-md border border-border">
        {CHOICES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={docType === value}
            disabled={disabled}
            onClick={() => onChange({ ...billing, docType: value })}
            className={`px-1.5 py-0.5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              docType === value
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:bg-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {docType !== "receipt" && (
        <input
          value={gstin}
          disabled={disabled}
          maxLength={15}
          aria-label="Customer GSTIN"
          aria-invalid={incomplete}
          placeholder="Customer GSTIN (optional)"
          onChange={(event) => onChange({ ...billing, buyerGstin: normalizeGstin(event.target.value) })}
          className={`h-5 w-40 rounded border bg-card px-1.5 text-[10px] outline-none disabled:opacity-50 ${
            incomplete ? "border-danger text-danger" : "border-border"
          }`}
        />
      )}

      {incomplete && <span className="text-danger">Enter a valid 15-character GSTIN</span>}
    </div>
  );
}

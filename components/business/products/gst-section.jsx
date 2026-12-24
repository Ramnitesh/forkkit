"use client";

import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import { GST_RATES } from "@/lib/orders/gst/gst-calc";

/* One request per page load: every product form needs the same answer. */
let cached = null;

export function loadTaxProfile() {
  cached ??= fetch("/api/business/tax-settings", {
    headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}` },
  })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);

  return cached;
}

/** Forget the answer, for after the Tax settings have been saved. */
export function resetTaxProfile() {
  cached = null;
}

const INCLUSIVE_OPTIONS = [
  ["", "Use business setting"],
  ["yes", "Price includes GST"],
  ["no", "GST added on top"],
];

/* GST rate, HSN / SAC and whether the price includes GST. Only for GST-registered businesses. */
export function GstSection({ f, setF }) {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    let live = true;

    loadTaxProfile().then((payload) => live && setProfile(payload));

    return () => {
      live = false;
    };
  }, []);

  if (!profile?.settings?.gstRegistered || profile.settings.composition) return null;

  const code = profile.preset?.code || "HSN";
  const fallback = profile.settings.defaultGstRate;

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <div>
        <p className="text-sm font-semibold">GST</p>
        <p className="text-xs text-muted-foreground">
          Leave the rate on the business default unless this item is taxed differently.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="GST rate">
          <SelectField
            form
            ariaLabel="GST rate"
            value={f.gstRate === "" || f.gstRate === null || f.gstRate === undefined ? "" : String(f.gstRate)}
            onChange={(value) => setF({ ...f, gstRate: value })}
            options={[["", `Business default (${fallback}%)`], ...GST_RATES.map((rate) => [String(rate), `${rate}%`])]}
          />
        </FormField>

        <FormField label={`${code} code`} htmlFor="hsn-sac" hint="4 to 8 digits">
          <Input
            id="hsn-sac"
            inputMode="numeric"
            maxLength={8}
            placeholder={code === "SAC" ? "e.g. 996331" : "e.g. 19059090"}
            value={f.hsnSac || ""}
            onChange={(e) => setF({ ...f, hsnSac: e.target.value.replace(/\D/g, "") })}
          />
        </FormField>

        <FormField label="Price" className="sm:col-span-2">
          <SelectField
            form
            ariaLabel="Price includes GST"
            value={f.taxInclusive || ""}
            onChange={(value) => setF({ ...f, taxInclusive: value })}
            options={INCLUSIVE_OPTIONS}
          />
        </FormField>
      </div>
    </div>
  );
}

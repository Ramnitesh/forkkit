"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import { SettingsCard } from "./settings-card";
import { TaxImages } from "./tax-images";
import { TaxDesign } from "./tax-design";
import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import { resetTaxSettingsCache } from "@/lib/pos/seller-tax";
import { resetTaxProfile } from "@/components/business/products/gst-section";
import { STATE_OPTIONS } from "@/lib/orders/gst/state-codes";
import { GST_RATES } from "@/lib/orders/gst/gst-calc";
import { gstinStateCode, isValidGstin, normalizeGstin } from "@/lib/orders/gst/gstin";

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
  "Content-Type": "application/json",
});

const RATE_OPTIONS = GST_RATES.map((rate) => [String(rate), `${rate}%`]);

/* GST registration, registered business details and invoice wording. */
export function TaxSection() {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState("");
  const [preset, setPreset] = useState(null);
  const [gstAvailable, setGstAvailable] = useState(true);
  const [tenantId, setTenantId] = useState("");
  const [upiId, setUpiId] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;

    fetch("/api/business/tax-settings", { headers: authHeaders() })
      .then(async (res) => {
        const payload = await res.json();

        if (!res.ok) throw new Error(payload.error || "Failed to load");
        if (!live) return;

        setForm(payload.settings);
        setSaved(JSON.stringify(payload.settings));
        setPreset(payload.preset);
        setGstAvailable(payload.gstAvailable);
        setTenantId(payload.tenantId || "");
        setUpiId(payload.upiId || "");
      })
      .catch((error) => toast.error(error.message));

    return () => {
      live = false;
    };
  }, []);

  if (!form) {
    return <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-muted-foreground" />;
  }

  const dirty = JSON.stringify(form) !== saved;
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const setGstin = (value) => {
    const gstin = normalizeGstin(value);
    const state = gstinStateCode(gstin);

    set({ gstin, ...(state ? { stateCode: state } : {}) });
  };

  const save = async () => {
    setSaving(true);

    try {
      const res = await fetch("/api/business/tax-settings", {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify(form),
      });
      const payload = await res.json();

      if (!res.ok) {
        setErrors(payload.errors || {});
        throw new Error(payload.error || "Failed to save");
      }

      setErrors({});
      setForm(payload.settings);
      setSaved(JSON.stringify(payload.settings));
      resetTaxProfile();
      resetTaxSettingsCache();
      toast.success("Tax settings saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const gstinInvalid = form.gstin.length === 15 && !isValidGstin(form.gstin);
  const licences = form.licences.length ? form.licences : [{ label: "", number: "" }];

  return (
    <div className="space-y-4">
      <SettingsCard
        title="GST registration"
        description="Registered businesses issue Tax Invoices. Others issue plain receipts, as before."
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium">My business is registered for GST</p>
            {!gstAvailable && (
              <p className="mt-1 text-xs text-muted-foreground">
                GST invoicing is part of the Invoices feature.{" "}
                <Link className="font-medium text-primary underline" href={featureUpgradeHref("invoices")}>
                  Upgrade
                </Link>
              </p>
            )}
          </div>
          <Switch
            checked={form.gstRegistered}
            disabled={!gstAvailable && !form.gstRegistered}
            onCheckedChange={(value) => set({ gstRegistered: value })}
          />
        </div>

        {form.gstRegistered && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField label="GSTIN" htmlFor="gstin" required error={errors.gstin || (gstinInvalid ? "This GSTIN is not valid" : "")}>
              <Input id="gstin" value={form.gstin} maxLength={15} onChange={(e) => setGstin(e.target.value)} placeholder="27AAPFU0939F1ZV" />
            </FormField>

            <FormField label="State of registration" htmlFor="state" required error={errors.stateCode} hint="Decides CGST + SGST or IGST on each sale.">
              <SelectField form ariaLabel="State" value={form.stateCode} onChange={(value) => set({ stateCode: value })} options={[["", "Select state"], ...STATE_OPTIONS]} />
            </FormField>

            <FormField label="Legal / trade name" htmlFor="legalName" required error={errors.legalName}>
              <Input id="legalName" value={form.legalName} onChange={(e) => set({ legalName: e.target.value })} />
            </FormField>

            <FormField label="PAN" htmlFor="pan">
              <Input id="pan" value={form.pan} maxLength={10} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} />
            </FormField>

            <div className="flex items-start justify-between gap-3 sm:col-span-2">
              <div>
                <p className="text-sm font-medium">Composition scheme</p>
                <p className="text-xs text-muted-foreground">Composition dealers cannot charge GST, so bills are issued as Bill of Supply.</p>
              </div>
              <Switch checked={form.composition} onCheckedChange={(value) => set({ composition: value })} />
            </div>
          </div>
        )}
      </SettingsCard>

      {form.gstRegistered && (
        <SettingsCard title="Rates and pricing" description={preset?.hint}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Default GST rate" hint={`Used when a product has no rate of its own (${preset?.code || "HSN"} codes go on each product).`}>
              <SelectField form ariaLabel="Default GST rate" value={String(form.defaultGstRate)} onChange={(value) => set({ defaultGstRate: Number(value) })} options={RATE_OPTIONS} />
            </FormField>

            <FormField label="Bill as" hint="You can still change this on each bill.">
              <SelectField
                form
                ariaLabel="Default document"
                value={form.defaultDocType}
                onChange={(value) => set({ defaultDocType: value })}
                options={[["tax_invoice", "Tax Invoice"], ["bill_of_supply", "Bill of Supply"], ["receipt", "Receipt"]]}
              />
            </FormField>

            <div className="flex items-start justify-between gap-3 sm:col-span-2">
              <div>
                <p className="text-sm font-medium">Prices already include GST</p>
                <p className="text-xs text-muted-foreground">
                  On: the tax is taken out of the price. Off: GST is added on top. This is for bills you enter at the register or in Orders. Your online store always charges the listed price, with GST counted as included.
                </p>
              </div>
              <Switch checked={form.pricesIncludeTax} onCheckedChange={(value) => set({ pricesIncludeTax: value })} />
            </div>
          </div>
        </SettingsCard>
      )}

      <SettingsCard title="Registered business details" description="Printed on invoices and receipts.">
        <div className="space-y-4">
          <FormField label="Registered address" htmlFor="regAddress" hint="Leave empty to use your business address.">
            <Textarea id="regAddress" rows={2} value={form.registeredAddress} onChange={(e) => set({ registeredAddress: e.target.value })} />
          </FormField>

          {licences.map((licence, index) => (
            <div key={index} className="grid gap-3 sm:grid-cols-2">
              <FormField label={index === 0 ? "Licence name" : undefined} hint={index === 0 && preset?.licences?.length ? `For example ${preset.licences.join(", ")}` : undefined}>
                <Input value={licence.label} placeholder="FSSAI" onChange={(e) => set({ licences: licences.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)) })} />
              </FormField>
              <FormField label={index === 0 ? "Number" : undefined}>
                <Input value={licence.number} onChange={(e) => set({ licences: licences.map((l, i) => (i === index ? { ...l, number: e.target.value } : l)) })} />
              </FormField>
            </div>
          ))}

          <Button type="button" variant="outline" size="sm" disabled={licences.length >= 6} onClick={() => set({ licences: [...licences, { label: "", number: "" }] })}>
            Add another
          </Button>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium">Show on storefront</p>
              <p className="text-xs text-muted-foreground">Show the legal name, address, GSTIN and licences in your store's footer.</p>
            </div>
            <Switch checked={form.showOnStorefront} onCheckedChange={(value) => set({ showOnStorefront: value })} aria-label="Show registration details on the storefront" />
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Invoice wording" description="Optional text at the bottom of every invoice.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Number prefix" htmlFor="prefix" hint="Up to 4 letters or digits (invoice numbers are limited to 16 characters). Empty uses INV, BOS and RCP. Tax invoices use it as typed; bills of supply, receipts and credit notes add B, R or C.">
            <Input id="prefix" value={form.invoicePrefix} maxLength={4} onChange={(e) => set({ invoicePrefix: e.target.value })} />
          </FormField>
          <FormField label="Authorised signatory" htmlFor="signatory">
            <Input id="signatory" value={form.signatoryName} onChange={(e) => set({ signatoryName: e.target.value })} />
          </FormField>
          <TaxImages form={form} set={set} tenantId={tenantId} />
          <FormField label="Footer note" htmlFor="footer" className="sm:col-span-2">
            <Input id="footer" value={form.footerNote} onChange={(e) => set({ footerNote: e.target.value })} placeholder="Thank you for your business" />
          </FormField>
          <FormField label="Terms" htmlFor="terms" className="sm:col-span-2">
            <Textarea id="terms" rows={3} value={form.termsNote} onChange={(e) => set({ termsNote: e.target.value })} />
          </FormField>
        </div>
      </SettingsCard>

      <TaxDesign form={form} set={set} tenantId={tenantId} errors={errors} upiId={upiId} />

      {dirty && (
        <div className="sticky bottom-4 flex items-center justify-between gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
          <p role="status" className="text-sm font-medium">You have unsaved tax changes</p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={saving} onClick={() => setForm(JSON.parse(saved))}>Discard</Button>
            <Button type="button" disabled={saving} onClick={save}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import { SettingsCard } from "./settings-card";
import { TaxLogo } from "./tax-images";

const TERMS_OPTIONS = [
  ["", "No due date"],
  ["0", "Due on the day of the bill"],
  ["7", "7 days"],
  ["15", "15 days"],
  ["30", "30 days"],
  ["45", "45 days"],
  ["60", "60 days"],
];

const PRINT_FORMATS = [
  ["auto", "Automatic (thermal printer if connected, else the print page)"],
  ["thermal", "Thermal receipt (80 mm printer)"],
  ["a4", "A4 PDF"],
  ["page", "Invoice page (browser print)"],
];

const ACCENT_PRESETS = ["#1d4ed8", "#0f766e", "#b45309", "#be123c", "#6d28d9", "#111827"];

/* How invoices look and how a customer pays: logo, colour, bank and UPI details, due dates, default print. */
export function TaxDesign({ form, set, tenantId, errors = {}, upiId = "" }) {
  const bank = form.bank || {};
  const setBank = (patch) => set({ bank: { ...bank, ...patch } });

  return (
    <>
      <SettingsCard title="Invoice look" description="Logo and colour on the A4 PDF and the invoice page.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TaxLogo form={form} set={set} tenantId={tenantId} />

          <FormField label="Accent colour" htmlFor="accent" hint="Headings and the total box. Empty keeps black and white.">
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="accent"
                type="color"
                aria-label="Accent colour"
                value={form.accentColor || "#111827"}
                onChange={(event) => set({ accentColor: event.target.value })}
                className="h-9 w-12 cursor-pointer rounded border border-border bg-card p-1"
              />
              {ACCENT_PRESETS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Use ${color}`}
                  onClick={() => set({ accentColor: color })}
                  className="h-6 w-6 rounded-full border border-border"
                  style={{ backgroundColor: color }}
                />
              ))}
              {form.accentColor && (
                <button type="button" className="text-xs text-muted-foreground underline" onClick={() => set({ accentColor: "" })}>
                  Clear
                </button>
              )}
            </div>
          </FormField>

          <FormField label="Default print" htmlFor="print-format" hint="What the Print and Invoice buttons do. Automatic keeps today's behaviour." className="sm:col-span-2">
            <SelectField ariaLabel="Default print format" value={form.defaultPrintFormat || "auto"} onChange={(value) => set({ defaultPrintFormat: value })} options={PRINT_FORMATS} />
          </FormField>
        </div>
      </SettingsCard>

      <SettingsCard title="Payment on the invoice" description="Shown on the A4 PDF and the invoice page so customers can pay you.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Payment terms" htmlFor="terms-days" hint="Bills left on account or unpaid fall due this long after they are issued. You can change one invoice's date later.">
            <SelectField
              ariaLabel="Payment terms"
              value={form.paymentTermsDays === null || form.paymentTermsDays === undefined ? "" : String(form.paymentTermsDays)}
              onChange={(value) => set({ paymentTermsDays: value === "" ? null : Number(value) })}
              options={TERMS_OPTIONS}
            />
          </FormField>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 sm:col-span-2">
            <div>
              <p className="text-sm font-medium">Print a UPI QR code</p>
              <p className="text-xs text-muted-foreground">
                Customers scan it to pay the amount due.{" "}
                {upiId ? `Pays to ${upiId}.` : "Add your UPI ID under Settings, Payments first."}
              </p>
            </div>
            <Switch checked={Boolean(form.showUpiQr)} disabled={!upiId} onCheckedChange={(checked) => set({ showUpiQr: checked })} aria-label="Print a UPI QR code" />
          </div>

          <FormField label="Account name" htmlFor="bank-name">
            <Input id="bank-name" value={bank.accountName || ""} onChange={(event) => setBank({ accountName: event.target.value })} />
          </FormField>
          <FormField label="Account number" htmlFor="bank-number">
            <Input id="bank-number" inputMode="numeric" value={bank.accountNumber || ""} onChange={(event) => setBank({ accountNumber: event.target.value })} />
          </FormField>
          <FormField label="IFSC" htmlFor="bank-ifsc" hint="Like HDFC0001234." error={errors.ifsc}>
            <Input id="bank-ifsc" value={bank.ifsc || ""} maxLength={11} onChange={(event) => setBank({ ifsc: event.target.value.toUpperCase() })} />
          </FormField>
          <FormField label="Bank and branch" htmlFor="bank-branch">
            <Input id="bank-branch" value={bank.bankName || ""} onChange={(event) => setBank({ bankName: event.target.value })} placeholder="Bank, branch" />
          </FormField>
        </div>
      </SettingsCard>
    </>
  );
}

"use client";

/* Commission rates and programme rules. */

import FormField from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PartnerSettingsTab({
  settings,
  updateSetting,
  saveSettings,
}) {
  return (
    <div className="space-y-6 rounded-xl border border-border bg-card p-6">
      <div>
        <h2 className="font-semibold text-foreground">Commission rates</h2>
        <p className="text-sm text-muted-foreground">
          Percent of an eligible payment. Defaults: 20% direct partner,
          15% agent + 5% team owner.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["directPartnerRate", "Direct partner %"],
          ["agentRate", "Agent %"],
          ["teamOwnerRate", "Team owner %"],
          ["managerRate", "Manager %"],
        ].map(([key, label]) => (
          <FormField key={key} label={label} htmlFor={key} hint={`${Math.round(Number(settings[key] || 0) * 100)}%`}>
            <Input id={key} type="number" step="0.01" min="0" max="1" value={settings[key]} onChange={(e) => updateSetting(key, Number(e.target.value))} />
          </FormField>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["minPaymentAmount", "Min payment ₹"],
          ["payoutMinimum", "Min payout ₹"],
          ["attributionWindowDays", "Attribution window (days)"],
          ["qualificationHoldDays", "Hold before payable (days)"],
        ].map(([key, label]) => (
          <FormField key={key} label={label} htmlFor={key}>
            <Input id={key} type="number" min="0" value={settings[key]} onChange={(e) => updateSetting(key, Number(e.target.value))} />
          </FormField>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["commissionOnFeatures", "Commission on module purchases"],
          [
            "requirePartnerApproval",
            "Require admin approval for partners",
          ],
        ].map(([key, label]) => (
          <label
            key={key}
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              checked={Boolean(settings[key])}
              onChange={(e) => updateSetting(key, e.target.checked)}
            />
            {label}
          </label>
        ))}
      </div>

      <FormField label="Excluded module keys (comma separated)" htmlFor="excluded-keys">
        <Input
          id="excluded-keys"
          value={(settings.excludedFeatureKeys || []).join(", ")}
          onChange={(e) =>
            updateSetting(
              "excludedFeatureKeys",
              e.target.value
                .split(",")
                .map((key) => key.trim())
                .filter(Boolean),
            )
          }
        />
      </FormField>

      <Button type="button" onClick={saveSettings}>Save settings</Button>
    </div>
  );
}

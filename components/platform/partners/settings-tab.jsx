"use client";

/* Commission rates and programme rules. */

export function PartnerSettingsTab({
  settings,
  updateSetting,
  saveSettings,
}) {
  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
      <div>
        <h2 className="font-semibold text-slate-900">Commission rates</h2>
        <p className="text-sm text-slate-500">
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
          <div key={key}>
            <label className="text-sm font-medium text-slate-700">
              {label}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="1"
              value={settings[key]}
              onChange={(e) => updateSetting(key, Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="mt-1 text-xs text-slate-400">
              {Math.round(Number(settings[key] || 0) * 100)}%
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["minPaymentAmount", "Min payment ₹"],
          ["payoutMinimum", "Min payout ₹"],
          ["attributionWindowDays", "Attribution window (days)"],
          ["qualificationHoldDays", "Hold before payable (days)"],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="text-sm font-medium text-slate-700">
              {label}
            </label>
            <input
              type="number"
              min="0"
              value={settings[key]}
              onChange={(e) => updateSetting(key, Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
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
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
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

      <div>
        <label className="text-sm font-medium text-slate-700">
          Excluded module keys (comma separated)
        </label>
        <input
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
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <button
        onClick={saveSettings}
        className="rounded-lg px-5 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
      >
        Save settings
      </button>
    </div>
  );
}

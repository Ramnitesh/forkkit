"use client";

/* How customers earn and spend loyalty points. */

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import FormField from "@/components/common/form-field";
import { authHeaders } from "./wallet-format";

const toForm = (l) => ({
  pointsRate: String(l?.pointsRate ?? 1),
  pointValue: String(l?.pointValue ?? 1),
  redeemEnabled: l?.redeemEnabled !== false,
  minOrderToEarn: String(l?.minOrderToEarn ?? 0),
  minRedeemPoints: String(l?.minRedeemPoints ?? 0),
  maxRedeemPercent: String(l?.maxRedeemPercent ?? 100),
});

export function WalletLoyalty({ loyalty }) {
  const [form, setForm] = useState(() => toForm(loyalty));
  const [saved, setSaved] = useState(() => toForm(loyalty));
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const dirty = Object.keys(form).some((k) => form[k] !== saved[k]);
  const { pointsRate, pointValue, redeemEnabled, minOrderToEarn, minRedeemPoints, maxRedeemPercent } = form;

  const save = async () => {
    setSaving(true);

    try {
      const res = await fetch("/api/business/wallet", {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({
          pointsRate: Number(pointsRate || 0),
          pointValue: Number(pointValue || 1),
          redeemEnabled,
          minOrderToEarn: Number(minOrderToEarn || 0),
          minRedeemPoints: Number(minRedeemPoints || 0),
          maxRedeemPercent: Number(maxRedeemPercent || 100),
        }),
      });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      setSaved(form);
      toast.success("Loyalty settings saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 shadow-none sm:p-5">
      <h2 className="font-semibold text-foreground">Loyalty points</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">
        Customers earn points when their orders are marked completed. Points can be redeemed as a discount at checkout. Points are kept
        separate from wallet money.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Points per ₹100 spent"
          htmlFor="points-rate"
          hint={`0 disables earning. Example: ₹1000 → ${Math.floor((1000 / 100) * Number(pointsRate || 0))} points`}
        >
          <Input id="points-rate" type="number" min="0" value={pointsRate} onChange={set("pointsRate")} />
        </FormField>

        <FormField label="1 point = ₹" htmlFor="point-value">
          <Input id="point-value" type="number" min="0" step="0.25" value={pointValue} onChange={set("pointValue")} />
        </FormField>

        <FormField label="Minimum order to earn points (₹)" htmlFor="min-order" hint="Orders below this earn nothing. 0 = no minimum.">
          <Input id="min-order" type="number" min="0" value={minOrderToEarn} onChange={set("minOrderToEarn")} />
        </FormField>

        <FormField label="Allow redeeming points" htmlFor="redeem-enabled" hint="Turn off to let customers earn but not spend yet.">
          <label className="flex h-10 items-center gap-2 text-sm text-foreground">
            <input
              id="redeem-enabled"
              type="checkbox"
              checked={redeemEnabled}
              onChange={(e) => setForm((f) => ({ ...f, redeemEnabled: e.target.checked }))}
            />
            Customers can redeem points at checkout
          </label>
        </FormField>

        <FormField label="Minimum points to redeem" htmlFor="min-redeem" hint="0 = no minimum.">
          <Input id="min-redeem" type="number" min="0" disabled={!redeemEnabled} value={minRedeemPoints} onChange={set("minRedeemPoints")} />
        </FormField>

        <FormField label="Max % of an order payable with points" htmlFor="max-redeem" hint="1–100. 100 = points can cover the whole order.">
          <Input id="max-redeem" type="number" min="1" max="100" disabled={!redeemEnabled} value={maxRedeemPercent} onChange={set("maxRedeemPercent")} />
        </FormField>
      </div>

      <Button className="mt-4" onClick={save} disabled={saving || !dirty}>
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Save settings
      </Button>
    </Card>
  );
}

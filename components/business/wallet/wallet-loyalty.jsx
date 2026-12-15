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

export function WalletLoyalty({ loyalty }) {
  const [pointsRate, setPointsRate] = useState(String(loyalty?.pointsRate ?? 1));
  const [pointValue, setPointValue] = useState(String(loyalty?.pointValue ?? 1));
  const [saving, setSaving] = useState(false);
  /* What is saved now, so Save only lights up once something changed. */
  const [saved, setSaved] = useState({
    pointsRate: String(loyalty?.pointsRate ?? 1),
    pointValue: String(loyalty?.pointValue ?? 1),
  });
  const dirty = pointsRate !== saved.pointsRate || pointValue !== saved.pointValue;

  const save = async () => {
    setSaving(true);

    try {
      const res = await fetch("/api/business/wallet", {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ pointsRate: Number(pointsRate || 0), pointValue: Number(pointValue || 1) }),
      });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      setSaved({ pointsRate, pointValue });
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
          <Input id="points-rate" type="number" min="0" value={pointsRate} onChange={(e) => setPointsRate(e.target.value)} />
        </FormField>

        <FormField label="1 point = ₹" htmlFor="point-value">
          <Input id="point-value" type="number" min="0" step="0.25" value={pointValue} onChange={(e) => setPointValue(e.target.value)} />
        </FormField>
      </div>

      <Button className="mt-4" onClick={save} disabled={saving || !dirty}>
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Save settings
      </Button>
    </Card>
  );
}

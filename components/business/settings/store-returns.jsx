"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function StoreReturns({ returnSettings, isBusy, setReturnSettings }) {
  return (
    <div className="border-t pt-4 md:col-span-2">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Label className="text-sm font-semibold">
            Accept returns
          </Label>

          <p className="mt-1 text-xs text-muted-foreground">
            Let customers ask to send a delivered order back from
            their order history. You review every request before it is
            approved.
          </p>
        </div>

        <Switch
          checked={returnSettings.enabled}
          disabled={isBusy}
          onCheckedChange={(value) =>
            setReturnSettings({ enabled: value })
          }
        />
      </div>

      {returnSettings.enabled && (
        <div className="mt-4 space-y-4">
          <div className="max-w-xs">
            <Label>Return window (days)</Label>

            <Input
              type="number"
              min={1}
              max={60}
              className="mt-1.5"
              disabled={isBusy}
              value={returnSettings.windowDays}
              onChange={(e) => {
                const value = Number(e.target.value);

                if (value < 1 || value > 60) {
                  return;
                }

                setReturnSettings({ windowDays: value });
              }}
            />

            <p className="mt-1 text-xs text-muted-foreground">
              How many days after an order a customer may request a
              return.
            </p>
          </div>

          <div>
            <Label>Return policy (optional)</Label>

            <Textarea
              rows={3}
              maxLength={800}
              disabled={isBusy}
              value={returnSettings.policy}
              onChange={(e) =>
                setReturnSettings({ policy: e.target.value })
              }
              placeholder="e.g. Items must be unused and in their original packaging."
              className="mt-1.5 w-full"
            />
          </div>
        </div>
      )}
    </div>
  );
}

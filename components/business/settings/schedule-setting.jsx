"use client";

import { Switch } from "@/components/ui/switch";

/* Whether the cart offers a date and time. On unless the business turns it off. */
export function ScheduleSetting({ t, isBusy, setBusinessField, className = "" }) {
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-3 p-3 hover:bg-muted ${className}`}>
      <div>
        <div className="text-sm font-medium">Scheduled date &amp; time</div>
        <div className="text-xs text-muted-foreground">
          Let customers pick a date and time in the cart for pickup and delivery.
          Never shown for dine-in.
        </div>
      </div>

      <Switch
        checked={t.posSettings?.scheduleOrders !== false}
        disabled={isBusy}
        onCheckedChange={(value) =>
          setBusinessField("posSettings", {
            modes: [],
            ...(t.posSettings || {}),
            scheduleOrders: value,
          })
        }
      />
    </label>
  );
}

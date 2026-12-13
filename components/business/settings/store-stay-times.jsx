"use client";

import { Label } from "@/components/ui/label";
import { SettingsTimeInput } from "./settings-fields";

export function StoreStayTimes({ isBusy, stayTimes, updateStayTime }) {
  return (
    <div className="md:col-span-2 mt-2 rounded-xl border bg-muted p-4">
      <div>
        <h3 className="text-sm font-semibold">
          Check-in &amp; check-out
        </h3>

        <p className="mt-0.5 text-xs text-muted-foreground">
          One time for the whole property, shown on every day of the
          week and on the storefront stay pages.
        </p>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <Label className="text-xs">Check-in time</Label>
          <SettingsTimeInput
            step="60"
            disabled={isBusy}
            value={stayTimes.checkIn}
            onChange={(event) =>
              updateStayTime("checkIn", event.target.value)
            }
            className="mt-1"
            inputClassName="bg-card"
          />
        </div>

        <div className="min-w-0">
          <Label className="text-xs">Check-out time</Label>
          <SettingsTimeInput
            step="60"
            disabled={isBusy}
            value={stayTimes.checkOut}
            onChange={(event) =>
              updateStayTime("checkOut", event.target.value)
            }
            className="mt-1"
            inputClassName="bg-card"
          />
        </div>
      </div>
    </div>
  );
}

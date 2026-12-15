"use client";

import { Label } from "@/components/ui/label";
import { SettingsTimeInput } from "./settings-fields";

export function StoreStayTimes({ isBusy, stayTimes, updateStayTime }) {
  return (
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          />
        </div>
      </div>
    </div>
  );
}

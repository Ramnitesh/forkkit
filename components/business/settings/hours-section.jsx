"use client";

import { SettingsCard } from "./settings-card";
import { StoreStayTimes } from "./store-stay-times";
import { StoreWeeklyHours } from "./store-weekly-hours";

export function HoursSection(props) {
  const { isStay, isBusy, stayTimes, updateStayTime } = props;

  return (
    <div className="space-y-4">
      {isStay && (
        <SettingsCard
          title="Check-in & check-out"
          description="One time for the whole property, shown on every day of the week and on the storefront stay pages."
        >
          <StoreStayTimes
            isBusy={isBusy}
            stayTimes={stayTimes}
            updateStayTime={updateStayTime}
          />
        </SettingsCard>
      )}

      <SettingsCard
        title="Weekly hours"
        description="Pick a day to edit its shifts and breaks, or set it open 24 hours."
      >
        <StoreWeeklyHours {...props} />
      </SettingsCard>
    </div>
  );
}

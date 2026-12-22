"use client";

import { SettingsCard } from "./settings-card";
import { StoreOrdering } from "./store-ordering";
import { StoreReturns } from "./store-returns";

/* How orders are taken, delivered and sent back. */
export function OrdersSection(props) {
  const {
    isBusy,
    posModeOptions,
    acceptsReturns,
    returnSettings,
    setReturnSettings,
  } = props;

  return (
    <div className="space-y-4">
      {posModeOptions.length > 0 && (
        <SettingsCard
          title="Order types"
          description="Choose which order types appear in the Point of Sale and the customer cart. At least one stays enabled."
        >
          <StoreOrdering {...props} />
        </SettingsCard>
      )}

      {acceptsReturns && (
        <SettingsCard title="Returns">
          <StoreReturns
            returnSettings={returnSettings}
            isBusy={isBusy}
            setReturnSettings={setReturnSettings}
          />
        </SettingsCard>
      )}
    </div>
  );
}

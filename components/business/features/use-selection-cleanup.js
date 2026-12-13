"use client";

import { useEffect } from "react";
import { isFeatureActive } from "./feature-utils";

export function useSelectionCleanup({ configKey, byKey, closeConfig, setCoupon, selected }) {
  /*
   * Drop the config panel if its feature stopped being active - turned off,
   * expired, or deactivated server-side. The render already refuses to show a
   * panel for an inactive feature; this keeps the button label ("Hide
   * settings") from going stale too.
   */
  useEffect(() => {
    if (configKey && !isFeatureActive(byKey[configKey])) {
      closeConfig();
    }
  }, [configKey, byKey]);

  /*
   * A code is priced against ONE bundle, so any change to the cart
   * invalidates it - the tenant re-applies and sees the new figure
   * rather than carrying a discount priced for the old selection.
   */
  useEffect(() => {
    setCoupon(null);
  }, [selected]);

  return {  };
}

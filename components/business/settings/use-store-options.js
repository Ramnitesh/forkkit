"use client";

import { useMemo } from "react";
import { isStayBusiness } from "@/lib/bookings/stay-details";
import { getStorefrontNature, resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { getPosConfig } from "@/lib/pos/industry-config";
import {
  POS_FULFILLMENT_MODES,
  resolvePosModes,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos/pos-settings";
import { getIndustryGroup as getIndustryGroupBySlug } from "@/lib/business/industry-setup";
import {
  resolveOrderStatusSettings,
  withCurrentStatusOption,
  statusOptionsForKind,
} from "@/lib/orders/order-status-config";
import { POS_MODE_OPTIONS } from "./helpers";

/* What this kind of business offers: order types and storefront options. */
export function useStoreOptions({ t, setBusinessField }) {
  /*
   * Hotels publish one check-in and one check-out time for the whole
   * property. They live next to the weekly hours but are not weekday keys.
   */
  const isStay = isStayBusiness(t || {});

  /*
   * Per-industry storefront display (Veg/Non-Veg for food, Men/Women for
   * beauty). The switches write `storefrontSettings`; unset keys fall back
   * to the per-industry default. See lib/storefront/storefront-settings.js.
   */
  const storefrontNature = getStorefrontNature(t || {});

  /*
   * Product label: one visible/hidden toggle plus the two custom option
   * names (the storefront filter always offers an "All" chip besides
   * them). Resolved through the same helper the storefront uses, so an
   * unset value reads with the business type's signup defaults.
   */
  const productLabel = resolveProductLabel(t || {});

  /*
   * Order types (POS register + storefront cart). Resolve the business type's
   * defaults first (with no stored override) so the editor only offers modes
   * this business can actually support, then expose the tenant's saved subset.
   */
  const posModeDefaults = useMemo(
    () => getPosConfig({ ...(t || {}), posSettings: null }),
    [t?.template, t?.industry],
  );

  const posModeOptions = useMemo(() => {
    if (!posModeDefaults?.showModes) return [];

    const supported = new Set(posModeDefaults.modes || []);

    return POS_MODE_OPTIONS.filter(
      (option) =>
        POS_FULFILLMENT_MODES.includes(option.id) && supported.has(option.id),
    );
  }, [posModeDefaults]);

  /*
   * Returns only make sense for businesses that hand over goods. Salons, spas,
   * gyms, pet grooming and accommodation sell time or stays, so the setting
   * is not offered to them.
   */
  const acceptsReturns =
    !posModeDefaults?.isService &&
    !["beauty-personal-care", "health-fitness", "spaces-accommodation"].includes(
      posModeDefaults?.group,
    );

  /* The Orders & delivery section is shown only when it has something in it. */
  const showOrdersSection = posModeOptions.length > 0 || acceptsReturns;

  /*
   * The preparation estimate drives food order timings (pickup, delivery,
   * dine-in). Use the tenant's industry when it is set - a legacy store can
   * still be on the default food template - and only fall back to the POS
   * template group otherwise. Salons, retail, lodging and other service
   * businesses never see the field, even if their POS exposes order-type
   * switches.
   */
  const industrySlug = String(t?.industry || "").trim().toLowerCase();

  const industryGroup = industrySlug
    ? getIndustryGroupBySlug(industrySlug)
    : null;

  const showPrepTime =
    industryGroup === "food" ||
    (!industryGroup && posModeDefaults?.group === "food-beverage");

  const statusConfig = resolveOrderStatusSettings(t || {});

  const selectedPosModes = resolvePosModes(
    t || {},
    posModeOptions.map((option) => option.id),
  );

  const statusOnPayment = resolveStatusOnPaymentSetting(t || {}, statusConfig);

  /*
   * Payment status options are the exact order workflow shown in the Statuses
   * tab, with "keep" prepended. Renaming, hiding, reordering or adding a step
   * there changes this dropdown too.
   */
  const paymentStatusOptions = withCurrentStatusOption(
    [
      { value: "keep", label: "Keep current status" },
      ...(statusOptionsForKind(statusConfig, "orders") || [])
        .filter((option) => option.value !== "cancelled")
        .map((option) => ({
          value: option.value,
          label: `Move to ${option.label}`,
        })),
    ],
    statusConfig,
    "orders",
    statusOnPayment,
  );

  const savePosSettings = (patch) =>
    setBusinessField("posSettings", {
      ...(t?.posSettings || {}),
      modes: selectedPosModes,
      ...patch,
    });

  const togglePosMode = (mode, enabled) => {
    const allowed = posModeOptions.map((option) => option.id);
    const next = allowed.filter((candidate) =>
      candidate === mode ? enabled : selectedPosModes.includes(candidate),
    );

    if (!next.length) return;

    savePosSettings({ modes: next });
  };

  const setProductLabel = (patch) =>
    setBusinessField("storefrontSettings", {
      ...(t?.storefrontSettings || {}),
      productLabel: {
        enabled: productLabel.enabled,
        labels: productLabel.labels,
        ...patch,
      },
    });

  /* Other storefront display flags share the same persisted object. */
  const setStorefrontSetting = (patch) =>
    setBusinessField("storefrontSettings", {
      ...(t?.storefrontSettings || {}),
      ...patch,
    });

  return {
    isStay,
    productLabel,
    posModeOptions,
    acceptsReturns,
    showOrdersSection,
    showPrepTime,
    statusConfig,
    selectedPosModes,
    statusOnPayment,
    paymentStatusOptions,
    savePosSettings,
    togglePosMode,
    setProductLabel,
    setStorefrontSetting,
  };
}

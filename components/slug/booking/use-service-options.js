"use client";

import { useMemo, useState, useEffect } from "react";
import { buildProductSelection } from "@/lib/catalog/product-options";
import { usesVariantCombinations } from "@/lib/catalog/variant-combinations";

/* The chosen service with its variants and add-ons. */
export function useServiceOptions({ serviceId, data }) {
  const selectedService = useMemo(() => {
    if (!serviceId) return null;

    return (
      (data?.products || []).find(
        (product) => String(product.id) === String(serviceId),
      ) || null
    );
  }, [data?.products, serviceId]);

  /*
   * Chosen option index per variant, keyed by variant id (or its index).
   * The first option is the default, matching the base service price.
   */
  const [variantIdx, setVariantIdx] = useState({});

  /*
   * Ticked add-ons, keyed by add-on id (or its index). A set of booleans
   * rather than a list, because the same add-on is either on the booking
   * or not - and a service can be booked with none.
   */
  const [selectedAddons, setSelectedAddons] = useState({});

  /*
   * Reset the variant and add-on picks whenever the selected service changes.
   *
   * The form survives a trip back to the services page, so the options
   * chosen for the previous service must not follow the new one - a
   * "Medium · +₹300" choice left over from another service would price and
   * describe the wrong booking. Selecting a service starts it on its first
   * option, which is also the base price, and with no add-ons ticked.
   */
  useEffect(() => {
    const initial = {};

    (selectedService?.variants || []).forEach((variant, index) => {
      initial[variant.id || `variant-${index}`] = 0;
    });

    setVariantIdx(initial);
    setSelectedAddons({});
  }, [selectedService]);

  /*
   * What the chosen options and ticked add-ons add to the base service price,
   * and what the customer and the salon read back.
   *
   * A booking keeps a single line, so the variant choices are combined into
   * one label; the add-ons are carried in the same `{ name, price }` shape an
   * order line uses. Both deltas fold into the single unit price the bill
   * arithmetic reads.
   */
  const variantSelection = useMemo(() => {
    const selection = buildProductSelection(selectedService, {
      variantIdx,
      selectedAddons,
    });

    return {
      label: selection.variantLabel || "",
      delta: selection.variantDelta,
      addons: selection.addons,
      addonTotal: selection.addonTotal,
      unitPrice: selection.unitPrice,
      variantKey: selection.variantKey,
      variantOptionIds: selection.variantOptionIds,
      addonIds: selection.addonIds,
      combinationAvailable: selection.combinationAvailable,
    };
  }, [selectedService, variantIdx, selectedAddons]);

  /*
   * Payment summary math (display only). The membership discount is an
   * estimate from the member's plan percentage, capped by their remaining
   * balance; the wallet debit is capped at the discounted payable.
   *
   * The base includes the chosen variant deltas and add-ons so the summary
   * and the submitted price agree - /api/booking recomputes the membership
   * discount from whatever this submits.
   */
  const serviceOnlyPrice = selectedService
    ? variantSelection.unitPrice
    : 0;

  const serviceCombinationUnavailable =
    usesVariantCombinations(selectedService) &&
    !variantSelection.combinationAvailable;

  return {
    selectedService,
    variantIdx,
    setVariantIdx,
    selectedAddons,
    setSelectedAddons,
    variantSelection,
    serviceOnlyPrice,
    serviceCombinationUnavailable,
  };
}

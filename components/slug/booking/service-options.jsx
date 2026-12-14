"use client";

import { getReadableColor } from "@/lib/utils";
import { usesVariantCombinations } from "@/lib/catalog/variant-combinations";

export function ServiceOptions({
  selectedService,
  variantIdx,
  setVariantIdx,
  t,
  serviceCombinationUnavailable,
  selectedAddons,
  setSelectedAddons,
}) {
  return (
    <>
      {selectedService?.variants?.length > 0 && (
        <div className="mt-3 space-y-3">
          {selectedService.variants.map((variant, variantIndex) => {
            const key = variant.id || `variant-${variantIndex}`;

            const options = variant.options || [];

            const selectedIndex = variantIdx[key] ?? 0;

            return (
              <div
                key={key}
                className="rounded-xl border border-neutral-200 bg-white p-3.5"
              >
                <p className="text-xs font-semibold text-neutral-700">
                  {variant.name}
                </p>

                <div className="mt-2 flex flex-wrap gap-2">
                  {options.map((option, optionIndex) => {
                    const active = selectedIndex === optionIndex;

                    const delta = Number(option.priceDelta || 0);

                    return (
                      <button
                        key={option.id || optionIndex}
                        type="button"
                        onClick={() =>
                          setVariantIdx((previous) => ({
                            ...previous,
                            [key]: optionIndex,
                          }))
                        }
                        className="rounded-xl border px-3 py-2 text-xs font-medium transition"
                        style={
                          active
                            ? {
                                backgroundColor:
                                  t.primaryColor || "#111827",
                                borderColor:
                                  t.primaryColor || "#111827",
                                color: getReadableColor(
                                  t.primaryColor || "#111827",
                                ),
                              }
                            : {
                                borderColor: "#E5E5E5",
                                color: "#404040",
                              }
                        }
                      >
                        {option.label}

                        {usesVariantCombinations(selectedService)
                          ? ""
                          : delta !== 0
                            ? ` · ${delta > 0 ? "+" : "−"}₹${Math.abs(
                                delta,
                              ).toLocaleString("en-IN")}`
                            : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {serviceCombinationUnavailable && (
        <p className="mt-2 text-xs font-medium text-red-600" role="alert">
          This service combination is unavailable. Choose another option.
        </p>
      )}

      {selectedService?.addons?.length > 0 && (
        <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-3.5">
          <p className="text-xs font-semibold text-neutral-700">
            Add-ons
          </p>

          <div className="mt-2 space-y-2">
            {selectedService.addons.map((addon, addonIndex) => {
              const key = addon.id || `addon-${addonIndex}`;

              const checked = !!selectedAddons[key];

              return (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs transition"
                  style={
                    checked
                      ? {
                          borderColor: t.primaryColor || "#111827",
                          backgroundColor: `${
                            t.primaryColor || "#111827"
                          }0D`,
                        }
                      : { borderColor: "#E5E5E5" }
                  }
                >
                  <span className="flex items-center gap-2 font-medium text-neutral-800">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        setSelectedAddons((previous) => ({
                          ...previous,
                          [key]: event.target.checked,
                        }))
                      }
                      style={{
                        accentColor: t.primaryColor || "#111827",
                      }}
                    />
                    {addon.name}
                  </span>

                  <span className="font-semibold text-neutral-700">
                    +₹
                    {Number(addon.price || 0).toLocaleString("en-IN")}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

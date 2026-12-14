"use client";

import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  variantCombinationCount,
  MAX_VARIANT_COMBINATIONS,
  VARIANT_COMBINATION_WARNING_THRESHOLD,
  variantCombinationLabel,
} from "@/lib/catalog/variant-combinations";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";

export function VariantsSection({
  combinationPricingSelected,
  labels,
  f,
  updateVariantOption,
  setF,
  matrixUndoSnapshot,
  undoGeneratePriceMatrix,
  generatePriceMatrix,
  updateVariantCombination,
}) {
  return (
    <div className="border rounded-lg p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm">
          {combinationPricingSelected
            ? "Variants"
            : labels.variantTitle}
        </Label>
        {combinationPricingSelected && (
          <span className="text-[11px] text-muted-foreground">
            Category options
          </span>
        )}
      </div>

      <div
        className={
          combinationPricingSelected
            ? "mt-2 flex flex-wrap gap-2"
            : "mt-2 space-y-2"
        }
      >
        {(f.variants || []).map((v, vi) =>
          combinationPricingSelected ? (
            <div
              key={v.id || vi}
              className="rounded-md border bg-neutral-50 px-2 py-1.5"
            >
              <div className="mb-1 text-[11px] font-semibold">
                {v.name}
              </div>
              <div className="flex flex-wrap gap-1">
                {(v.options || []).map((option, optionIndex) => (
                  <span
                    key={option.id || optionIndex}
                    className="rounded-full bg-white px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {option.label}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <Card key={v.id || vi} className="bg-neutral-50/50 p-3">
              <div className="mb-2 text-sm font-medium">{v.name}</div>

              <div className="space-y-1 border-l-2 border-neutral-200 pl-2">
                {(v.options || []).map((o, oi) => (
                  <div
                    key={o.id || oi}
                    className="flex items-center gap-2"
                  >
                    <div className="flex-1 text-sm">{o.label}</div>

                    <>
                      <span className="text-xs text-muted-foreground">
                        +₹
                      </span>

                      <Input
                        type="number"
                        value={
                          oi === 0
                            ? f.discountPrice || f.price
                            : o.priceDelta
                        }
                        min="0"
                        maxLength={5}
                        onChange={(e) =>
                          updateVariantOption(vi, oi, {
                            priceDelta: e.target.value,
                          })
                        }
                        className="w-24 h-8 text-sm"
                        disabled={oi === 0}
                      />
                      <span className="text-right text-sm font-semibold tabular-nums">
                        ₹
                        {(
                          Number(f.discountPrice || f.price || 0) +
                          Number(oi === 0 ? 0 : o.priceDelta || 0)
                        ).toLocaleString("en-IN")}
                      </span>
                    </>
                  </div>
                ))}
              </div>
            </Card>
          ),
        )}
      </div>

      {(variantCombinationCount(f.variants) > 0 ||
        combinationPricingSelected) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
          <span className="text-sm font-medium">Variant pricing</span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Per-option
            </span>
            <Switch
              checked={combinationPricingSelected}
              onCheckedChange={(enabled) =>
                setF((current) => ({
                  ...current,
                  variantPricingMode: enabled
                    ? "combinations"
                    : "options",
                }))
              }
              aria-label="Use combination pricing"
            />
            <span className="text-xs font-medium">Combinations</span>
          </div>
        </div>
      )}

      <p className="mt-2 text-xs text-muted-foreground">
        {combinationPricingSelected
          ? "Set price and availability per combination."
          : labels.variantDescription}
      </p>

      {combinationPricingSelected &&
        variantCombinationCount(f.variants) > 0 && (
          <div className="mt-3 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                {variantCombinationCount(f.variants).toLocaleString()}{" "}
                combinations
              </span>
              <div className="flex items-center gap-1.5">
                {matrixUndoSnapshot && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    onClick={undoGeneratePriceMatrix}
                    aria-label="Undo matrix regeneration"
                  >
                    Undo
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  onClick={generatePriceMatrix}
                  disabled={
                    variantCombinationCount(f.variants) >
                    MAX_VARIANT_COMBINATIONS
                  }
                >
                  {(f.variantCombinations || []).length > 0
                    ? "Regenerate"
                    : "Generate matrix"}
                </Button>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Regenerate after option changes; existing prices stay.
            </p>

            {variantCombinationCount(f.variants) >
              VARIANT_COMBINATION_WARNING_THRESHOLD && (
              <p className="mt-2 text-xs text-amber-700">
                This creates more than the{" "}
                {VARIANT_COMBINATION_WARNING_THRESHOLD} combination
                warning threshold. Review the total before generating.
              </p>
            )}

            {variantCombinationCount(f.variants) >
              MAX_VARIANT_COMBINATIONS && (
              <p className="mt-2 text-xs text-danger">
                Reduce the options to{" "}
                {MAX_VARIANT_COMBINATIONS.toLocaleString()} or fewer
                combinations to generate a matrix.
              </p>
            )}

            {(f.variantCombinations || []).length > 0 && (
              <div className="mt-2 max-h-72 space-y-1 overflow-auto rounded-lg border p-1.5">
                {f.variantCombinations.map((combination) => (
                  <div
                    key={combination.key}
                    className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-center gap-2 rounded-md bg-neutral-50 px-2 py-1.5"
                  >
                    <span className="min-w-0 break-words text-[11px] font-medium leading-4">
                      {variantCombinationLabel(
                        f.variants,
                        combination.optionIds,
                      )}
                    </span>

                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-muted-foreground">
                        ₹
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={combination.price ?? ""}
                        onChange={(event) =>
                          updateVariantCombination(combination.key, {
                            price:
                              event.target.value === ""
                                ? null
                                : Number(event.target.value),
                          })
                        }
                        className="h-8 w-full pl-6 text-xs"
                        aria-label={`Price for ${variantCombinationLabel(
                          f.variants,
                          combination.optionIds,
                        )}`}
                      />
                    </div>

                    <label className="flex shrink-0 items-center gap-1 text-[11px]">
                      <Switch
                        className="scale-90"
                        checked={combination.available !== false}
                        onCheckedChange={(available) =>
                          updateVariantCombination(combination.key, {
                            available,
                          })
                        }
                        aria-label={`Availability for ${variantCombinationLabel(
                          f.variants,
                          combination.optionIds,
                        )}`}
                      />
                      {combination.available === false
                        ? "Unavailable"
                        : "Available"}
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      {combinationPricingSelected &&
        variantCombinationCount(f.variants) === 0 && (
          <p className="mt-2 text-xs text-danger">
            Combination pricing requires at least two variant groups.
            Switch back to per-option pricing or choose a category with
            more variant groups.
          </p>
        )}
    </div>
  );
}

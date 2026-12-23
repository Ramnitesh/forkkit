"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { createId } from "@/lib/core/id";
import {
  MAX_VARIANT_GROUPS,
  variantCombinationCount,
  VARIANT_COMBINATION_WARNING_THRESHOLD,
} from "@/lib/catalog/variant-combinations";

export default function VariantEditor({ f, setF, isService, labels }) {
  /* =========================================================
     VARIANT HELPERS
  ========================================================= */

  const addVariant = () => {
    if ((f.customVariants || []).length >= MAX_VARIANT_GROUPS) return;

    setF({
      ...f,

      customVariants: [
        ...(f.customVariants || []),

        {
          id: createId(),
          name: "",
          options: [
            {
              id: createId(),
              label: "",
            },
          ],
        },
      ],
    });
  };

  const removeVariant = (i) => {
    setF({
      ...f,

      customVariants: f.customVariants.filter((_, idx) => idx !== i),
    });
  };

  const updateVariant = (i, patch) => {
    setF({
      ...f,

      customVariants: f.customVariants.map((v, idx) =>
        idx === i
          ? {
              ...v,
              ...patch,
            }
          : v,
      ),
    });
  };

  const addOption = (vi) => {
    updateVariant(vi, {
      options: [
        ...f.customVariants[vi].options,

        {
          id: createId(),
          label: "",
        },
      ],
    });
  };

  const removeOption = (vi, oi) => {
    updateVariant(vi, {
      options: f.customVariants[vi].options.filter((_, idx) => idx !== oi),
    });
  };

  const updateOption = (vi, oi, patch) => {
    updateVariant(vi, {
      options: f.customVariants[vi].options.map((o, idx) =>
        idx === oi
          ? {
              ...o,
              ...patch,
            }
          : o,
      ),
    });
  };

  return (
    <div className="mb-5">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Label className="text-sm">{labels.variantsLabel}</Label>

            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
              {(f.customVariants || []).length}
            </span>
          </div>

          {isService && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {labels.variantsDescription ||
                "Examples: Duration, Style, Package, Hair Length"}
            </p>
          )}
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={addVariant}
          className="h-7"
          disabled={
            (f.customVariants || []).length >= MAX_VARIANT_GROUPS
          }
        >
          <Plus className="mr-1 h-3 w-3" />

          {isService ? "Add option" : "Add variant"}
        </Button>
      </div>

      <div className="space-y-3">
        {(f.customVariants || []).map((v, vi) => (
          <Card key={v.id || vi} className="bg-card p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="shrink-0 text-[10px] font-semibold text-muted-foreground">
                #{vi + 1}
              </span>

              <Input
                placeholder={labels.variantNamePlaceholder}
                value={v.name}
                maxLength={30}
                onChange={(e) =>
                  updateVariant(vi, {
                    name: e.target.value,
                  })
                }
                className="h-8 flex-1 text-sm"
              />

              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                {v.options?.length || 0}{" "}
                {v.options?.length === 1 ? "option" : "options"}
              </span>

              <Button
                size="icon"
                variant="ghost"
                onClick={() => removeVariant(vi)}
                className="h-8 w-8"
              >
                <X className="h-3.5 w-3.5 text-danger" />
              </Button>
            </div>

            <div className="ml-5 space-y-1.5 border-l-2 border-border pl-3">
              {v.options.map((o, oi) => (
                <div key={o.id || oi} className="flex items-center gap-2">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => removeOption(vi, oi)}
                    className="h-7 w-7"
                  >
                    <X className="h-3 w-3" />
                  </Button>

                  <Input
                    placeholder={labels.variantOptionPlaceholder}
                    value={o.label}
                    maxLength={30}
                    onChange={(e) =>
                      updateOption(vi, oi, {
                        label: e.target.value,
                      })
                    }
                    className="h-8 flex-1 text-sm"
                  />
                </div>
              ))}

              <Button
                size="sm"
                variant="ghost"
                onClick={() => addOption(vi)}
                className="h-6 text-xs"
              >
                <Plus className="mr-1 h-3 w-3" />
                Add option
              </Button>
            </div>
          </Card>
        ))}

        {(f.customVariants || []).length === 0 && (
          <p className="text-xs italic text-muted-foreground">
            {labels.noVariants}
          </p>
        )}
      </div>

      {variantCombinationCount(f.customVariants) > 0 && (
        <p
          className={`mt-2 text-xs ${
            variantCombinationCount(f.customVariants) >
            VARIANT_COMBINATION_WARNING_THRESHOLD
              ? "text-amber-700"
              : "text-muted-foreground"
          }`}
        >
          {variantCombinationCount(f.customVariants).toLocaleString()}{" "}
          possible combinations. Configure prices per product.
          {variantCombinationCount(f.customVariants) >
            VARIANT_COMBINATION_WARNING_THRESHOLD &&
            ` This exceeds the ${VARIANT_COMBINATION_WARNING_THRESHOLD} combination warning threshold.`}
        </p>
      )}
    </div>
  );
}

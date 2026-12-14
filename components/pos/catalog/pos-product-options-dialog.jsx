"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { inr } from "@/components/pos/shared/pos-utils";
import {
  addonKeyForIndex,
  buildProductSelection,
  variantKeyForIndex,
} from "@/lib/catalog/product-options";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import { usesVariantCombinations } from "@/lib/catalog/variant-combinations";

/**
 * POS product options sheet. Unlike the old add-on-only dialog this supports
 * every option a storefront product can carry: variants with price deltas,
 * paid add-ons and the industry-specific product message.
 */
export default function PosProductOptionsDialog({
  product,
  tenant,
  onOpenChange,
  onConfirm,
}) {
  const [variantIdx, setVariantIdx] = useState({});
  const [selectedAddons, setSelectedAddons] = useState({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!product) return;

    setVariantIdx({});
    setSelectedAddons({});
    setMessage("");
  }, [product]);

  const variants = Array.isArray(product?.variants) ? product.variants : [];
  const hasCombinationMatrix = usesVariantCombinations(product);
  const addons = Array.isArray(product?.addons) ? product.addons : [];
  const messageConfig = resolveProductMessage(tenant || {});
  const selection = buildProductSelection(product, {
    variantIdx,
    selectedAddons,
    message,
  });

  return (
    <Dialog open={Boolean(product)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add {product?.name || "item"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {variants.map((variant, variantIndex) => {
            const key = variantKeyForIndex(variant, variantIndex);
            const options = Array.isArray(variant.options) ? variant.options : [];

            return (
              <div key={key} className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  {variant.name}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {options.map((option, optionIndex) => {
                    const active =
                      Number(variantIdx[key] ?? 0) === optionIndex;
                    const delta = Number(option.priceDelta || 0);

                    return (
                      <button
                        key={`${key}-${optionIndex}`}
                        type="button"
                        onClick={() =>
                          setVariantIdx((current) => ({
                            ...current,
                            [key]: optionIndex,
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        {option.label}
                        {!hasCombinationMatrix && delta > 0
                          ? ` +${inr(delta)}`
                          : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {!selection.combinationAvailable && (
            <p className="text-xs font-medium text-danger" role="alert">
              This combination is unavailable.
            </p>
          )}

          {addons.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Add-ons</p>

              {addons.map((addon, addonIndex) => {
                const key = addonKeyForIndex(addon, addonIndex);
                const active = Boolean(selectedAddons[key]);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setSelectedAddons((current) => ({
                        ...current,
                        [key]: !current[key],
                      }))
                    }
                    className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? "border-primary/30 bg-primary/5"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-slate-300 bg-white text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">
                      {addon.name}
                    </span>
                    <span className="shrink-0 text-xs font-bold text-slate-900">
                      {Number(addon.price || 0) > 0
                        ? `+${inr(addon.price)}`
                        : "Free"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {product?.allowCakeMessage && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                {messageConfig.label}
              </p>
              <Textarea
                value={message}
                maxLength={40}
                rows={2}
                placeholder={messageConfig.placeholder}
                onChange={(event) => setMessage(event.target.value)}
                className="min-h-0 text-xs"
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            disabled={!selection.combinationAvailable}
            onClick={() =>
              onConfirm({ variantIdx, selectedAddons, message })
            }
          >
            Add {inr(selection.unitPrice)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

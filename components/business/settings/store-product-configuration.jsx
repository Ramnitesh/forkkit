"use client";

import { ChevronDown } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { storefrontShowsVariantPriceDelta } from "@/lib/storefront/storefront-settings";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export function StoreProductConfiguration({
  productConfigurationOpen,
  setProductConfigurationOpen,
  t,
  isBusy,
  setStorefrontSetting,
  productLabel,
  setProductLabel,
}) {
  return (
    <div className="md:col-span-2 border-t pt-4">
      <button
        type="button"
        aria-expanded={productConfigurationOpen}
        aria-controls="product-configuration-settings"
        className="flex w-full items-center justify-between gap-3 text-left"
        onClick={() => setProductConfigurationOpen((open) => !open)}
      >
        <span>
          <span className="block text-sm font-semibold">
            Product label &amp; variants
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Manage product labels and variant price display across
            your storefront.
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            productConfigurationOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {productConfigurationOpen && (
        <div
          id="product-configuration-settings"
          className="mt-3 pt-3"
        >
          <div className="grid gap-4">
            <div>
              <div className="mt-3 rounded-lg border">
                <label className="flex cursor-pointer items-center justify-between gap-3 p-3 border-b hover:bg-muted">
                  <div>
                    <div className="text-sm font-medium">
                      Show price on each variant
                    </div>

                    <div className="text-xs text-muted-foreground">
                      Display the extra cost, for example “Large
                      (+₹200)”, on product and shop pages.
                    </div>
                  </div>

                  <Switch
                    checked={storefrontShowsVariantPriceDelta(
                      t || {},
                    )}
                    disabled={isBusy}
                    onCheckedChange={(v) =>
                      setStorefrontSetting({
                        hideVariantPriceDelta: !v,
                      })
                    }
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-3 border-b p-3 hover:bg-muted">
                  <div>
                    <div className="text-sm font-medium">
                      Show product label
                    </div>

                    <div className="text-xs text-muted-foreground">
                      Appears on the add / edit product screen, in the
                      storefront filter and on every product.
                    </div>
                  </div>

                  <Switch
                    checked={productLabel.enabled}
                    disabled={isBusy}
                    onCheckedChange={(v) =>
                      setProductLabel({ enabled: v })
                    }
                  />
                </label>

                {productLabel.enabled && (
                  <div className="grid gap-3 p-3 sm:grid-cols-2">
                    <div>
                      <Label>First option</Label>

                      <Input
                        maxLength={24}
                        disabled={isBusy}
                        value={productLabel.labels[0]}
                        onChange={(e) =>
                          setProductLabel({
                            labels: [
                              e.target.value,
                              productLabel.labels[1],
                            ],
                          })
                        }
                        className="mt-1.5"
                      />
                    </div>

                    <div>
                      <Label>Second option</Label>

                      <Input
                        maxLength={24}
                        disabled={isBusy}
                        value={productLabel.labels[1]}
                        onChange={(e) =>
                          setProductLabel({
                            labels: [
                              productLabel.labels[0],
                              e.target.value,
                            ],
                          })
                        }
                        className="mt-1.5"
                      />
                    </div>

                    <p className="text-xs text-muted-foreground sm:col-span-2">
                      Customers always get an "All" option besides
                      these two in the storefront filter.
                      {productLabel.kind === "gender" &&
                        " Services that suit everyone can stay on Unisex."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

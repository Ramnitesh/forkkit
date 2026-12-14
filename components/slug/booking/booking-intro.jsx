"use client";

import { ShoppingBag } from "lucide-react";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import { getTenantUrl } from "@/lib/business/navigation";
import { getReadableTextColor, getReadableColor } from "@/lib/utils";
import { ServiceOptions } from "./service-options";
import { isServiceTemplate } from "@/lib/catalog/product-types";

export function BookingIntro({
  config,
  template,
  selectedService,
  t,
  router,
  slug,
  servicePrice,
  variantSelection,
  variantIdx,
  setVariantIdx,
  serviceCombinationUnavailable,
  selectedAddons,
  setSelectedAddons,
}) {
  return (
    <div className="mb-5 rounded-2xl border border-neutral-200 bg-white p-4">
      <p className="text-sm text-neutral-500">{config.subtitle}</p>

      {isServiceTemplate(template) && (
        <div className="mt-3">
          {selectedService ? (
            <div
              className="rounded-xl px-3.5 py-3"
              style={{
                backgroundColor: `${t.primaryColor || "#111827"}0D`,
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-neutral-500">
                    Selected service
                  </p>

                  <p className="mt-0.5 truncate text-sm font-semibold text-neutral-900">
                    {selectedService.name ||
                      selectedService.title ||
                      "Service"}
                  </p>

                  <div className="mt-1">
                    <ProductLabelMarker
                      t={t}
                      value={selectedService.diet}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    router.push(getTenantUrl(slug, "/services"))
                  }
                  className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition hover:bg-white"
                  style={{
                    color: getReadableTextColor(
                      t.primaryColor || "#111827",
                    ),
                  }}
                >
                  Change
                </button>
              </div>

              {servicePrice > 0 && (
                <p className="mt-2 text-sm font-semibold text-neutral-900">
                  ₹{servicePrice.toLocaleString("en-IN")}
                </p>
              )}

              {variantSelection && variantSelection.label && variantSelection.label.length > 0 && (
                <p className="mt-1 text-[11px] text-neutral-500">
                  {variantSelection.label}
                </p>
              )}

              {variantSelection && variantSelection.addons.length > 0 && (
                <p className="mt-1 text-[11px] text-neutral-500">
                  {variantSelection.addons
                    .map((addon) =>
                      addon.price
                        ? `${addon.name} (+₹${addon.price.toLocaleString(
                            "en-IN",
                          )})`
                        : addon.name,
                    )
                    .join(" · ")}
                </p>
              )}
            </div>
          ) : (
            <div
              className="rounded-xl border border-dashed px-3.5 py-3"
              style={{
                borderColor: `${getReadableTextColor(
                  t.primaryColor || "#111827",
                )}40`,
                backgroundColor: `${t.primaryColor || "#111827"}05`,
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: `${t.primaryColor || "#111827"}12`,
                      color: getReadableTextColor(
                        t.primaryColor || "#111827",
                      ),
                    }}
                  >
                    <ShoppingBag size={17} />
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900">
                      Select a service
                    </p>

                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      Choose a service before booking
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    router.push(getTenantUrl(slug, "/services"))
                  }
                  className="shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white transition hover:opacity-90"
                  style={{
                    backgroundColor: t.primaryColor || "#111827",
                    color: getReadableColor(t.primaryColor || "#111827"),
                  }}
                >
                  Select Service
                </button>
              </div>
            </div>
          )}

          <ServiceOptions
            selectedService={selectedService}
            variantIdx={variantIdx}
            setVariantIdx={setVariantIdx}
            t={t}
            serviceCombinationUnavailable={serviceCombinationUnavailable}
            selectedAddons={selectedAddons}
            setSelectedAddons={setSelectedAddons}
          />
        </div>
      )}

      {/* Existing selected service display for non-service templates */}
      {selectedService && !isServiceTemplate(template) && (
        <div
          className="mt-3 rounded-xl px-3.5 py-3"
          style={{
            backgroundColor: `${t.primaryColor || "#111827"}0D`,
          }}
        >
          <p className="text-xs text-neutral-500">Selected service</p>

          <div className="mt-0.5 flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-neutral-900">
              {selectedService.name || selectedService.title || "Service"}
            </p>

            <ProductLabelMarker
              t={t}
              value={selectedService.diet}
              className="mx-2"
            />

            {(selectedService.discountPrice || selectedService.price) && (
              <p className="text-sm font-semibold text-neutral-900">
                ₹{selectedService.discountPrice || selectedService.price}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

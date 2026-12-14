"use client";

import { Sparkles } from "lucide-react";
import { FEATURE_PREVIEWS } from "./preview-data";
import { ICONS } from "./icons";
import { StorefrontPreview } from "./previews/storefront";
import { CatalogPreview } from "./previews/catalog";
import { BarcodePreview } from "./previews/barcode";
import { CustomerLoginPreview } from "./previews/customer-login";
import { InvoicesPreview } from "./previews/invoices";
import { CustomersPreview } from "./previews/customers";
import { TeamsPreview } from "./previews/teams";
import { MultiOutletPreview } from "./previews/multi-outlet";
import { WalletPreview } from "./previews/wallet";
import { MembershipPreview } from "./previews/membership";
import { CouponsPreview } from "./previews/coupons";
import { BookingsPreview } from "./previews/bookings";
import { InventoryPreview } from "./previews/inventory";
import { RelationshipRows } from "./previews/relationship-rows";
import { ActivityRows } from "./previews/activity-rows";

export function FeaturePreview({ detailsFeature }) {
  return (
    <section
      aria-label={`How ${detailsFeature.label} works`}
      className="overflow-hidden rounded-2xl border border-primary/10 bg-gradient-to-br from-orange-50 via-white to-rose-50 p-3 sm:p-4"
    >
      {(() => {
        const preview = FEATURE_PREVIEWS[detailsFeature.key] || {
          section: "Business workspace",
          title: detailsFeature.label,
          stats: [
            ["Ready", "Feature status"],
            ["Easy", "Setup"],
            ["Anytime", "Manage"],
          ],
          rows: [
            [
              "Feature setup",
              "Configure it for your business",
              "Ready",
              detailsFeature.icon,
            ],
            [
              "Customer experience",
              "Available from your business",
              "Enabled",
              detailsFeature.icon,
            ],
            [
              "Manage anytime",
              "Keep track from your workspace",
              "View details",
              "Settings2",
            ],
          ],
        };
        const FeatureIcon = ICONS[detailsFeature.icon] || Sparkles;
        const isPremiumStorefront =
          detailsFeature.key === "premiumStorefront";
        const isCatalog =
          detailsFeature.key === "catalog250" ||
          detailsFeature.key === "unlimitedCatalog";
        const isBooking = detailsFeature.key === "bookings";
        const isRelationshipFeature =
          detailsFeature.key === "customerWallet" ||
          detailsFeature.key === "membership" ||
          detailsFeature.key === "coupons";

        return (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-orange-900/5">
            <div className="flex items-center justify-between gap-2 border-b bg-slate-50 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <FeatureIcon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-800">
                    {preview.section}
                  </p>
                  <p className="text-[9px] text-slate-500">
                    {isPremiumStorefront
                      ? "Customer-facing storefront"
                      : "Your business workspace"}
                  </p>
                </div>
              </div>
              <span className="flex shrink-0 items-center rounded-full bg-green-50 px-2 py-1 text-[9px] font-semibold text-green-700">
                Example UI
              </span>
            </div>

            <div className="p-3 sm:p-4">
              {!isPremiumStorefront && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {preview.title}
                      </h3>
                      <p className="mt-1 text-[10px] leading-4 text-slate-500">
                        {detailsFeature.description}
                      </p>
                    </div>
                    <FeatureIcon className="mt-1 h-5 w-5 shrink-0 text-primary" />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {preview.stats.map(([value, label], index) => (
                      <div
                        key={label}
                        className={`min-w-0 rounded-lg border p-2 ${index === 0 ? "border-primary/10 bg-primary/5/80" : "border-slate-100 bg-slate-50"}`}
                      >
                        <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                          {value}
                        </p>
                        <p className="mt-0.5 truncate text-[9px] text-slate-500">
                          {label}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {isPremiumStorefront ? (
                <StorefrontPreview />
              ) : isCatalog ? (
                <CatalogPreview preview={preview} />
              ) : detailsFeature.key === "productBarcode" ? (
                <BarcodePreview />
              ) : detailsFeature.key === "customerLogin" ? (
                <CustomerLoginPreview />
              ) : detailsFeature.key === "invoices" ? (
                <InvoicesPreview />
              ) : detailsFeature.key === "customers" ? (
                <CustomersPreview preview={preview} />
              ) : detailsFeature.key === "teams" ? (
                <TeamsPreview />
              ) : detailsFeature.key === "multiOutlet" ? (
                <MultiOutletPreview preview={preview} />
              ) : detailsFeature.key === "customerWallet" ? (
                <WalletPreview />
              ) : detailsFeature.key === "membership" ? (
                <MembershipPreview />
              ) : detailsFeature.key === "coupons" ? (
                <CouponsPreview />
              ) : isBooking ? (
                <BookingsPreview preview={preview} />
              ) : detailsFeature.key === "inventory" ? (
                <InventoryPreview preview={preview} />
              ) : isRelationshipFeature ? (
                <RelationshipRows preview={preview} />
              ) : (
                <ActivityRows
                  detailsFeature={detailsFeature}
                  preview={preview}
                />
              )}
            </div>
          </div>
        );
      })()}
    </section>
  );
}

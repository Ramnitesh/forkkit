"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { BrandColors } from "./brand-colors";
import { BusinessBanner } from "./business-banner";
import { BusinessLogo } from "./business-logo";
import { SettingsCard } from "./settings-card";
import { ThemePreview } from "./theme-preview";
import { StoreLink } from "./store-link";
import { StoreProductConfiguration } from "./store-product-configuration";

/* How the storefront looks: its link, images, colours and product display. */
export function LookSection(props) {
  const { t, isBusy, setBusinessField, uploading, uploadImage, savedSlug } = props;
  const images = { t, isBusy, uploading, uploadImage };
  const [mobileView, setMobileView] = useState("settings");

  return (
    <div>
      {/* Phones and tablets: switch between the controls and the preview. */}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 xl:hidden" role="tablist">
        {[["settings", "Settings"], ["preview", "Preview"]].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mobileView === id}
            onClick={() => setMobileView(id)}
            className={`rounded-md py-1.5 text-sm font-medium ${
              mobileView === id ? "bg-card shadow-sm" : "text-muted-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)] xl:items-start xl:gap-6">
        <div className={`space-y-4 ${mobileView === "preview" ? "hidden xl:block" : ""}`}>
      <Card className="p-4 shadow-none sm:p-5">
        <StoreLink {...props} />
      </Card>

      <SettingsCard title="Logo and banner" description="Shown across your storefront.">
        <div className="space-y-5">
          <BusinessLogo {...images} />
          <BusinessBanner {...images} />
        </div>
      </SettingsCard>

      <SettingsCard title="Colours" description="Buttons and highlights on your storefront.">
        <BrandColors t={t} isBusy={isBusy} setBusinessField={setBusinessField} />
      </SettingsCard>

      <SettingsCard
        title="Product label & variants"
        description="How products are described to customers."
      >
        <StoreProductConfiguration {...props} />
      </SettingsCard>
        </div>

        <div className={`xl:sticky xl:top-20 ${mobileView === "settings" ? "hidden xl:block" : ""}`}>
          <ThemePreview
            slug={savedSlug}
            theme={{
              primary: t.primaryColor,
              accent: t.accentColor,
              logo: t.logo || "",
              banner: t.banner || "",
            }}
          />
        </div>
      </div>
    </div>
  );
}

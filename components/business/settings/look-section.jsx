"use client";

import { Card } from "@/components/ui/card";
import { BrandColors } from "./brand-colors";
import { BusinessBanner } from "./business-banner";
import { BusinessLogo } from "./business-logo";
import { SettingsCard } from "./settings-card";
import { StoreLink } from "./store-link";
import { StoreProductConfiguration } from "./store-product-configuration";

/* How the storefront looks: its link, images, colours and product display. */
export function LookSection(props) {
  const { t, isBusy, setBusinessField, uploading, uploadImage } = props;
  const images = { t, isBusy, uploading, uploadImage };

  return (
    <div className="space-y-4">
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
  );
}

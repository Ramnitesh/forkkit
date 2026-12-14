"use client";

import { getTenantUrl } from "@/lib/business/navigation";
import { canUseStorefrontBookings } from "@/lib/business/business-capabilities";
import { getBusinessStatusLabel } from "@/lib/business/business-hours";
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { BUSINESS_CONFIGS } from "./business/configs";
import { BusinessHero } from "./business/hero-section";
import { BusinessCatalog } from "./business/catalog-sections";
import { BusinessVisit } from "./business/visit-sections";
import { storeNow } from "@/lib/core/store-time.mjs";

export default function BusinessTemplate({
  data,
  slug,
  businessType = "restaurant",
}) {
  const t = data?.tenant || {};

  const hasSocialLinks = Object.values(t.socialLinks || {}).some(Boolean);

  /* Featured cards open the product sheet instead of navigating. */
  const { openProduct } = useStorefrontSession();
  const products = data?.products || [];
  const categories = data?.categories || [];

  const config = BUSINESS_CONFIGS[businessType] || BUSINESS_CONFIGS.restaurant;

  /*
   * Booking actions follow the bookings/resource entitlement from the store's
   * own data, not the template slug. A bakery with that feature enabled
   * reserves a spot just like a restaurant; bakery config supplies the copy.
   */
  const bookingsEnabled =
    Array.isArray(t.enabledModules) && t.enabledModules.includes(BOOKINGS_KEY);

  const canBook = canUseStorefrontBookings({ bookingsEnabled });

  const PrimaryIcon = config.primaryIcon;
  const SecondaryIcon = config.secondaryIcon;

  /*
   * ---------------------------------------------------------
   * IMAGE COLLECTION
   *
   * We use the existing banner + product images.
   * No new database field is required.
   * ---------------------------------------------------------
   */

  const productImages = products
    .flatMap((p) => (Array.isArray(p.images) ? p.images : []))
    .filter(Boolean);

  const images = [
    ...(t.banner ? [t.banner] : []),
    ...(t.logo ? [t.logo] : []),
    ...productImages,
  ].filter(Boolean);

  /*
   * Remove duplicate images
   */

  const uniqueImages = [...new Set(images)];

  /*
   * Featured products
   *
   * Only showcase a small number on the home page.
   * Full menu remains on /order.
   */

  const featuredProducts = products
    .filter((p) => p.available !== false && p.images?.length)
    .slice(0, 8);

  /*
   * ---------------------------------------------------------
   * HELPERS
   * ---------------------------------------------------------
   */

  const tenantUrl = (path) => getTenantUrl(slug, path);

  /*
   * ---------------------------------------------------------
   * BUSINESS HOURS STATUS
   * ---------------------------------------------------------
   */

  const businessStatus = getBusinessStatusLabel(t.businessHours, storeNow());

  return (
    <main
      className="min-h-screen overflow-hidden text-neutral-900"
      style={{
        backgroundColor: `${t.accentColor || "#fafafa"}`,
      }}
    >
      <BusinessHero
        t={t}
        config={config}
        businessType={businessType}
        canBook={canBook}
        PrimaryIcon={PrimaryIcon}
        SecondaryIcon={SecondaryIcon}
        businessStatus={businessStatus}
        tenantUrl={tenantUrl}
      />
      <BusinessCatalog
        t={t}
        config={config}
        businessType={businessType}
        products={products}
        categories={categories}
        featuredProducts={featuredProducts}
        uniqueImages={uniqueImages}
        tenantUrl={tenantUrl}
        openProduct={openProduct}
      />
      <BusinessVisit
        t={t}
        config={config}
        canBook={canBook}
        hasSocialLinks={hasSocialLinks}
        tenantUrl={tenantUrl}
      />
    </main>
  );
}

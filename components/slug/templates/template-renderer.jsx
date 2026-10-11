"use client";

import ClassicTemplate from "./classic-template";
import BusinessTemplate from "./business-template";
import MenuMode from "@/components/slug/modes/menu-mode";
import ThaliMode from "@/components/slug/modes/thali-mode";

export default function TemplateRenderer({
  data,
  slug,
  storefrontMode,
  ...props
}) {
  if (storefrontMode === "menu") {
    return (
      <MenuMode
        data={data}
        slug={slug}
        storefrontMode={storefrontMode}
        {...props}
        t={data.tenant}
      />
    );
  } else if (storefrontMode === "thali") {
    return (
      <ThaliMode
        data={data}
        slug={slug}
        storefrontMode={storefrontMode}
        {...props}
      />
    );
  }

  /*
   * The storefront layout follows Storefront Pro — the paid base plan.
   * Paid tenants (Business, Growth — anything with an active, priced
   * plan) get the full Business template, Free and lapsed tenants get
   * Classic.
   *
   * `storefrontPro` is computed server-side (app/api/_lib/tenant.js)
   * from the subscription's active+priced+unexpired state, so renaming
   * plans or adding a new paid tier can never silently drop a paying
   * tenant to the free template.
   */
  const isStorefrontPro = data.tenant?.storefrontPro === true;

  if (isStorefrontPro) {
    return (
      <BusinessTemplate
        data={data}
        slug={slug}
        storefrontMode={storefrontMode}
        {...props}
      />
    );
  }

  return (
    <ClassicTemplate
      data={data}
      slug={slug}
      storefrontMode={storefrontMode}
      {...props}
    />
  );
}

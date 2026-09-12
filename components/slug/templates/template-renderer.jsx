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

  const planName = String(data.tenant?.planName).toLowerCase();

  switch (planName) {
    case "business":
      return (
        <BusinessTemplate
          data={data}
          slug={slug}
          storefrontMode={storefrontMode}
          {...props}
        />
      );

    default:
      return (
        <ClassicTemplate
          data={data}
          slug={slug}
          storefrontMode={storefrontMode}
          {...props}
        />
      );
  }
}

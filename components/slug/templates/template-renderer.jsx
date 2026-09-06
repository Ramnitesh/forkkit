"use client";

import ClassicTemplate from "./classic-template";
import BusinessTemplate from "./business-template";
import MenuMode from "@/components/slug/modes/menu-mode";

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

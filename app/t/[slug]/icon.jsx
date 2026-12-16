import { ImageResponse } from "next/og";

import { getTenantIconImageUrl } from "@/lib/business/tenant-icon-image";
import { getPublicTenant } from "@/lib/storefront/storefront-data";
import { getReadableColor } from "@/lib/utils";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default async function TenantIcon({ params }) {
  const { slug } = await params;

  /*
   * Read the store directly rather than calling our own API over HTTP. iOS
   * gives up on a slow touch icon and falls back to a screenshot of the page
   * (the banner), so this route has to answer fast and cannot depend on a
   * second request to itself.
   */
  let tenant = null;

  try {
    tenant = await getPublicTenant(slug);
  } catch (error) {
    console.error("Tenant favicon error:", error);
  }

  const logo = getTenantIconImageUrl(tenant?.logo || "", size.width);

  const primaryColor = tenant?.primaryColor || "#111827";

  const businessName = tenant?.name || slug || "I";

  const fallbackLetter = businessName.charAt(0).toUpperCase();

  return new ImageResponse(
    /* Square and full-bleed: iOS and Android round it themselves. */
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backgroundColor: primaryColor,
      }}
    >
      {logo ? (
        <img
          src={logo}
          alt=""
          width="180"
          height="180"
          style={{
            /* Edge to edge: iOS rounds the corners itself, so no border is left. */
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <span
          style={{
            color: getReadableColor(primaryColor),
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: 96,
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: "-2px",
          }}
        >
          {fallbackLetter}
        </span>
      )}
    </div>,
    {
      ...size,
    },
  );
}

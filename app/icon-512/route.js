import { ImageResponse } from "next/og";
import { headers } from "next/headers";

import { getPublicTenant } from "@/lib/storefront/storefront-data";
import { getTenantIconImageUrl } from "@/lib/business/tenant-icon-image";

/*
 * The tile behind the fallback letter is the tenant brand colour, which can
 * be white or black. Pick the letter colour from the tile so the glyph never
 * disappears. Mirrors getReadableColor in lib/utils (kept local so this route
 * does not pull the client-side helpers into the OG renderer).
 */
function readableOn(color) {
  const hex = String(color || "").replace("#", "");

  if (hex.length !== 6) return "#ffffff";

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  const brightness = (r * 299 + g * 587 + b * 114) / 1000;

  return brightness < 150 ? "#ffffff" : "#0f172a";
}

export async function GET() {
  const requestHeaders = await headers();

  const host = requestHeaders.get("host") || "";
  const protocol = requestHeaders.get("x-forwarded-proto") || "https";

  const hostname = host.split(":")[0];

  let tenant = null;

  if (hostname.endsWith(".indocia.in") && hostname !== "www.indocia.in") {
    const slug = hostname.replace(".indocia.in", "");

    try {
      /* Direct read: iOS drops a slow touch icon for a page screenshot. */
      tenant = await getPublicTenant(slug);
    } catch (error) {
      console.error("Tenant 512 icon error:", error);
    }
  }

  const logo = getTenantIconImageUrl(tenant?.logo || "", 512);

  const primaryColor = tenant?.primaryColor || "#111827";

  const businessName = tenant?.name || "Indocia";

  const fallbackLetter = businessName.charAt(0).toUpperCase();

  return new ImageResponse(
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
      {/* Square and full-bleed: iOS and Android round it themselves. */}
      {logo ? (
        <img
          src={logo}
          width="512"
          height="512"
          alt=""
          style={{
            /* Edge to edge: iOS rounds the corners itself, so no border is left. */
            width: "100%",
            height: "100%",
            objectFit: "contain",
          }}
        />
      ) : (
        <span
          style={{
            color: readableOn(primaryColor),
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: 280,
            fontWeight: 900,
            lineHeight: 1,
            letterSpacing: "-10px",
          }}
        >
          {fallbackLetter}
        </span>
      )}
    </div>,
    {
      width: 512,
      height: 512,
      headers: {
        "Cache-Control": "public, max-age=3600",
      },
    },
  );
}

import { headers } from "next/headers";

import { getPublicTenant } from "@/lib/storefront/storefront-data";
import { tenantIconResponse } from "@/lib/storefront/tenant-icon-response";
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

export async function GET(request) {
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
      console.error("Tenant icon error:", error);
    }
  }

  const logo = getTenantIconImageUrl(tenant?.logo || "", 180);
  const primaryColor = tenant?.primaryColor || "#111827";

  const businessName = tenant?.name || "Indocia";

  const fallbackLetter = businessName.charAt(0).toUpperCase();

  return tenantIconResponse({
    logo,
    primaryColor,
    letter: fallbackLetter,
    textColor: readableOn(primaryColor),
    fit: "contain",
    rounded: new URL(request.url).searchParams.get("shape") === "round",
  });
}

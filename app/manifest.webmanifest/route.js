import { headers } from "next/headers";

import brandTheme from "@/lib/storefront/brand-theme";

export async function GET(request) {
  const isSite = request.nextUrl.searchParams.get("variant") === "site";
  const chromeColor = isSite
    ? brandTheme.siteHeaderBackground
    : brandTheme.headerBackground;

  const requestHeaders = await headers();

  const host = requestHeaders.get("host") || "";
  const protocol = requestHeaders.get("x-forwarded-proto") || "https";

  const hostname = host.split(":")[0];

  let tenant = null;
  let slug = null;

  if (hostname.endsWith(".indocia.in") && hostname !== "www.indocia.in") {
    slug = hostname.replace(".indocia.in", "");
  }

  try {
    if (slug) {
      const response = await fetch(
        `${protocol}://${host}/api/tenant/${encodeURIComponent(slug)}`,
        {
          cache: "no-store",
        },
      );

      if (response.ok) {
        const data = await response.json();
        tenant = data?.tenant || null;
      }
    }
  } catch (error) {
    console.error("PWA manifest error:", error);
  }

  const businessName = tenant?.name || "Indocia";

  const description = tenant?.tagline || "Your business, online in 60 seconds.";

  const isTenantSubdomain = Boolean(slug);

  const iconVersion = "v=20260918";
  const icon192 = isTenantSubdomain
    ? `/icon-192?${iconVersion}`
    : `/indocia-icon-192.png?${iconVersion}`;

  const icon512 = isTenantSubdomain
    ? `/icon-512?${iconVersion}`
    : `/indocia-icon-512.png?${iconVersion}`;

  return new Response(
    JSON.stringify({
      name: businessName,
      short_name: businessName,
      description,

      start_url: "/",
      scope: "/",

      display: "standalone",
      orientation: "portrait",

      background_color: chromeColor,
      theme_color: chromeColor,

      icons: [
        {
          src: icon192,
          sizes: "192x192",
          type: "image/png",
          purpose: "any maskable",
        },
        {
          src: icon512,
          sizes: "512x512",
          type: "image/png",
          purpose: "any maskable",
        },
      ],
    }),
    {
      headers: {
        "Content-Type": "application/manifest+json",
        "Cache-Control": "no-store",
      },
    },
  );
}

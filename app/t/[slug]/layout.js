import { headers } from "next/headers";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const iconVersion = "v=20260918";
  let icon = `/t/${encodeURIComponent(slug)}/icon?${iconVersion}`;

  try {
    const requestHeaders = await headers();
    const host = requestHeaders.get("host");
    const protocol = requestHeaders.get("x-forwarded-proto") || "http";

    if (!host) throw new Error("Unable to determine request host");

    const response = await fetch(
      `${protocol}://${host}/api/tenant/${encodeURIComponent(slug)}`,
      { cache: "no-store" },
    );

    if (!response.ok) throw new Error("Unable to load tenant metadata");

    const data = await response.json();
    const tenant = data?.tenant;
    const businessName = tenant?.name || "Indocia";
    const tagline = tenant?.tagline || `Made with love`;
    const isPaidPlan = tenant?.isPaidPlan === true;
    const hostname = host.split(":")[0];
    const isTenantSubdomain =
      hostname.endsWith(".indocia.in") && hostname !== "www.indocia.in";
    icon = isTenantSubdomain
      ? `/icon?${iconVersion}`
      : `/t/${encodeURIComponent(slug)}/icon?${iconVersion}`;

    return {
      title: isPaidPlan
        ? `${businessName} - ${tagline}`
        : `${businessName} - Indocia`,
      description: tagline,
      icons: {
        icon,
        shortcut: icon,
        apple: icon,
      },
      manifest: "/manifest.webmanifest",
      themeColor: tenant?.primaryColor || "#111827",
    };
  } catch (error) {
    console.error("Tenant metadata error:", error);

    return {
      title: `Indocia`,
      description: `Your shop, online in 60 seconds.`,
      icons: {
        icon,
        shortcut: icon,
        apple: icon,
      },
      manifest: "/manifest.webmanifest",
      themeColor: "#111827",
    };
  }
}

export default function TenantLayout({ children }) {
  return children;
}

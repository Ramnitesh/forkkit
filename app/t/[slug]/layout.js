import { headers } from "next/headers";

export async function generateMetadata({ params }) {
  const { slug } = await params;

  const fallbackName = slug
    ? slug.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())
    : "Indocia";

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
    const businessName = tenant?.name || fallbackName;
    const tagline =
      tenant?.tagline || `${businessName} - Your shop, online in 60 seconds.`;
    const isPaidPlan = tenant?.isPaidPlan === true;

    return {
      title: isPaidPlan ? businessName : `${businessName} - Indocia`,
      description: tagline,
    };
  } catch (error) {
    console.error("Tenant metadata error:", error);

    return {
      title: `${fallbackName} - Indocia`,
      description: `${fallbackName} - Your shop, online in 60 seconds.`,
    };
  }
}

export default function TenantLayout({ children }) {
  return children;
}

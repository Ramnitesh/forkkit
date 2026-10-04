import { cache } from "react";
import { headers } from "next/headers";

import ReferralCapture from "@/components/slug/referral-capture";
import { TenantThemeProvider } from "@/components/slug/tenant-theme-provider";

const iconVersion = "v=20260918";
const ROOT_DOMAIN = "indocia.in";

/* =========================================================
   TENANT FETCH
========================================================= */

const getTenant = cache(async (slug, host, protocol) => {
  if (!host) {
    throw new Error("Unable to determine request host");
  }

  const response = await fetch(
    `${protocol}://${host}/api/tenant/${encodeURIComponent(slug)}`,
    {
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load tenant metadata");
  }

  const data = await response.json();

  return data?.tenant || null;
});

/* =========================================================
   HELPERS
========================================================= */

function getBusinessType(template) {
  switch (String(template || "").toLowerCase()) {
    case "restaurant":
      return "Restaurant";

    case "bakery":
    case "cafe":
      return "Bakery";

    case "home_baker":
    case "cloud_kitchen":
    case "cloud_kitchen":
      return "CloudKitchen";

    case "salon":
    case "spa":
      return "BeautySalon";

    // case "boutique":
    //   return "ClothingStore";

    default:
      return "LocalBusiness";
  }
}

function cleanUrl(value) {
  if (!value) return undefined;

  try {
    return new URL(value).toString();
  } catch {
    return undefined;
  }
}

function getOpeningHours(businessHours) {
  if (!businessHours || typeof businessHours !== "object") {
    return undefined;
  }

  const dayMap = {
    monday: "Monday",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday",
  };

  const specifications = [];

  for (const [key, day] of Object.entries(dayMap)) {
    const hours = businessHours[key];

    if (!hours || typeof hours !== "object") {
      continue;
    }

    /*
     * Support the different formats that may exist
     * in the business-hours data.
     */
    const open = hours.open || hours.opening || hours.start;

    const close = hours.close || hours.closing || hours.end;

    if (!open || !close) {
      continue;
    }

    specifications.push({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: day,
      opens: open,
      closes: close,
    });
  }

  return specifications.length > 0 ? specifications : undefined;
}

function getSameAs(socialLinks) {
  if (!socialLinks || typeof socialLinks !== "object") {
    return undefined;
  }

  const links = [];

  for (const value of Object.values(socialLinks)) {
    const url = cleanUrl(value);

    if (url) {
      links.push(url);
    }
  }

  return links.length > 0 ? links : undefined;
}

/* =========================================================
   JSON-LD
========================================================= */

function buildStructuredData(tenant, canonicalUrl) {
  if (!tenant?.name) {
    return null;
  }

  const businessType = getBusinessType(tenant.template);

  const logo = cleanUrl(tenant.logo);
  const banner = cleanUrl(tenant.banner);

  const openingHours = getOpeningHours(tenant.businessHours);

  const sameAs = getSameAs(tenant.socialLinks);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": businessType,

    name: tenant.name,

    ...(tenant.tagline
      ? {
          description: tenant.tagline,
        }
      : {}),

    ...(canonicalUrl
      ? {
          url: canonicalUrl,
        }
      : {}),

    ...(logo
      ? {
          logo,
        }
      : {}),

    ...(banner || logo
      ? {
          image: banner || logo,
        }
      : {}),

    ...(tenant.phone
      ? {
          telephone: tenant.phone,
        }
      : {}),

    ...(tenant.email
      ? {
          email: tenant.email,
        }
      : {}),

    ...(tenant.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: tenant.address,
          },
        }
      : {}),

    ...(openingHours
      ? {
          openingHoursSpecification: openingHours,
        }
      : {}),

    ...(sameAs
      ? {
          sameAs,
        }
      : {}),
  };

  return structuredData;
}

/* =========================================================
   METADATA
========================================================= */

export async function generateMetadata({ params }) {
  const { slug } = await params;

  let icon = `/t/${encodeURIComponent(slug)}/icon?${iconVersion}`;

  try {
    const requestHeaders = await headers();

    const host = requestHeaders.get("host");

    const protocol = requestHeaders.get("x-forwarded-proto") || "https";

    if (!host) {
      throw new Error("Unable to determine request host");
    }

    const tenant = await getTenant(slug, host, protocol);

    if (!tenant) {
      throw new Error("Unable to load tenant metadata");
    }

    const businessName = tenant.name || "Indocia";

    const tagline = tenant.tagline || "Made with love";

    const seoTitle = tenant.seoTitle?.trim() || null;

    const seoDescription = tenant.seoDesc?.trim() || tagline;

    const isPaidPlan = tenant.isPaidPlan === true;

    const hostname = host.split(":")[0].toLowerCase();

    const isTenantSubdomain =
      hostname.endsWith(`.${ROOT_DOMAIN}`) && hostname !== `www.${ROOT_DOMAIN}`;

    icon = isTenantSubdomain
      ? `/icon?${iconVersion}`
      : `/t/${encodeURIComponent(slug)}/icon?${iconVersion}`;

    const canonicalUrl = `https://${slug}.${ROOT_DOMAIN}`;

    const title =
      seoTitle ||
      (isPaidPlan
        ? `${businessName} - ${tagline}`
        : `${businessName} - Indocia`);

    return {
      title,

      description: seoDescription,

      alternates: {
        canonical: canonicalUrl,
      },

      icons: {
        icon,
        shortcut: icon,
        apple: icon,
      },

      manifest: "/manifest.webmanifest",

      themeColor: tenant.primaryColor || "#111827",

      openGraph: {
        title,
        description: seoDescription,
        url: canonicalUrl,
        siteName: businessName,
        type: "website",

        ...(tenant.banner
          ? {
              images: [
                {
                  url: tenant.banner,
                  alt: businessName,
                },
              ],
            }
          : tenant.logo
            ? {
                images: [
                  {
                    url: tenant.logo,
                    alt: businessName,
                  },
                ],
              }
            : {}),
      },

      twitter: {
        card: "summary_large_image",
        title,
        description: seoDescription,

        ...(tenant.banner
          ? {
              images: [tenant.banner],
            }
          : tenant.logo
            ? {
                images: [tenant.logo],
              }
            : {}),
      },

      robots: {
        index: true,
        follow: true,
      },
    };
  } catch (error) {
    console.error("Tenant metadata error:", error);

    return {
      title: "Indocia",

      description: "Your business, online in 60 seconds.",

      robots: {
        index: false,
        follow: false,
      },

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

/* =========================================================
   TENANT LAYOUT
========================================================= */

export default async function TenantLayout({ children, params }) {
  const { slug } = await params;

  let tenant = null;
  let canonicalUrl = `https://${slug}.${ROOT_DOMAIN}`;

  try {
    const requestHeaders = await headers();

    const host = requestHeaders.get("host");

    const protocol = requestHeaders.get("x-forwarded-proto") || "https";

    if (host) {
      tenant = await getTenant(slug, host, protocol);
    }
  } catch (error) {
    console.error("Tenant structured data error:", error);
  }

  const structuredData = buildStructuredData(tenant, canonicalUrl);

  return (
    <>
      {/* Picks up ?ref=CODE from a shared referral link. Renders nothing. */}
      <ReferralCapture slug={slug} />

      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData),
          }}
        />
      )}

      {/*
        Brand colours for the whole tenant subtree, keyed off the slug that
        was just resolved above. Handing the fields down as props keeps
        `children` server-rendered -- only the provider itself is client.
      */}
      <TenantThemeProvider
        primary={tenant?.primaryColor}
        accent={tenant?.accentColor}
        tint={tenant?.bgTint}
        template={tenant?.template}
      >
        {children}
      </TenantThemeProvider>
    </>
  );
}

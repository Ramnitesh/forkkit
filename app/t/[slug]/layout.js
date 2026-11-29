import { cache } from "react";
import { headers } from "next/headers";

import CouponCapture from "@/components/slug/coupon-capture";
import StorefrontVisitTracker from "@/components/slug/storefront-visit-tracker";
import StorefrontChrome from "@/components/slug/common/storefront-chrome";
import { StorefrontSessionProvider } from "@/components/slug/common/storefront-session-provider";
import { TenantThemeProvider } from "@/components/slug/tenant-theme-provider";
import VisitorTracker from "@/components/analytics/VisitorTracker";
import brandTheme from "@/lib/brand-theme";
import { BOOKINGS_KEY, PREMIUM_STOREFRONT_KEY } from "@/lib/modules";

const iconVersion = "v=20260918";
const ROOT_DOMAIN = "indocia.in";

/* =========================================================
   TENANT FETCH
========================================================= */

const getTenant = cache(async (slug, host, protocol) => {
  if (!host) {
    return null;
  }

  try {
    const response = await fetch(
      `${protocol}://${host}/api/tenant/${encodeURIComponent(slug)}`,
      {
        cache: "no-store",
      },
    );

    /*
     * A non-OK response is an expected storefront state, not a failure:
     * 404 is a store that does not exist and 403 is one the platform has
     * suspended. The page renders its own "Store not found" / "Temporarily
     * unavailable" screen for both, so metadata and structured data must
     * degrade to their generic defaults rather than turning this ordinary
     * case into a console error.
     */
    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    return data?.tenant || null;
  } catch {
    /* Unreachable store API (DNS, refused connection, bad JSON). Also a
       non-event for a storefront shell that has its own unavailable state. */
    return null;
  }
});

/*
 * Metadata for a store we cannot describe - an unknown slug, a suspended
 * store, or a store API that is momentarily unreachable. Generic and
 * noindex, which is what a page that renders its own "Store not found" /
 * "Temporarily unavailable" screen should advertise.
 */
function fallbackMetadata(slug) {
  const icon = `/t/${encodeURIComponent(slug)}/icon?${iconVersion}`;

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
  };
}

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

  return {
    "@context": "https://schema.org",
    "@graph": [
      structuredData,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Indocia",
            item: `https://${ROOT_DOMAIN}`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: tenant.name,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };
}

/* =========================================================
   METADATA
========================================================= */

export function generateViewport() {
  return {
    themeColor: brandTheme.headerBackground,
    colorScheme: "light",
  };
}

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
      /*
       * Unknown or suspended store. The page renders its own unavailable
       * screen; metadata stays generic instead of logging an error for what
       * is an ordinary storefront state.
       */
      return fallbackMetadata(slug);
    }

    const businessName = tenant.name || "Indocia";

    const tagline = tenant.tagline || "Made with love";

    const seoTitle = tenant.seoTitle?.trim() || null;

    const seoDescription = tenant.seoDesc?.trim() || tagline;

    const hostname = host.split(":")[0].toLowerCase();

    const isTenantSubdomain =
      hostname.endsWith(`.${ROOT_DOMAIN}`) && hostname !== `www.${ROOT_DOMAIN}`;

    icon = isTenantSubdomain
      ? `/icon?${iconVersion}`
      : `/t/${encodeURIComponent(slug)}/icon?${iconVersion}`;

    const canonicalUrl = `https://${slug}.${ROOT_DOMAIN}`;

    const title = seoTitle
      ? /indocia/i.test(seoTitle)
        ? seoTitle
        : `${seoTitle} | Indocia`
      : `${businessName} - ${tagline} | Indocia`;

    const keywords = [
      businessName,
      tagline,
      typeof tenant.industry === "string" ? tenant.industry : null,
      "Indocia",
    ].filter(Boolean);

    return {
      title,

      description: seoDescription,

      keywords,

      alternates: {
        canonical: canonicalUrl,
      },

      icons: {
        icon,
        shortcut: icon,
        apple: icon,
      },

      manifest: "/manifest.webmanifest",

      openGraph: {
        title,
        description: seoDescription,
        url: canonicalUrl,
        siteName: `${businessName} | Indocia`,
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
    /*
     * Only reached for genuinely unexpected failures now - a missing tenant
     * returns early above. Keep the log, because this one is not routine.
     */
    console.error("Tenant metadata error:", error);

    return fallbackMetadata(slug);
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
      {/* Picks up ?ref=CODE from a shared coupon link. Renders nothing. */}
      <CouponCapture slug={slug} />

      {/* Best-effort storefront page-view beacon. Renders nothing. */}
      <StorefrontVisitTracker slug={slug} />

      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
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
        industry={tenant?.industry}
        storefrontPro={
          tenant?.enabledModules?.includes(PREMIUM_STOREFRONT_KEY) ||
          tenant?.storefrontPro === true
        }
        bookingsEnabled={
          tenant?.enabledModules?.includes(BOOKINGS_KEY) === true
        }
      >
        {/*
          One session, one set of controls, one place a guest is asked to
          verify a number -- for every tenant page rather than for the
          storefront alone. All three are client components with no rendered
          output of their own until they are used, so nothing here delays the
          page.
        */}
        <StorefrontSessionProvider slug={slug}>
          {/*
            The shell's own fields - name for the header and More sheet, logo
            for the header, and the contact details the More sheet offers as
            actions. Passed as plain props so the whole subtree stays
            server-rendered; only the chrome itself is client.
          */}
          <StorefrontChrome
            slug={slug}
            store={
              tenant
                ? {
                    name: tenant.name,
                    logo: tenant.logo,
                    phone: tenant.phone,
                    enabledModules: tenant.enabledModules,
                    whatsappNumber: tenant.whatsappNumber,
                    address: tenant.address,
                    businessHours: tenant.businessHours,
                  }
                : null
            }
          />

          {children}
        </StorefrontSessionProvider>
      </TenantThemeProvider>
    </>
  );
}

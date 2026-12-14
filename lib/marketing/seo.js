import { INDUSTRIES, getIndustry } from "@/lib/business/industries";
import { getIndustryLanding } from "@/lib/marketing/industry-landing-data";

export const ROOT_DOMAIN = "https://indocia.in";
export const SITE_NAME = "Indocia";
export const TWITTER_HANDLE = "@indocia_in";

export const SOCIAL_URLS = [
  "https://instagram.com/indocia.in",
  "https://facebook.com/indocia",
  "https://linkedin.com/company/indocia",
];

export function absoluteUrl(path = "/") {
  if (!path || path === "/") return ROOT_DOMAIN;
  return `${ROOT_DOMAIN}${path.startsWith("/") ? path : `/${path}`}`;
}

/*
 * Query-string-free social preview image. Strips emoji and trims long
 * titles so the generated card stays readable.
 */
export function ogImageUrl(title) {
  const clean = String(title || SITE_NAME)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70);

  return `${ROOT_DOMAIN}/og?title=${encodeURIComponent(clean)}`;
}

/*
 * Shared metadata object for every public marketing page.
 */
export function pageMetadata({
  title,
  description,
  path = "/",
  type = "website",
  keywords,
  robots,
}) {
  const url = absoluteUrl(path);
  const image = ogImageUrl(title);

  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    ...(robots ? { robots } : {}),
    alternates: {
      canonical: url,
    },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: "en_IN",
      type,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      site: TWITTER_HANDLE,
      title,
      description,
      images: [image],
    },
  };
}

/*
 * JSON-LD builders.
 */

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: ROOT_DOMAIN,
    logo: `${ROOT_DOMAIN}/indocia.webp`,
    description:
      "Indocia helps local businesses in India launch websites and take orders and bookings through WhatsApp.",
    sameAs: SOCIAL_URLS,
    address: {
      "@type": "PostalAddress",
      addressCountry: "IN",
    },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: ROOT_DOMAIN,
    inLanguage: "en-IN",
    publisher: organizationJsonLd(),
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${ROOT_DOMAIN}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function faqJsonLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

export function serviceJsonLd({ title, description, path, areaServed }) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    serviceType: title,
    name: title,
    description,
    url: absoluteUrl(path),
    provider: organizationJsonLd(),
    ...(areaServed
      ? {
          areaServed: {
            "@type": "City",
            name: areaServed,
          },
        }
      : {}),
  };
}

export function blogPostJsonLd(post) {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
    inLanguage: "en-IN",
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: ROOT_DOMAIN,
    },
    publisher: organizationJsonLd(),
    mainEntityOfPage: absoluteUrl(`/blog/${post.slug}`),
  };
}

/*
 * JSON-LD bundle for an industry hub page: breadcrumbs + FAQ.
 */
export function industryJsonLd(slug) {
  const industry = getIndustry(slug);
  if (!industry) return null;

  const { faq } = getIndustryLanding(slug) || {};
  const graph = [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: industry.label, path: `/${industry.slug}` },
    ]),
  ];

  if (faq?.items?.length) graph.push(faqJsonLd(faq.items));

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

/*
 * Visible breadcrumb trail rendered on marketing pages.
 */
export function breadcrumbTrail(slug) {
  const industry = getIndustry(slug);
  if (!industry) return null;

  return [
    { name: "Home", href: "/" },
    { name: industry.label, href: `/${industry.slug}` },
  ];
}

/*
 * Static marketing paths - used by the sitemap. Tenant URLs are added
 * dynamically on top of this list.
 */
export function staticMarketingPaths() {
  const paths = [
    { path: "/", priority: 1, changeFrequency: "weekly" },
    { path: "/industries", priority: 0.9, changeFrequency: "monthly" },
    { path: "/features", priority: 0.8, changeFrequency: "monthly" },
    { path: "/pricing", priority: 0.9, changeFrequency: "weekly" },
    { path: "/website-builder", priority: 0.8, changeFrequency: "monthly" },
    { path: "/whatsapp-ordering", priority: 0.8, changeFrequency: "monthly" },
    { path: "/online-booking", priority: 0.8, changeFrequency: "monthly" },
    { path: "/order-management", priority: 0.7, changeFrequency: "monthly" },
    { path: "/loyalty-wallet", priority: 0.7, changeFrequency: "monthly" },
    { path: "/membership", priority: 0.7, changeFrequency: "monthly" },
    { path: "/referrals", priority: 0.7, changeFrequency: "monthly" },
    { path: "/multi-outlet", priority: 0.7, changeFrequency: "monthly" },
    { path: "/blog", priority: 0.8, changeFrequency: "weekly" },
    { path: "/stores", priority: 0.8, changeFrequency: "weekly" },
    { path: "/products", priority: 0.8, changeFrequency: "weekly" },
    { path: "/legal/about", priority: 0.5, changeFrequency: "yearly" },
    { path: "/legal/contact", priority: 0.5, changeFrequency: "yearly" },
    { path: "/legal/privacy", priority: 0.3, changeFrequency: "yearly" },
    { path: "/legal/terms", priority: 0.3, changeFrequency: "yearly" },
    {
      path: "/legal/refund-policy",
      priority: 0.3,
      changeFrequency: "yearly",
    },
  ];

  return paths;
}

export function industryPathList() {
  return INDUSTRIES.map((industry) => ({
    path: `/${industry.slug}`,
    priority: 0.9,
    changeFrequency: "monthly",
  }));
}

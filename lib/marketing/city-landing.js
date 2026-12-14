import {
  getIndustryLanding,
  getIndustryNoun,
  getIndustryMode,
} from "@/lib/marketing/industry-landing-data";
import { getIndustry, relatedIndustryLinks } from "@/lib/business/industries";
import { CITIES, getCity } from "@/lib/marketing/cities";
import {
  pageMetadata,
  breadcrumbJsonLd,
  faqJsonLd,
  serviceJsonLd,
} from "@/lib/marketing/seo";

function titleCase(value) {
  return String(value)
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function modeKeyword(mode, industrySlug) {
  if (mode === "booking") {
    return industrySlug === "hotel"
      ? "Direct Room Bookings"
      : "Appointment Bookings";
  }
  if (mode === "enquiry") return "Online Catalogue";
  return "WhatsApp Ordering";
}

export function cityTitle(industrySlug, citySlug) {
  const industry = getIndustry(industrySlug);
  const city = getCity(citySlug);
  const noun = titleCase(getIndustryNoun(industrySlug));
  const mode = getIndustryMode(industrySlug);

  return `${noun} Website in ${city.name} - ${modeKeyword(mode, industrySlug)} | Indocia`;
}

export function cityDescription(industrySlug, citySlug) {
  const city = getCity(citySlug);
  const noun = getIndustryNoun(industrySlug);
  const mode = getIndustryMode(industrySlug);

  const action =
    mode === "booking"
      ? "let customers book online"
      : mode === "enquiry"
        ? "let customers enquire from your catalogue"
        : "take orders online";

  return `Create a ${noun} website in ${city.name}. Show products, prices and services, ${action}, and receive every request on WhatsApp. Free forever plan from Indocia.`;
}

function cityFaq(noun, city) {
  return {
    title: `Frequently asked questions`,
    items: [
      {
        q: `How do I create a ${noun} website in ${city.name}?`,
        a: `Sign up on Indocia, pick your business type, add your products or services with photos and prices, and share your link. The whole setup takes about a minute - and the free plan needs no credit card.`,
      },
      {
        q: `Will customers in ${city.name} be able to order or book online?`,
        a: `Yes. Your storefront works on any phone browser. Customers choose what they want, pick delivery, pickup or a time slot, and the request arrives on your WhatsApp ready to confirm.`,
      },
      {
        q: `Is it free to list my ${noun} in ${city.name}?`,
        a: `The free forever plan covers your storefront, catalogue or service list and WhatsApp orders or bookings. Paid plans add extras like multiple outlets, staff logins and loyalty tools.`,
      },
      {
        q: `Can I serve customers across ${city.name}?`,
        a: `Yes - set your delivery, pickup or service-area options and customers in ${city.name} choose what works for them. You confirm the final details on WhatsApp.`,
      },
    ],
  };
}

function cityLinks(industrySlug, citySlug) {
  const otherCities = CITIES.filter((city) => city.slug !== citySlug)
    .slice(0, 4)
    .map((city) => ({
      href: `/${industrySlug}/${city.slug}`,
      label: `${titleCase(getIndustryNoun(industrySlug))} in ${city.name}`,
      icon: "📍",
    }));

  const industries = relatedIndustryLinks(industrySlug, 3);

  return [...otherCities, ...industries];
}

/*
 * Full landing-page config for /<industry>/<city>.
 */
export function buildCityConfig(industrySlug, citySlug) {
  const industry = getIndustry(industrySlug);
  const city = getCity(citySlug);

  if (!industry || !industry.cities || !city) return null;

  const hub = getIndustryLanding(industrySlug);
  const noun = getIndustryNoun(industrySlug);
  const [areaA, areaB] = city.areas;

  return {
    ...hub,
    badge: `${industry.label} in ${city.name}`,
    titleAccent: `Online in ${city.name}.`,
    description: cityDescription(industrySlug, citySlug),
    intro: {
      heading: `${industry.label} in ${city.name}`,
      paragraphs: [
        `Running a ${noun} in ${city.name}? Customers search online before they visit, order or book. Indocia gives you a fast, mobile-friendly storefront with your products or services, prices and ordering options - ready to share on WhatsApp, Instagram and Google.`,
        `Whether you serve customers in ${areaA}, ${areaB} or across ${city.name}, every request arrives on your WhatsApp with the details already filled in, so you can confirm and get back to work.`,
      ],
    },
    faq: cityFaq(noun, city),
    breadcrumbs: [
      { name: "Home", href: "/" },
      { name: industry.label, href: `/${industry.slug}` },
      { name: `${industry.label} in ${city.name}`, href: null },
    ],
    related: {
      title: `${industry.label} in more cities`,
      links: cityLinks(industrySlug, citySlug),
    },
  };
}

export function cityMetadata(industrySlug, citySlug) {
  return pageMetadata({
    title: cityTitle(industrySlug, citySlug),
    description: cityDescription(industrySlug, citySlug),
    path: `/${industrySlug}/${citySlug}`,
  });
}

export function cityJsonLd(industrySlug, citySlug) {
  const industry = getIndustry(industrySlug);
  const city = getCity(citySlug);
  const noun = getIndustryNoun(industrySlug);

  const graph = [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: industry.label, path: `/${industry.slug}` },
      {
        name: `${industry.label} in ${city.name}`,
        path: `/${industry.slug}/${city.slug}`,
      },
    ]),
    faqJsonLd(cityFaq(noun, city).items),
    serviceJsonLd({
      title: `${titleCase(noun)} website in ${city.name}`,
      description: cityDescription(industrySlug, citySlug),
      path: `/${industry.slug}/${city.slug}`,
      areaServed: city.name,
    }),
  ];

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

/*
 * generateStaticParams helper for /<industry>/[city] pages.
 */
export function cityParams() {
  return CITIES.map((city) => ({ city: city.slug }));
}

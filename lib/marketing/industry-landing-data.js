import { getIndustry, relatedIndustryLinks } from "@/lib/business/industries";
import {
  getIndustryMode,
  getIndustryNoun,
  defaultFaq,
} from "@/lib/marketing/industry-landing-build";
import { FEATURED_PAGES } from "@/lib/marketing/industry-landing-featured";
import { BAKERY_STAY_PAGES } from "@/lib/marketing/industry-landing-bakery-stays";
import { FOOD_PAGES } from "@/lib/marketing/industry-landing-food";
import { RETAIL_PAGES } from "@/lib/marketing/industry-landing-retail";
import { SERVICE_PAGES } from "@/lib/marketing/industry-landing-services";

export {
  INDUSTRY_NOUNS,
  getIndustryMode,
  getIndustryNoun,
  defaultFaq,
} from "@/lib/marketing/industry-landing-build";

/*
 * Single source of truth for marketing pages.
 *
 * Add/edit an industry here instead of duplicating the landing-page UI.
 */
export const industryLandingPages = {
  ...FEATURED_PAGES,
  ...BAKERY_STAY_PAGES,
  ...FOOD_PAGES,
  ...RETAIL_PAGES,
  ...SERVICE_PAGES,
};

export function getIndustryLanding(slug) {
  const config = industryLandingPages[slug];

  if (!config) return industryLandingPages.home;
  if (slug === "home") return config;

  const meta = getIndustry(slug);
  if (!meta) return config;

  const noun = getIndustryNoun(slug);

  return {
    ...config,
    seoTitle: meta.seoTitle,
    seoDescription: meta.seoDescription,
    intro:
      config.intro || {
        heading: `Your ${noun}, online in 60 seconds`,
        paragraphs: [meta.intro],
      },
    faq: config.faq || defaultFaq(noun, getIndustryMode(slug)),
    breadcrumbs: [
      { name: "Home", href: "/" },
      { name: meta.label, href: `/${meta.slug}` },
    ],
    related: {
      title: "Explore more businesses",
      links: relatedIndustryLinks(slug),
    },
  };
}

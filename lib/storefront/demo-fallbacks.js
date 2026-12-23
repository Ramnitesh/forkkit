/*
 * Demo storefronts for the "See it in action" section.
 *
 * Single source of truth for which demo stores exist and which ones each
 * landing page is allowed to show:
 *
 *   - Home shows every demo in ALL_DEMO_SLUGS.
 *   - Bakery / cafe / restaurant / salon / retail / hotel pages show only demos
 *     of their own category (STRICT_BY_INDUSTRY) - never a salon on the bakery
 *     page.
 *   - Every other industry keeps MIXED_ORDER (there is no curated demo for
 *     those categories yet).
 *
 * /api/public/demo-tenants resolves the same lists against the database, and
 * getDemoFallbacks fills in whatever the database could not return, so the
 * section renders during SSR and never ends up empty.
 */

import { SHOWCASE_DEMOS, img } from "../seed/seed-showcase-data.js";

const SHOWCASE_TENANTS = Object.fromEntries(
  SHOWCASE_DEMOS.map((demo) => [
    demo.slug,
    {
      slug: demo.slug,
      name: demo.name,
      tagline: demo.tagline,
      banner: img(demo.banner, 600),
    },
  ]),
);

const showcaseSlugs = (industry) =>
  SHOWCASE_DEMOS.filter((demo) => demo.industry === industry).map((demo) => demo.slug);

export const DEMO_TENANTS = {
  ...SHOWCASE_TENANTS,
  royalbakery: {
    slug: "royalbakery",
    name: "Royal Bakery",
    tagline: "Handcrafted cakes & pastries",
    banner:
      "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=600&q=80",
  },
  sunrisecafe: {
    slug: "sunrisecafe",
    name: "Sunrise Cafe",
    tagline: "Coffee, meals & more",
    banner:
      "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=600&q=80",
  },
  classic: {
    slug: "classic",
    name: "Classic Salon",
    tagline: "Walk-ins & bookings made easy",
    banner:
      "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=600&q=80",
  },
  modernmart: {
    slug: "modernmart",
    name: "ModernMart",
    tagline: "Everyday essentials, curated with care",
    banner:
      "https://images.unsplash.com/photo-1501127122-f385ca6ddd9d?w=600&q=80",
  },
  grandstay: {
    slug: "grandstay",
    name: "GrandStay",
    tagline: "Comfortable stays in the heart of the city",
    banner:
      "https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=600&q=80",
  },
};

export const ALL_DEMO_SLUGS = [
  "royalbakery",
  "whatacut",
  "sunrisecafe",
  "rootzunisexsalon",
  "classic",
  "modernmart",
  "grandstay",
  ...SHOWCASE_DEMOS.map((demo) => demo.slug),
];

const STRICT_BY_INDUSTRY = {
  bakery: ["royalbakery"],
  cafe: ["sunrisecafe"],
  restaurant: ["sunrisecafe"],
  salon: ["whatacut", "rootzunisexsalon", "classic"],
  // Retail & Lifestyle storefronts.
  florist: ["modernmart"],
  boutique: ["modernmart"],
  "local-shop": ["modernmart"],
  "gift-shop": ["modernmart"],
  "home-decor": ["modernmart"],
  stationery: ["modernmart"],
  // Spaces & Accommodation.
  hotel: ["grandstay"],
  "guest-house": ["grandstay"],
  // Industries with no real storefront of their own use a seeded showcase demo.
  ...Object.fromEntries(
    [...new Set(SHOWCASE_DEMOS.map((demo) => demo.industry))].map((industry) => [
      industry,
      showcaseSlugs(industry),
    ]),
  ),
};

const MIXED_ORDER = [
  "royalbakery",
  "whatacut",
  "sunrisecafe",
  "rootzunisexsalon",
];

export function getDemoSlugs(slug) {
  if (!slug || slug === "home" || slug === "general") return ALL_DEMO_SLUGS;
  return STRICT_BY_INDUSTRY[slug] || MIXED_ORDER;
}

export function getDemoFallbacks(slug) {
  return getDemoSlugs(slug)
    .map((key) => DEMO_TENANTS[key])
    .filter(Boolean);
}

/*
 * Demo storefronts for the "See it in action" section.
 *
 * Single source of truth for which demo stores exist and which ones each
 * landing page is allowed to show:
 *
 *   - Home shows every demo in ALL_DEMO_SLUGS.
 *   - Bakery / cafe / restaurant / salon pages show only demos of their own
 *     category (STRICT_BY_INDUSTRY) — never a salon on the bakery page.
 *   - Every other industry keeps MIXED_ORDER (there is no curated demo for
 *     those categories yet).
 *
 * /api/public/demo-tenants resolves the same lists against the database, and
 * getDemoFallbacks fills in whatever the database could not return, so the
 * section renders during SSR and never ends up empty.
 */

export const DEMO_TENANTS = {
  royalbakery: {
    slug: "royalbakery",
    name: "Royal Bakery",
    tagline: "Handcrafted cakes & pastries",
    banner:
      "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=600&q=80",
  },
  whatacut: {
    slug: "whatacut",
    name: "What a Cut",
    tagline: "Salon & grooming on WhatsApp",
    banner:
      "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=600&q=80",
  },
  sunrisecafe: {
    slug: "sunrisecafe",
    name: "Sunrise Cafe",
    tagline: "Coffee, meals & more",
    banner:
      "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=600&q=80",
  },
  rootzunisexsalon: {
    slug: "rootzunisexsalon",
    name: "Rootz Unisex Salon",
    tagline: "Hair & beauty appointments",
    banner:
      "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=600&q=80",
  },
  classic: {
    slug: "classic",
    name: "Classic Salon",
    tagline: "Walk-ins & bookings made easy",
    banner:
      "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=600&q=80",
  },
};

export const ALL_DEMO_SLUGS = [
  "royalbakery",
  "whatacut",
  "sunrisecafe",
  "rootzunisexsalon",
  "classic",
];

const STRICT_BY_INDUSTRY = {
  bakery: ["royalbakery"],
  cafe: ["sunrisecafe"],
  restaurant: ["sunrisecafe"],
  salon: ["whatacut", "rootzunisexsalon", "classic"],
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
  return getDemoSlugs(slug).map((key) => DEMO_TENANTS[key]).filter(Boolean);
}

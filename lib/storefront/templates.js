// Shared template registry (INR pricing)
import { INDUSTRIES, getIndustry } from "../business/industries.js";
import { FOOD_TEMPLATES } from "./templates-food.js";
import { RETAIL_TEMPLATES } from "./templates-retail.js";
import { LOCAL_TEMPLATES } from "./templates-local.js";
import { SPECIALTY_TEMPLATES } from "./templates-specialty.js";
import { PET_GROOMING_TEMPLATE, LAUNDRY_TEMPLATE, CLINIC_TEMPLATE } from "./templates-services.js";

export const TEMPLATES = {
  ...FOOD_TEMPLATES,
  ...RETAIL_TEMPLATES,
  ...LOCAL_TEMPLATES,
  ...SPECIALTY_TEMPLATES,
};

export const ALLOWED_TEMPLATES = [
  "restaurant",
  "cafe",
  "bakery",
  "salon",
  "spa",
  "tiffin",
  "cloud_kitchen",
  "fresh_market",
  "retail",
  "boutique",
  "hotel",
  "guest_house",
  "local_services",
  "gym",
  "florist",
  "ice_cream",
  "coworking",
  "stationery",
  "florist_shop",
  "pet_grooming",
  "clinic",
  "laundry",
];

/* Industries, signup and tenant rows spell it with an underscore. */
TEMPLATES.guest_house = TEMPLATES["guest-house"];
TEMPLATES.pet_grooming = PET_GROOMING_TEMPLATE;
TEMPLATES.laundry = LAUNDRY_TEMPLATE;
TEMPLATES.clinic = CLINIC_TEMPLATE;

export function buildStarter(template) {
  return TEMPLATES[template] || TEMPLATES.bakery;
}

// ---- industry <-> template mapping (for signup and storefront templating) ----

/** Map an industry slug to the best-matching template slug for signup defaults. */
export function getTemplateForIndustry(industrySlug) {
  const map = {
    // Food & Beverage
    bakery: "bakery",
    restaurant: "restaurant",
    cafe: "cafe",
    "tiffin-service": "tiffin",
    "cloud-kitchen": "cloud_kitchen",
    "ice-cream": "ice_cream",
    // Retail & Lifestyle
    florist: "florist",
    boutique: "boutique",
    "local-shop": "retail",
    "medical-shop": "retail",
    "gift-shop": "retail",
    "home-decor": "retail",
    stationery: "stationery",
    "florist-shop": "florist_shop",
    // Beauty & Personal Care
    salon: "salon",
    spa: "spa",
    // Health & Fitness
    "pet-grooming": "pet_grooming",
    clinic: "clinic",
    gym: "gym",
    // Spaces & Accommodation
    hotel: "hotel",
    "guest-house": "guest_house",
    coworking: "coworking",
    // Local Services & Everyday
    laundry: "laundry",
    // Free-text "Other" choice - a neutral catalogue template.
    other: "retail",
  };
  return map[industrySlug] || null;
}

/** Get the list of industries (by slug) that map to a given template. */
export function getIndustriesForTemplate(templateSlug) {
  const industries = [];
  for (const industry of INDUSTRIES) {
    const mapped = getTemplateForIndustry(industry.slug);
    if (mapped === templateSlug) {
      industries.push(industry.slug);
    }
  }
  return industries;
}

/** Human-readable label for the industry behind a template (for signup UI). */
export function getIndustryLabelForTemplate(templateSlug) {
  const industries = getIndustriesForTemplate(templateSlug);
  if (industries.length) {
    const primary = industries[0];
    const industry = getIndustry(primary);
    if (industry) return industry.label;
  }
  return getTemplateLabel(templateSlug);
}

/** Human-readable business type label for a template slug. */
export function getTemplateLabel(template) {
  const key = String(template || "").toLowerCase().trim();

  const labels = {
    bakery: "Bakery",
    home_baker: "Home baker",
    tiffin: "Tiffin service",
    cloud_kitchen: "Cloud kitchen",
    restaurant: "Restaurant",
    cafe: "Café",
    fresh_market: "Fruits & Vegetables",
    retail: "Retail & Lifestyle",
    boutique: "Boutique",
    salon: "Salon & Spa",
    spa: "Spa",
    hotel: "Hotel & Stay",
    guest_house: "Guest house",
    local_services: "Local Services",
    gym: "Gym & Fitness",
    florist: "Florist",
    "ice_cream": "Ice cream parlour",
    coworking: "Coworking space",
    stationery: "Stationery shop",
    florist_shop: "Florist shop",
    pet_grooming: "Pet Grooming",
    clinic: "Clinic & Doctor",
    laundry: "Laundry & Dry Cleaning",
  };

  if (labels[key]) return labels[key];

  if (!key) return "General";

  return key
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

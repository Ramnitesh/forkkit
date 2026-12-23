"use client";

/* ============================================================
   STOREFRONT TEMPLATE ROUTER
   ============================================================

   The layouts themselves live one-per-file under `industry/` so an industry
   can be edited in isolation. This module only decides which layout a tenant
   gets, and re-exports the layouts for existing importers.
*/

import ClassicTemplate from "./classic-template";
import BusinessTemplate from "./business-template";

import { FoodTemplate } from "./industry/food-template";
import { RetailTemplate } from "./industry/retail-template";
import { SalonTemplate } from "./industry/salon-template";
import { HotelTemplate } from "./industry/hotel-template";
import { HospitalityTemplate } from "./industry/hospitality-template";
import { LocalServicesTemplate } from "./industry/local-services-template";

export {
  FoodTemplate,
  RetailTemplate,
  SalonTemplate,
  HotelTemplate,
  HospitalityTemplate,
  LocalServicesTemplate,
};

/* ============================================================
   TEMPLATE ROUTER
============================================================ */

/*
 * Which industry layout a storefront uses.
 *
 * Keyed by BOTH the industry slug (preferred - the tenant's real
 * identity, e.g. "hotel", "local-shop") and the storefront template slug
 * (the fallback for tenants created before `industry` existed, e.g.
 * "hotel", "retail"). The industry wins when present so two industries
 * that share one template can still get distinct layouts later.
 */
const INDUSTRY_LAYOUTS = {
  /* Food & Beverage */
  bakery: "food",
  restaurant: "food",
  cafe: "food",
  "tiffin-service": "food",
  "cloud-kitchen": "food",
  "ice-cream": "food",
  tiffin: "food",
  cloud_kitchen: "food",
  ice_cream: "food",
  fresh_market: "food",

  /* Retail & Lifestyle */
  florist: "retail",
  boutique: "retail",
  "local-shop": "retail",
  "medical-shop": "retail",
  "gift-shop": "retail",
  "home-decor": "retail",
  stationery: "retail",
  "florist-shop": "retail",
  retail: "retail",
  florist_shop: "retail",

  /* Beauty & Personal Care */
  salon: "salon",
  spa: "salon",

  /* Health & Fitness */
  "pet-grooming": "salon",
  gym: "salon",
  pet_grooming: "salon",
  clinic: "salon",

  /* Spaces & Accommodation */
  hotel: "hotel",
  "guest-house": "hotel",
  guest_house: "hotel",
  coworking: "hospitality",

  /* Local Services */
  laundry: "local",
  local_services: "local",
};

const LAYOUT_COMPONENTS = {
  food: FoodTemplate,
  retail: RetailTemplate,
  salon: SalonTemplate,
  hotel: HotelTemplate,
  hospitality: HospitalityTemplate,
  local: LocalServicesTemplate,
};

/**
 * Pick the storefront template for a tenant.
 *
 * - Free / lapsed tenants keep the Classic template (backward compatible)
 *   unless they are explicitly previewing another one.
 * - Paid tenants get the industry layout for their industry (falling back
 *   to their template).
 * - Everything else falls back to the Business template.
 *
 * `businessType` stays the value existing templates use for capability
 * gating and schema-driven layout (e.g. `restaurant`, `salon`).
 */
export function getStorefrontTemplate({ template, industry, premiumStorefront } = {}) {
  const normalizedTemplate = String(template || "restaurant").toLowerCase();
  const normalizedIndustry = industry ? String(industry).toLowerCase() : "";

  /* Keep existing UI for Food & Beverage and Beauty & Personal Care:
   * - Free/lapsed: Classic (unchanged)
   * - Paid (premiumStorefront): use existing BusinessTemplate (unchanged), not new industry layouts
   * - No premium: ClassicTemplate
   */
  const foodTemplates = [
    "restaurant",
    "cafe",
    "bakery",
    "tiffin",
    "tiffin_service",
    "cloud_kitchen",
    "ice_cream",
    "fresh_market",
  ];
  const beautyTemplates = ["salon", "spa", "gym", "pet_grooming", "clinic"];

  if (premiumStorefront !== true) {
    return {
      Component: ClassicTemplate,
      businessType: normalizedTemplate,
    };
  }

  // Paid: preserve existing UI for F&B and Beauty
  if (
    foodTemplates.includes(normalizedTemplate) ||
    foodTemplates.includes(normalizedIndustry)
  ) {
    return {
      Component: BusinessTemplate,
      businessType: normalizedTemplate,
    };
  }

  if (
    beautyTemplates.includes(normalizedTemplate) ||
    beautyTemplates.includes(normalizedIndustry)
  ) {
    return {
      Component: BusinessTemplate,
      businessType: normalizedTemplate,
    };
  }

  const layout =
    INDUSTRY_LAYOUTS[normalizedIndustry] || INDUSTRY_LAYOUTS[normalizedTemplate];

  if (layout && LAYOUT_COMPONENTS[layout]) {
    return {
      Component: LAYOUT_COMPONENTS[layout],
      businessType: normalizedTemplate,
    };
  }

  return {
    Component: BusinessTemplate,
    businessType: normalizedTemplate,
  };
}

/** Backwards-compatible alias used by older call sites. */
export function resolveStorefrontTemplate(template, businessType, tenant) {
  return getStorefrontTemplate({
    template,
    industry: tenant?.industry,
    premiumStorefront: tenant?.enabledModules?.includes("premiumStorefront") ? true : undefined,
  });
}

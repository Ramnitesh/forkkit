import { featureUpgradeHref, nextCatalogFeatureKey } from "@/lib/growth/feature-upgrade";
import { isFreePlan, getProductLimit, getImageLimit } from "./plan-limits";

/* The page's wording (products or services) and the plan's limits. */
export function getCatalogTerms({ salonMode, t, items }) {
  /* =========================================================
     DYNAMIC LABELS
  ========================================================= */

  const labels = salonMode
    ? {
        item: "Service",
        items: "Services",

        newItem: "New service",
        addItem: "Add service",

        noItems: "No services",
        noItemsInCategory: "No services in this category yet.",

        addOne: "Add service",

        search: "Search services...",

        manageCategories: "Manage categories",

        createCategory: "Create a service category first",

        noCategories: "No service categories yet",

        categoryRequired:
          "You need at least one service category to add services.",

        namePlaceholder: "e.g. Hair Cut, Facial, Hair Colour",

        descriptionPlaceholder: "Short description of the service...",

        availableLabel: "Available for booking",

        categoryTemplate: "Fields below come from the service category",

        standardFields: "Only standard service fields are shown.",

        badgesPlaceholder: "Popular, New, Premium...",

        customMessage: "Customer message",

        variantTitle: "Service variants",

        addonTitle: "Add-ons",

        firstOptionText:
          "First option uses the base service price and cannot be adjusted.",

        variantDescription:
          "Category-defined options; set a price delta per option.",

        addonDescription:
          "Add-on names come from the category. You can override the price above.",
      }
    : {
        item: "Product",
        items: "Products",

        newItem: "New product",
        addItem: "Add product",

        noItems: "No products",
        noItemsInCategory: "No products in this category yet.",

        addOne: "Add product",

        search: "Search products...",

        manageCategories: "Manage categories",

        createCategory: "Create a category first",

        noCategories: "No categories yet",

        categoryRequired: "You need at least one category to add products.",

        namePlaceholder: "e.g. Chocolate Truffle Cake",

        descriptionPlaceholder: "Short mouth-watering description...",

        availableLabel: "Available for order",

        categoryTemplate: "Fields below come from the category template",

        standardFields: "Only standard fields are shown.",

        badgesPlaceholder: "Bestseller, New, Popular...",

        customMessage: "Custom message",

        variantTitle: "Variants (inherited from category)",

        addonTitle: "Add-ons (inherited from category)",

        firstOptionText:
          "First option uses the base product price and cannot be adjusted.",

        variantDescription:
          "Category-defined options; set a price delta per option.",

        addonDescription:
          "Add-on names come from the category. You can override the price above.",
      };

  /* =========================================================
     PLAN INFORMATION
  ========================================================= */

  const freePlan = isFreePlan(t);

  const productLimit = getProductLimit(t);

  const productCountLabel = Number.isFinite(productLimit)
    ? `${items.length}/${productLimit}`
    : `${items.length} · unlimited`;

  const imageLimit = getImageLimit(t);

  const catalogUpgradeHref = featureUpgradeHref(
    nextCatalogFeatureKey(t?.catalogEntitlement?.featureKey),
  );

  /* Infinity means unlimited products. */
  const productLimitReached =
    Number.isFinite(productLimit) && items.length >= productLimit;

  return {
    labels,
    freePlan,
    productLimit,
    productCountLabel,
    imageLimit,
    catalogUpgradeHref,
    productLimitReached,
  };
}

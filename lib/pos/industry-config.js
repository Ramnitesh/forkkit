import { isServiceTemplate } from "@/lib/catalog/product-types";
import { getRecordCapabilities } from "@/lib/business/business-capabilities";
import {
  normalizePosSettings,
  POS_FULFILLMENT_MODES,
  resolvePosModes,
  resolveStatusOnPaymentSetting,
} from "@/lib/pos/pos-settings";

/**
 * Industry-aware POS configuration
 * Maps tenant industry/template to POS behavior without creating separate POS systems
 */

const TEMPLATE_TO_GROUP = {
  // Food & Beverage
  restaurant: "food",
  cafe: "food",
  bakery: "food",
  "tiffin-service": "food",
  tiffin: "food",
  "cloud-kitchen": "food",
  cloud_kitchen: "food",
  "ice-cream": "food",
  ice_cream: "food",
  fresh_market: "food",

  // Retail & Lifestyle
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

  // Beauty & Personal Care
  salon: "beauty",
  spa: "beauty",

  // Health & Fitness
  gym: "health",
  "pet-grooming": "health",
  pet_grooming: "health",
  clinic: "health",

  // Spaces & Accommodation
  hotel: "spaces",
  "guest-house": "spaces",
  guest_house: "spaces",
  coworking: "spaces",

  // Local Services
  laundry: "everyday",
  local_services: "everyday",
};

const GROUP_TO_KEY = {
  food: "food-beverage",
  retail: "retail-lifestyle",
  beauty: "beauty-personal-care",
  health: "health-fitness",
  spaces: "spaces-accommodation",
  everyday: "local-services",
};

export function getIndustryGroup(tenant) {
  if (!tenant) return "retail-lifestyle";

  const template = tenant.template;
  if (template && TEMPLATE_TO_GROUP[template]) {
    const group = TEMPLATE_TO_GROUP[template];
    return GROUP_TO_KEY[group] || "retail-lifestyle";
  }

  // Try industry if it maps directly
  const industry = tenant.industry;
  if (industry && TEMPLATE_TO_GROUP[industry]) {
    const group = TEMPLATE_TO_GROUP[industry];
    return GROUP_TO_KEY[group] || "retail-lifestyle";
  }

  return "retail-lifestyle";
}

export function getPosConfig(tenant) {
  const group = getIndustryGroup(tenant);
  const caps = getRecordCapabilities(tenant?.template);
  const isService = isServiceTemplate(tenant?.template);

  const baseConfig = {
    group,
    template: tenant?.template,
    industry: tenant?.industry,
    caps,
    isService,

    showModes: true,
    allowCustomItems: true,
    allowDiscounts: true,
    allowHeldOrders: true,
    allowBarcode: true,

    catalogType: isService ? "services" : "products",
    groupByCategory: true,

    showNotes: true,
    requireCustomer: false,

    paymentMethods: ["cash", "upi", "card"],
    allowSplitPayment: true,

    /* Payment and fulfilment are independent unless the owner opts in. */
    statusOnPayment: resolveStatusOnPaymentSetting(tenant),

    primaryAction: "charge",
    showKot: caps.hasOrders && !isService,
    showBill: true,
    showInvoice: true,
  };

  const groupConfigs = {
    "food-beverage": {
      ...baseConfig,
      showModes: true,
      modes: caps.hasDelivery
        ? ["dine-in", "pickup", "delivery"]
        : ["dine-in", "pickup"],
      catalogType: "products",
      primaryAction: "charge",
      showKot: true,
      showBill: true,
      requireTable:
        (tenant?.template === "restaurant" || tenant?.template === "cafe") &&
        caps.hasBookings,
      resourceType: "table",
      orderStatusFlow: "kitchen",
      paymentMethods: ["cash", "upi", "card", "membership"],
      quickActions: ["kot", "bill", "hold"],
    },

    "retail-lifestyle": {
      ...baseConfig,
      showModes: true,
      modes: ["pickup", "delivery"],
      catalogType: "products",
      primaryAction: "charge",
      showKot: false,
      showBill: true,
      orderStatusFlow: "simple",
      paymentMethods: ["cash", "upi", "card", "membership"],
      quickActions: ["bill", "hold"],
      allowVariants: true,
      trackInventory: true,
    },

    "beauty-personal-care": {
      ...baseConfig,
      showModes: false,
      modes: ["appointment"],
      catalogType: "services",
      primaryAction: "book",
      showKot: false,
      showBill: true,
      orderStatusFlow: "appointment",
      requireStaff: true,
      requireResource: false,
      resourceType: "staff",
      paymentMethods: ["cash", "upi", "card", "membership"],
      quickActions: ["bill", "book"],
      allowAppointments: true,
      showDuration: true,
    },

    "health-fitness": {
      ...baseConfig,
      showModes: false,
      modes: ["appointment"],
      catalogType: "services",
      primaryAction: "book",
      showKot: false,
      showBill: true,
      orderStatusFlow: "appointment",
      requireStaff: true,
      resourceType: "staff",
      paymentMethods: ["cash", "upi", "card", "membership"],
      quickActions: ["bill", "book"],
      allowAppointments: true,
      showDuration: true,
    },

    "spaces-accommodation": {
      ...baseConfig,
      showModes: true,
      modes: caps.hasDelivery
        ? ["dine-in", "pickup", "delivery"]
        : ["dine-in", "pickup"],
      catalogType: "mixed",
      primaryAction: "book",
      showKot: false,
      showBill: true,
      orderStatusFlow: "booking",
      requireResource: true,
      resourceType:
        tenant?.template === "hotel" || tenant?.template === "guest_house"
          ? "room"
          : "space",
      paymentMethods: ["cash", "upi", "card", "membership"],
      quickActions: ["bill", "book"],
      allowBookings: true,
      showDates: true,
      isAccommodation: true,
    },

    "local-services": {
      ...baseConfig,
      showModes: false,
      modes: caps.isService ? ["appointment", "pickup"] : ["pickup"],
      catalogType: caps.isService ? "services" : "mixed",
      primaryAction: caps.isService ? "book" : "charge",
      showKot: false,
      showBill: true,
      orderStatusFlow: caps.isService ? "appointment" : "simple",
      requireStaff: caps.isService,
      resourceType: caps.isService ? "staff" : null,
      paymentMethods: ["cash", "upi", "card", "membership"],
      quickActions: caps.isService ? ["bill", "book"] : ["bill", "hold"],
      allowAppointments: caps.isService,
    },
  };

  const config = groupConfigs[group] || groupConfigs["retail-lifestyle"];

  /*
   * Registers that take product orders can hide or enable supported
   * fulfillment modes from Settings -> Orders & delivery. The override is only a subset
   * of what the business type can support; booking records keep their own
   * booking mode and resource flow.
   */
  if (config.showModes) {
    const supported = (config.modes || []).filter((mode) =>
      POS_FULFILLMENT_MODES.includes(mode),
    );

    if (supported.length) {
      config.modes = resolvePosModes(tenant, supported);
    }
  }

  return config;
}

/**
 * The order types a storefront cart may offer.
 *
 * This is the same setting the POS register reads, with two deliberate
 * fallbacks:
 *   - appointment businesses always keep their single appointment mode;
 *   - a store that has never saved the setting keeps the historic
 *     pickup/delivery storefront cart (retail shops included), while food
 *     businesses and accommodation businesses default to the modes their POS
 *     register starts with.
 */
export function getStorefrontOrderModes(tenant) {
  if (isServiceTemplate(tenant?.template)) return ["appointment"];

  const defaults = getPosConfig({ ...(tenant || {}), posSettings: null });
  const defaultModes = (defaults.modes || []).filter((mode) =>
    POS_FULFILLMENT_MODES.includes(mode),
  );

  /*
   * A saved order-type switch is only a subset of what the business type
   * supports. Food stores and accommodation businesses may choose from their
   * supported fulfillment modes; retail/lifestyle shops never exposed the
   * switch, so their override (often an empty array from Settings -> Orders & delivery)
   * must fall back to pickup/delivery rather than the full POS list, which
   * would invent dine-in for a boutique.
   */
  const allowedModes =
    defaults.showModes && defaultModes.length
      ? defaultModes
      : POS_FULFILLMENT_MODES.filter(
          (mode) =>
            defaultModes.includes(mode) ||
            (mode === "delivery" && defaults.caps?.hasDelivery),
        );

  const storedModes = normalizePosSettings(tenant?.posSettings)?.modes || [];

  if (storedModes.length) {
    const resolved = resolvePosModes(tenant, allowedModes);

    if (resolved.length) return resolved;
  }

  return defaults.showModes && defaultModes.length
    ? defaultModes
    : ["pickup", "delivery"];
}

export function getOrderStatusOptionsForConfig(config) {
  const flows = {
    kitchen: [
      "pending",
      "confirmed",
      "preparing",
      "ready",
      "completed",
      "cancelled",
    ],
    simple: ["pending", "completed", "cancelled"],
    appointment: [
      "pending",
      "confirmed",
      "in-progress",
      "completed",
      "cancelled",
    ],
    booking: [
      "pending",
      "confirmed",
      "checked-in",
      "checked-out",
      "completed",
      "cancelled",
    ],
  };

  return flows[config.orderStatusFlow] || flows.simple;
}

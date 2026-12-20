/*
 * What a store does and does not offer, for the "know before you order"
 * section of the retail and hotel storefronts. Every answer comes from the
 * store's own settings, so a customer can see both what is available and
 * what is not (for example "Cash on delivery not available") before they
 * start shopping.
 *
 * Pure and dependency-light so it can run under bare Node tests. The caller
 * resolves the industry group (getIndustryGroup in lib/pos/industry-config)
 * and the storefront order modes (getStorefrontOrderModes) and maps each
 * `key` to an icon.
 */

import { resolvePaymentSettings } from "../payments/payment-settings.js";
import { resolveReturnSettings } from "../business/return-settings.js";

/*
 * Facts listed for each kind of business. `always` ones are shown either way
 * (available or not); the rest appear only when switched on.
 */
export const FACT_PROFILES = {
  "retail-lifestyle": {
    always: ["delivery", "pickup", "cod", "online", "returns", "coupons"],
    whenOn: ["minOrder", "membership", "wallet"],
  },
  "spaces-accommodation": {
    always: ["bookings", "online", "coupons"],
    whenOn: ["membership", "wallet"],
  },
  "food-beverage": {
    always: ["delivery", "pickup", "cod", "online", "coupons"],
    whenOn: ["bookings", "minOrder", "membership", "wallet"],
  },
  "beauty-personal-care": {
    always: ["bookings", "online", "coupons"],
    whenOn: ["membership", "wallet"],
  },
  "health-fitness": {
    always: ["bookings", "online", "coupons"],
    whenOn: ["membership", "wallet"],
  },
  "local-services": {
    always: ["bookings", "delivery", "cod", "online", "coupons"],
    whenOn: ["membership", "wallet"],
  },
};

const inr = (value) =>
  `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const hasFeature = (tenant, key) =>
  Array.isArray(tenant?.enabledModules) && tenant.enabledModules.includes(key);

function evaluate(tenant, orderModes) {
  const payments = resolvePaymentSettings(tenant || {});
  const returns = resolveReturnSettings(tenant || {});
  const modes = Array.isArray(orderModes) ? orderModes : [];

  return {
    delivery: {
      on: modes.includes("delivery"),
      yes: Number(tenant?.deliverySettings?.radiusKm) > 0
        ? `Home delivery within ${Number(tenant.deliverySettings.radiusKm)} km`
        : "Home delivery",
      no: "Home delivery not available",
    },
    pickup: {
      on: modes.includes("pickup"),
      yes: "Store pickup",
      no: "Store pickup not available",
    },
    cod: {
      on: Boolean(payments.cod?.enabled),
      yes: "Cash on delivery",
      no: "Cash on delivery not available",
    },
    online: {
      on: Boolean(payments.upi?.enabled || payments.online?.enabled),
      yes: "UPI & online payments",
      no: "Online payments not available",
    },
    returns: {
      on: returns.enabled,
      yes: `${returns.windowDays}-day easy returns`,
      no: "Returns not accepted",
    },
    coupons: {
      on: hasFeature(tenant, "coupons"),
      yes: "Coupons & offers",
      no: "Coupons not available",
    },
    bookings: {
      on: hasFeature(tenant, "bookings"),
      yes: "Easy online booking",
      no: "Online booking not available",
    },
    membership: {
      on: hasFeature(tenant, "membership"),
      yes: "Membership benefits",
      no: "Membership not available",
    },
    wallet: {
      on: hasFeature(tenant, "customerWallet"),
      yes: "Wallet & rewards",
      no: "Wallet not available",
    },
    minOrder: {
      on: Number(tenant?.minOrder) > 0,
      yes: `Minimum order ${inr(tenant?.minOrder)}`,
      no: "",
    },
  };
}

/**
 * @param {object} tenant   the public store object
 * @param {string} group    industry group key, e.g. "retail-lifestyle"
 * @param {{ orderModes?: string[] }} [context]
 * @returns {{ key: string, label: string, available: boolean }[]}
 */
export function getStoreFacts(tenant, group, { orderModes } = {}) {
  const profile = FACT_PROFILES[group] || FACT_PROFILES["retail-lifestyle"];
  const facts = evaluate(tenant, orderModes);

  const always = profile.always.map((key) => ({
    key,
    label: facts[key].on ? facts[key].yes : facts[key].no,
    available: facts[key].on,
  }));

  const optional = profile.whenOn
    .filter((key) => facts[key].on)
    .map((key) => ({ key, label: facts[key].yes, available: true }));

  return [...always, ...optional];
}

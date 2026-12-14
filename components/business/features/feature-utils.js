import { FEATURES } from "@/lib/business/modules";
import { getFeatureMessaging } from "./messaging";
import { FEATURE_GUIDES } from "./guides";

export const inr = (n) =>
  Number(n || 0) > 0 ? `₹${Number(n).toLocaleString("en-IN")}` : "Free";

export function formatDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function daysLeft(expiresAt) {
  if (!expiresAt) return null;

  const expiry = new Date(expiresAt);

  if (Number.isNaN(expiry.getTime())) return null;

  return Math.ceil((expiry.getTime() - Date.now()) / 86400000);
}

/*
 * "Purchased" = the tenant has an activation row for it (active, expired or
 * turned off) or it is the free base feature.
 */
export function isPurchasedFeature(feature) {
  return Boolean(feature.activation) || Boolean(feature.isBase);
}

export function isDiscoverableFeature(feature) {
  return !isPurchasedFeature(feature) && feature.state !== "pending";
}

/*
 * An open renewal request keeps the activation row active underneath. The
 * free base feature has no activation row but is always active.
 */
export function isFeatureActive(feature) {
  return (
    Boolean(feature) &&
    (feature.state === "active" ||
      Boolean(feature.isBase) ||
      feature.activation?.status === "active")
  );
}

export function featureMatchesQuery(feature, query) {
  if (!query) return true;

  const guide = getFeatureGuide(feature);

  return [
    feature.label,
    feature.description,
    getFeatureMessaging(feature).title,
    getFeatureMessaging(feature).benefit,
    guide.bestFor,
    guide.helps,
    guide.example,
    ...guide.includes,
  ]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

export function featureSortRank(feature) {
  if (feature.state === "pending") return 1;
  if (feature.state === "active") return 2;
  if (feature.state === "expired" || feature.state === "deactivated") return 3;
  return 0;
}

export function getFeatureGuide(feature) {
  const guide = FEATURE_GUIDES[feature.key] || {
    bestFor:
      "Consider this feature if its listed capabilities match a need in your business.",
    helps: feature.description,
    example:
      "Review the feature capabilities below and compare them with your current workflow.",
    includes: [feature.description],
  };

  if (feature.key !== "catalog250" && feature.key !== "unlimitedCatalog") {
    return guide;
  }

  const limits = {
    product:
      feature.productLimit !== undefined
        ? feature.productLimit
        : (FEATURES[feature.key]?.productLimit ?? null),
    category:
      feature.categoryLimit !== undefined
        ? feature.categoryLimit
        : (FEATURES[feature.key]?.categoryLimit ?? null),
    image:
      feature.imageLimit !== undefined
        ? feature.imageLimit
        : (FEATURES[feature.key]?.imageLimit ?? null),
  };

  return {
    ...guide,
    includes: [
      limits.product === null
        ? "Unlimited products"
        : `Up to ${limits.product} products`,
      limits.category === null
        ? "Unlimited categories"
        : `Up to ${limits.category} categories`,
      limits.image === null
        ? "No per-product photo limit"
        : `Up to ${limits.image} photos per product`,
    ],
  };
}

export function getRequirementLabels(featureKey) {
  const labels = [];
  let required = FEATURES[featureKey]?.requires;

  while (required && !labels.includes(FEATURES[required]?.label || required)) {
    labels.push(FEATURES[required]?.label || required);
    required = FEATURES[required]?.requires;
  }

  return labels;
}

/*
 * Priced at zero and with nothing left to add first, so it can be turned on
 * straight away. One whose prerequisite is only in the cart goes with it.
 */
export function turnsOnWithoutPayment(feature, byKey) {
  if (!feature || Number(feature.yearlyPrice || 0) > 0) return false;

  const required = FEATURES[feature.key]?.requires;

  return !required || byKey[required]?.state === "active";
}

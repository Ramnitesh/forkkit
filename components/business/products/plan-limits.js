/* =========================================================
   PLAN LIMITS
========================================================= */
export const FREE_PRODUCT_LIMIT = 10;

export const FREE_IMAGE_LIMIT = 1;

export const PAID_IMAGE_LIMIT = 5;

/* =========================================================
   GET PLAN PRICE
========================================================= */
export function getPlanPrice(tenant) {
  if (!tenant) return 0;

  const possiblePrices = [
    tenant?.subscription?.planPrice,
    tenant?.subscription?.price,

    tenant?.subscriptionPlan?.price,
    tenant?.subscriptionPlan?.planPrice,

    tenant?.plan?.price,
    tenant?.plan?.planPrice,

    tenant?.planPrice,
  ];

  for (const value of possiblePrices) {
    if (value !== undefined && value !== null && value !== "") {
      const price = Number(value);

      if (Number.isFinite(price)) {
        return price;
      }
    }
  }

  return 0;
}

/* =========================================================
   GET PLAN SLUG
========================================================= */
export function getPlanSlug(tenant) {
  if (!tenant) return "";

  return (
    tenant?.subscription?.planSlug ||
    tenant?.subscriptionPlan?.slug ||
    tenant?.plan?.slug ||
    tenant?.subscriptionPlanSlug ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();
}

/* =========================================================
   FREE PLAN CHECK
========================================================= */
export function isFreePlan(tenant) {
  if (!tenant) return false;

  /* Use the catalog entitlement delivered from the server; fall back
   * to the legacy storefrontPro check for tenants that have not yet
   * received the new payload shape.
   */
  if (
    tenant.catalogEntitlement &&
    typeof tenant.catalogEntitlement.tier === "string"
  ) {
    return tenant.catalogEntitlement.tier === "free";
  }

  if (tenant && typeof tenant.storefrontPro === "boolean") {
    return !tenant.storefrontPro;
  }

  const planSlug = getPlanSlug(tenant);

  if (planSlug) {
    return planSlug === "free";
  }

  return getPlanPrice(tenant) === 0;
}

/* =========================================================
   PRODUCT LIMIT

   Resolved from the server-side catalog entitlement (active
   features). A null productLimit means unlimited; a missing
   entitlement means the free tier.
========================================================= */
export function getProductLimit(tenant) {
  const entitlement = tenant?.catalogEntitlement;

  if (!entitlement) return FREE_PRODUCT_LIMIT;

  const limit = entitlement.productLimit;

  return limit === null || limit === undefined ? Infinity : limit;
}

/* =========================================================
   IMAGE LIMIT
========================================================= */
export function getImageLimit(tenant) {
  const entitlement = tenant?.catalogEntitlement;

  if (!entitlement) return FREE_IMAGE_LIMIT;

  const limit = entitlement.imageLimit;

  return limit === null || limit === undefined ? PAID_IMAGE_LIMIT : limit;
}

/* =========================================================
   CONSTANTS
========================================================= */
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

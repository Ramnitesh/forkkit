import { tenantHasStorefrontPro } from "./subscription";

/**
 * Plan-based catalog limits - the server-side source of truth.
 *
 * Categories / products / images per product are limits of the BASE plan
 * (the free Starter plan vs the paid base plan, marketed as "Storefront
 * Pro"), so they follow the effective subscription, not the feature
 * marketplace. The business-side pages mirror these constants
 * client-side (app/business/products and app/business/categories) - keep
 * the two in step.
 *
 * Effective plan semantics (lib/subscription.js → tenantHasStorefrontPro)
 * apply here too: a lapsed paid subscription downgrades to the free plan,
 * so a tenant that stops paying loses the right to add NEW
 * categories/products/images while all existing data remains untouched
 * (the client already only blocks new additions; these helpers give the
 * API routes the same boundary).
 */

export const FREE_CATEGORY_LIMIT = 3;
export const FREE_PRODUCT_LIMIT = 10;
export const PAID_PRODUCT_LIMIT = 250;
export const FREE_IMAGE_LIMIT_PER_PRODUCT = 1;
export const PAID_IMAGE_LIMIT_PER_PRODUCT = 5;

/** True when the tenant is NOT Storefront Pro (free effective plan). */
export async function isFreeTenant(tenantId) {
  return !(await tenantHasStorefrontPro(tenantId));
}

/** Products the tenant may create on its effective plan. */
export async function getProductLimit(tenantId) {
  return (await isFreeTenant(tenantId))
    ? FREE_PRODUCT_LIMIT
    : PAID_PRODUCT_LIMIT;
}

/** Images allowed per product on the tenant's effective plan. */
export async function getImageLimit(tenantId) {
  return (await isFreeTenant(tenantId))
    ? FREE_IMAGE_LIMIT_PER_PRODUCT
    : PAID_IMAGE_LIMIT_PER_PRODUCT;
}
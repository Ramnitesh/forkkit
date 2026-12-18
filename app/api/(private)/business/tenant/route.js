import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err, buildUpdate, refuseBody } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { checkSlug } from "@/api/_lib/slug";
import { getTenantById } from "@/api/_lib/tenant";
import { ALLOWED_TEMPLATES } from "@/lib/storefront/templates";
import { isKnownIndustry } from "@/lib/business/industry-setup";
import { normalizeStorefrontSettings } from "@/lib/storefront/storefront-settings";
import { normalizePosSettings } from "@/lib/pos/pos-settings";
import {
  isValidUpiId,
  normalizePaymentSettings,
} from "@/lib/payments/payment-settings";
import { normalizeWhatsappSettings } from "@/lib/messaging/whatsapp-settings";
import { normalizeTeamSettings } from "@/lib/business/team-settings";
import { normalizeResourceSettings } from "@/lib/bookings/resource-settings";
import { normalizeReturnSettings } from "@/lib/business/return-settings";
import { normalizeOrderStatusSettings } from "@/lib/orders/order-status-config";
import {
  normalizeDeliverySettings,
  normalizeTenantLocation,
} from "@/lib/orders/delivery";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/** PUT /api/business/tenant - update the business's storefront settings. */
export async function PUT(request) {
  const db = getDb();

  await ensureSchema();

  /*
   * Storefront/business settings are not a grantable staff permission
   * (no "settings" module in the catalog) - owner/manager only.
   */
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const body = await request.json();
  const invalid = refuseBody(privateBodies.tenant, body);
  if (invalid) return invalid;

  if (Object.prototype.hasOwnProperty.call(body, "slug")) {
    const slugCheck = await checkSlug(db, body.slug, user.tenantId);

    if (!slugCheck.available) {
      return err(slugCheck.error || "Storefront name is not available", 409);
    }

    body.slug = slugCheck.slug;
  }

  /*
   * Storefront template switching. The template only decides which layout
   * the storefront renders - switching it never touches categories,
   * products, variants, pricing, orders or bookings, so a business can
   * change look without losing data. Unknown templates are refused rather
   * than silently coerced so a bad client cannot blank the storefront.
   */
  if (Object.prototype.hasOwnProperty.call(body, "template")) {
    const nextTemplate = String(body.template || "").trim();

    if (!ALLOWED_TEMPLATES.includes(nextTemplate)) {
      return err("Invalid storefront template", 400);
    }

    body.template = nextTemplate;
  }

  if (Object.prototype.hasOwnProperty.call(body, "industry")) {
    if (body.industry !== null && !isKnownIndustry(body.industry)) {
      return err("Invalid industry", 400);
    }
  }

  /*
   * A real business type change (industry, or template for legacy stores
   * without one) resets the stored product label to the new type's
   * signup defaults - the same behaviour as signup and the admin type
   * route. An explicit storefrontSettings payload in the same request
   * still wins.
   */
  let typeChanged = false;

  if (
    Object.prototype.hasOwnProperty.call(body, "industry") ||
    Object.prototype.hasOwnProperty.call(body, "template")
  ) {
    const { rows: currentRows } = await db.query(
      `SELECT template, industry FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    const current = currentRows[0] || {};

    const industryChanged =
      Object.prototype.hasOwnProperty.call(body, "industry") &&
      (body.industry || null) !== (current.industry || null);

    const templateChanged =
      !industryChanged &&
      Object.prototype.hasOwnProperty.call(body, "template") &&
      body.template !== String(current.template || "") &&
      !current.industry;

    typeChanged = industryChanged || templateChanged;
  }

  /*
   * Storefront display overrides are clamped to the known booleans so a
   * bad client cannot widen what the storefront shows. Absent fields fall
   * back to the per-industry default at read time.
   */
  if (Object.prototype.hasOwnProperty.call(body, "storefrontSettings")) {
    body.storefrontSettings = normalizeStorefrontSettings(
      body.storefrontSettings,
    );
  }

  /*
   * Order types are a non-empty subset of the three fulfillment modes, used
   * by both the POS register and the storefront cart. An unusable payload
   * clears the override so the business type's defaults take over again.
   */
  if (Object.prototype.hasOwnProperty.call(body, "posSettings")) {
    body.posSettings = normalizePosSettings(body.posSettings);
  }

  /*
   * Checkout payment preferences are clamped the same way - a bad client
   * cannot switch on a payment rail the resolver would then refuse.
   */
  if (Object.prototype.hasOwnProperty.call(body, "paymentSettings")) {
    body.paymentSettings = normalizePaymentSettings(body.paymentSettings);

    /*
     * `online.connected` is written only when the business connects or
     * removes its Cashfree keys; whatever the client sent is replaced with
     * the stored value. Online payment can only be on while connected.
     */
    const { rows: storedRows } = await db.query(
      `SELECT "paymentSettings" FROM tenants WHERE id = $1`,
      [user.tenantId],
    );

    const connected = normalizePaymentSettings(
      storedRows[0]?.paymentSettings,
    ).online.connected;

    body.paymentSettings.online.connected = connected;

    /*
     * Collecting at checkout needs a rail: the connected Cashfree account,
     * or else a usable store UPI ID. Without either the flag is cleared so
     * no stale gateway switch survives a save.
     */
    if (
      !connected &&
      (!body.paymentSettings.upi.enabled ||
        !isValidUpiId(body.paymentSettings.upi.id))
    ) {
      body.paymentSettings.online.enabled = false;
    }
  }

  /*
   * Cart WhatsApp options are clamped too: a bad client cannot switch on an
   * auto-redirect or an enquiry button the business never enabled.
   */
  if (Object.prototype.hasOwnProperty.call(body, "whatsappSettings")) {
    body.whatsappSettings = normalizeWhatsappSettings(body.whatsappSettings);
  }

  /* Team & Staff owns this one; clamp it like the other jsonb settings. */
  if (Object.prototype.hasOwnProperty.call(body, "teamSettings")) {
    body.teamSettings = normalizeTeamSettings(body.teamSettings);
  }

  /* Resources owns the shared amenity list; clamp it the same way. */
  if (Object.prototype.hasOwnProperty.call(body, "resourceSettings")) {
    body.resourceSettings = normalizeResourceSettings(body.resourceSettings);
  }

  /*
   * Return policy is clamped the same way - enabled, a bounded window and a
   * trimmed policy string.
   */
  if (Object.prototype.hasOwnProperty.call(body, "returnSettings")) {
    body.returnSettings = normalizeReturnSettings(body.returnSettings);
  }

  /*
   * Status workflows are clamped the same way as the other jsonb settings:
   * canonical keys and owner-added `custom_*` keys survive, labels are capped,
   * and a half-formed merge from whatever client sent it cannot widen the
   * vocabulary the server settles bills against. See lib/orders/order-status-config.js.
   */
  if (Object.prototype.hasOwnProperty.call(body, "orderStatusSettings")) {
    body.orderStatusSettings = normalizeOrderStatusSettings(
      body.orderStatusSettings,
    );
  }

  /*
   * Delivery area is clamped the same way: radius and per-km pricing are
   * non-negative, the out-of-range action is one of the known values, and
   * PIN codes are reduced to valid 6-digit codes. A half-formed payload can
   * never widen where the store delivers.
   */
  if (Object.prototype.hasOwnProperty.call(body, "deliverySettings")) {
    body.deliverySettings = normalizeDeliverySettings(body.deliverySettings);
  }

  /*
   * Store pinpoint - used to measure the delivery radius. Coordinates are
   * rebuilt from validated lat/lng, never copied from the client's map URL.
   */
  if (Object.prototype.hasOwnProperty.call(body, "location")) {
    body.location = normalizeTenantLocation(body.location, body.address);
  }

  const updateBody = {
    ...body,
  };

  if (
    typeChanged &&
    !Object.prototype.hasOwnProperty.call(body, "storefrontSettings")
  ) {
    updateBody.storefrontSettings = null;
  }

  if (Object.prototype.hasOwnProperty.call(body, "businessEmail")) {
    updateBody.email = body.businessEmail;

    delete updateBody.businessEmail;
  }

  const allowed = [
    "slug",
    "name",
    "tagline",
    "logo",
    "banner",
    "primaryColor",
    "accentColor",
    "bgTint",

    "whatsappNumber",
    "whatsappSettings",
    "teamSettings",
    "resourceSettings",
    "phone",
    "email",
    "address",

    "businessHours",
    "deliveryFee",
    "minOrder",
    "prepTimeMins",
    "deliverySettings",
    "location",

    "socialLinks",
    "seoTitle",
    "seoDesc",

    "template",
    "industry",
    "storefrontSettings",
    "posSettings",
    "paymentSettings",
    "returnSettings",
    "orderStatusSettings",
  ];

  const { set, values } = buildUpdate(updateBody, allowed);

  if (set.length) {
    await db.query(
      `
        UPDATE tenants
        SET ${set.join(", ")}
        WHERE id=$${values.length + 1}
      `,
      [...values, user.tenantId],
    );
  }

  const business = await getTenantById(db, user.tenantId);

  return json({
    success: true,

    business,

    // backward compatibility
    tenant: business,
  });
}
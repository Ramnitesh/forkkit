import { getDb, ensureSchema } from "@/lib/mongodb";

import { json, err, buildUpdate } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { checkSlug } from "@/api/_lib/slug";
import { getTenantById } from "@/api/_lib/tenant";

/** PUT /api/business/tenant — update the business's storefront settings. */
export async function PUT(request) {
  const db = getDb();

  await ensureSchema();

  /*
   * Storefront/business settings are not a grantable staff permission
   * (no "settings" module in the catalog) — owner/manager only.
   */
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const body = await request.json();

  if (Object.prototype.hasOwnProperty.call(body, "slug")) {
    const slugCheck = await checkSlug(db, body.slug, user.tenantId);

    if (!slugCheck.available) {
      return err(slugCheck.error || "Storefront name is not available", 409);
    }

    body.slug = slugCheck.slug;
  }

  const updateBody = {
    ...body,
  };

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
    "phone",
    "email",
    "address",

    "businessHours",
    "deliveryFee",
    "minOrder",
    "prepTimeMins",

    "socialLinks",
    "seoTitle",
    "seoDesc",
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
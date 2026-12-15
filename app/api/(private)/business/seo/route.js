import { ensureSchema } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { SEO_FEATURE_KEY } from "@/lib/business/modules";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { parseGoogleVerification } from "@/lib/storefront/seo-access.mjs";
import { getSeoSettings, saveSeoSettings } from "@/lib/storefront/seo-settings";

const ROLES = ["owner", "manager", "super_admin"];

/** GET /api/business/seo - the store's search settings. */
export async function GET(request) {
  try {
    const { user, error } = await requireModule(request, SEO_FEATURE_KEY, null, "read", ROLES);
    if (error) return error;

    await ensureSchema();

    return json({ settings: await getSeoSettings(user.tenantId) });
  } catch (e) {
    console.error("SEO settings load error:", e);
    return err("Failed to load search settings", 500);
  }
}

/** PUT /api/business/seo - { seoTitle, seoDesc, googleVerification } */
export async function PUT(request) {
  try {
    const { user, error } = await requireModule(request, SEO_FEATURE_KEY, null, "edit", ROLES);
    if (error) return error;

    const body = await request.json();
    const invalid = refuseBody(privateBodies.seoSettings, body);
    if (invalid) return invalid;

    const seoTitle = String(body?.seoTitle || "").trim();
    const seoDesc = String(body?.seoDesc || "").trim();
    const googleVerification = parseGoogleVerification(body?.googleVerification);

    if (seoTitle.length > 70) return err("Keep the title to 70 characters or fewer", 400);
    if (seoDesc.length > 160) return err("Keep the description to 160 characters or fewer", 400);
    if (googleVerification === null) {
      return err("That does not look like a Google verification code", 400);
    }

    await ensureSchema();
    await saveSeoSettings(user.tenantId, { seoTitle, seoDesc, googleVerification });

    return json({ success: true, settings: await getSeoSettings(user.tenantId) });
  } catch (e) {
    console.error("SEO settings save error:", e);
    return err("Failed to save search settings", 500);
  }
}

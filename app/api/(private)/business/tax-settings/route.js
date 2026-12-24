import { getDb, ensureSchema } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { tenantHasInvoices } from "@/lib/orders/invoices";
import {
  normalizeTaxSettings,
  validateTaxSettings,
} from "@/lib/orders/gst/tax-settings";
import { gstPresetFor } from "@/lib/business/gst-presets";
import { isStoreImage } from "@/lib/core/media-paths.mjs";
import { resolvePaymentSettings } from "@/lib/payments/payment-settings";

async function loadTenant(db, tenantId) {
  const { rows } = await db.query(
    `SELECT "taxSettings", "paymentSettings", template, industry FROM tenants WHERE id = $1 LIMIT 1`,
    [tenantId],
  );

  return rows[0] || null;
}

/** GET /api/business/tax-settings - the tax profile, industry hints and plan access. */
export async function GET(request) {
  /* Any signed-in team member: the register needs it to offer "Bill as". Only owners and managers can save. */
  const { user, error } = await requireAuth(request);

  if (error) return error;

  await ensureSchema();

  const db = getDb();
  const tenant = await loadTenant(db, user.tenantId);

  if (!tenant) return err("Business not found", 404);

  return json({
    tenantId: user.tenantId,
    settings: normalizeTaxSettings(tenant.taxSettings),
    /* Read-only: the UPI QR on invoices uses the UPI ID saved under Settings, Payments. */
    upiId: resolvePaymentSettings(tenant).upi.id || "",
    preset: gstPresetFor(tenant.template, tenant.industry),
    gstAvailable: await tenantHasInvoices(user.tenantId),
  });
}

/**
 * PUT /api/business/tax-settings - save the tax profile.
 * Turning GST on needs the invoices feature; everyone can keep Receipts.
 */
export async function PUT(request) {
  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  let body;

  try {
    body = await request.json();
  } catch {
    return err("Invalid request", 400);
  }

  await ensureSchema();

  const settings = normalizeTaxSettings(body);
  const errors = validateTaxSettings(settings);

  if (Object.keys(errors).length) {
    return json({ error: "Check the highlighted fields", errors }, 400);
  }

  for (const field of ["signatureUrl", "stampUrl", "logoUrl"]) {
    if (settings[field] && !isStoreImage(settings[field], user.tenantId)) {
      return err("Upload the image from this page; it must be stored with your business", 400);
    }
  }

  if (settings.gstRegistered && !(await tenantHasInvoices(user.tenantId))) {
    return err("GST invoicing is part of the Invoices feature. Upgrade to turn it on.", 403);
  }

  await getDb().query(
    `UPDATE tenants SET "taxSettings" = $1::jsonb WHERE id = $2`,
    [JSON.stringify(settings), user.tenantId],
  );

  return json({ settings });
}

import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tokenHasPermission } from "@/lib/auth/permissions";
import { tenantHasInvoices } from "@/lib/orders/invoices";
import { buildGstr1, summarizeGst } from "@/lib/orders/gst/gstr1";
import { loadMonthInvoices } from "@/lib/orders/gst/month-invoices";
import { normalizeTaxSettings } from "@/lib/orders/gst/tax-settings";

/**
 * GET /api/business/invoices/gst-summary?month=YYYY-MM
 *
 * The month's GST at a glance: tax by rate, business and consumer sales, credit
 * notes, and things to fix before the accountant files (a missing GSTIN, lines
 * without an HSN/SAC). The downloads for the same month are on the export route.
 */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "invoices", "read");

  if (error) return error;

  try {
    if (!(await tenantHasInvoices(user.tenantId))) return err("Upgrade your plan to use invoices", 403);

    await ensureSchema();

    const db = getDb();
    const month = new URL(request.url).searchParams.get("month") || "";
    const invoices = await loadMonthInvoices(db, user.tenantId, month);

    if (!invoices) return err("Choose a month", 400);

    const { rows } = await db.query(`SELECT "taxSettings" FROM tenants WHERE id = $1 LIMIT 1`, [user.tenantId]);
    const settings = normalizeTaxSettings(rows[0]?.taxSettings);

    return json({
      month,
      gstRegistered: settings.gstRegistered,
      canExport: tokenHasPermission(user, "invoices", "export"),
      summary: summarizeGst(invoices, settings),
      warnings: buildGstr1(invoices, settings, month).warnings,
    });
  } catch (e) {
    console.error("GST summary error:", e);
    return err("Failed to load the GST summary", 500);
  }
}

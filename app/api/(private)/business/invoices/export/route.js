import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tenantHasInvoices } from "@/lib/orders/invoices";
import { rateSummaryCsv, salesRegisterCsv } from "@/lib/orders/invoice-export";
import { buildAccountantPack } from "@/lib/orders/accountant-pack";
import { buildGstr1, gstPeriod } from "@/lib/orders/gst/gstr1";
import { loadMonthInvoices } from "@/lib/orders/gst/month-invoices";
import { normalizeTaxSettings } from "@/lib/orders/gst/tax-settings";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 20000;

/**
 * GET /api/business/invoices/export?from=YYYY-MM-DD&to=YYYY-MM-DD&report=register|rates
 *
 * CSV for the accountant: every document in the period (the sales register),
 * or the rate and HSN-wise summary. Needs the separate "invoices:export" grant
 * (owners and managers always have it).
 *
 * GET /api/business/invoices/export?month=YYYY-MM&report=gstr1|accountant
 *
 * The month's GSTR-1 JSON for the GST offline tool, or the accountant's ZIP
 * (register, summaries, GSTR-1 file and every invoice PDF).
 */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "invoices", "export");

  if (error) return error;

  if (!(await tenantHasInvoices(user.tenantId))) {
    return err("Upgrade your plan to export invoices", 403);
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from") || "";
  const to = url.searchParams.get("to") || "";
  const report = url.searchParams.get("report") === "rates" ? "rates" : "register";
  const monthly = ["gstr1", "accountant"].includes(url.searchParams.get("report") || "");

  if (monthly) return monthlyReport(user, url.searchParams.get("month") || "", url.searchParams.get("report"));

  if (!DAY.test(from) || !DAY.test(to)) return err("Choose a from and to date", 400);

  await ensureSchema();

  const { rows } = await getDb().query(
    `
      SELECT id, number, status, "docType", customer, buyer, "issuedAt", "placeOfSupply",
             "taxableValue", cgst, sgst, igst, "roundOff", total, "taxBreakup", "refInvoiceId"
      FROM invoices
      WHERE "tenantId" = $1 AND "issuedAt" >= $2 AND "issuedAt" <= $3
      ORDER BY "issuedAt" ASC
      LIMIT ${MAX_ROWS}
    `,
    [user.tenantId, from, `${to}T23:59:59.999Z`],
  );

  const numberById = new Map(rows.map((row) => [row.id, row.number]));
  const csv = report === "rates" ? rateSummaryCsv(rows) : salesRegisterCsv(rows, numberById);
  const name = report === "rates" ? "gst-rate-summary" : "sales-register";

  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${from}-to-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

/* The month's GSTR-1 JSON, or the accountant's ZIP. */
async function monthlyReport(user, month, report) {
  await ensureSchema();

  const db = getDb();
  const invoices = await loadMonthInvoices(db, user.tenantId, month);

  if (!invoices) return err("Choose a month", 400);

  const { rows } = await db.query(
    `SELECT name, address, phone, email, "taxSettings", "paymentSettings" FROM tenants WHERE id = $1 LIMIT 1`,
    [user.tenantId],
  );
  const tenant = rows[0] || {};
  const stamp = gstPeriod(month);

  if (report === "gstr1") {
    const { json } = buildGstr1(invoices, normalizeTaxSettings(tenant.taxSettings), month);

    return new Response(JSON.stringify(json, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="gstr1-${stamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const zip = await buildAccountantPack({ invoices, tenant, month });

  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="gst-papers-${month}.zip"`,
      "Content-Length": String(zip.length),
      "Cache-Control": "no-store",
    },
  });
}

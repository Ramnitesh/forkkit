import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tenantHasInvoices } from "@/lib/orders/invoices";
import { rateSummaryCsv, salesRegisterCsv } from "@/lib/orders/invoice-export";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 20000;

/**
 * GET /api/business/invoices/export?from=YYYY-MM-DD&to=YYYY-MM-DD&report=register|rates
 *
 * CSV for the accountant: every document in the period (the sales register),
 * or the rate and HSN-wise summary. Needs the separate "invoices:export" grant
 * (owners and managers always have it).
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

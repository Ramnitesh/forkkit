import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { tokenHasPermission } from "@/lib/auth/permissions";
import { tenantHasInvoices } from "@/lib/orders/invoices";
import { isDocType } from "@/lib/orders/gst/doc-type";
import { loadReceivables, stateFor } from "@/lib/orders/invoice-receivables";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/business/invoices
 *
 * Invoice list for the dashboard. Supports ?q= (number or customer
 * phone), ?status=, ?payment=open|overdue, ?limit= (default 50, max 200).
 *
 * A business without the Invoices feature still sees its Receipts (they are
 * issued on every plan); the GST documents, filters and totals need the feature.
 */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "invoices", "read");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const hasInvoices = await tenantHasInvoices(user.tenantId);

    /* The Invoices page is part of the feature; without it there is nothing to list here. */
    if (!hasInvoices) return json({ hasInvoices: false, canExport: false, invoices: [] });

    const url = new URL(request.url);

    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit")) || 10, 1),
      100,
    );
    const page = Math.max(Number(url.searchParams.get("page")) || 1, 1);
    const offset = (page - 1) * limit;

    const q = String(url.searchParams.get("q") || "").trim();

    const status = String(url.searchParams.get("status") || "").trim();

    const params = [user.tenantId];

    let where = `"tenantId" = $1`;

    /* Without the feature: receipts only. */
    const scope = hasInvoices ? "" : ` AND "docType" = 'receipt'`;

    where += scope;

    if (q) {
      params.push(`%${q}%`);
      where += ` AND (number ILIKE $${params.length} OR customer->>'phone' LIKE $${params.length} OR buyer->>'gstin' ILIKE $${params.length})`;
    }

    const docType = String(url.searchParams.get("docType") || "").trim();
    const from = String(url.searchParams.get("from") || "").trim();
    const to = String(url.searchParams.get("to") || "").trim();

    if (hasInvoices && isDocType(docType)) {
      params.push(docType);
      where += ` AND "docType" = $${params.length}`;
    }

    /* issuedAt is an ISO string, so day bounds compare as text. */
    if (DAY.test(from)) {
      params.push(from);
      where += ` AND "issuedAt" >= $${params.length}`;
    }

    if (DAY.test(to)) {
      params.push(`${to}T23:59:59.999Z`);
      where += ` AND "issuedAt" <= $${params.length}`;
    }

    /* Payment filter: invoices with money still to collect ("open"), or past their due date. */
    const receivables = await loadReceivables(db, user.tenantId);
    const payment = String(url.searchParams.get("payment") || "").trim();

    if (payment === "open" || payment === "overdue") {
      params.push(receivables.open.filter((state) => payment === "open" || state.overdue).map((state) => state.id));
      where += ` AND id = ANY($${params.length}::text[])`;
    }

    if (status) {
      params.push(status);
      where += ` AND status = $${params.length}`;
    }

    const { rows } = await db.query(
      `
        SELECT
          id,
          "orderId",
          number,
          status,
          customer,
          subtotal,
          "deliveryFee",
          discount,
          total,
          mode,
          "issuedAt",
          "cancelledAt",
          "docType",
          "taxableValue",
          cgst,
          sgst,
          igst,
          "refInvoiceId",
          "customerId",
          "dueDate",
          buyer
        FROM invoices
        WHERE ${where}
        ORDER BY "issuedAt" DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, limit, offset],
    );

    const { rows: countRows } = await db.query(
      `SELECT COUNT(*)::int AS count FROM invoices WHERE ${where}`,
      params,
    );

    const { rows: totals } = await db.query(
      `
        SELECT
          COUNT(*) FILTER (WHERE "docType" <> 'credit_note')::int AS count,
          COALESCE(SUM(CASE WHEN "docType" = 'credit_note' THEN -total ELSE total END), 0) AS amount,
          COALESCE(SUM(CASE WHEN "docType" = 'credit_note' THEN -(cgst + sgst + igst) ELSE cgst + sgst + igst END), 0) AS gst,
          COALESCE(SUM(CASE WHEN "docType" = 'credit_note' THEN -"taxableValue" ELSE "taxableValue" END)
            FILTER (WHERE "docType" IN ('tax_invoice', 'credit_note')), 0) AS taxable
        FROM invoices
        WHERE "tenantId" = $1 AND status = 'issued'${scope}
      `,
      [user.tenantId],
    );

    const total = Number(countRows[0]?.count || 0);

    return json({
      hasInvoices,
      canExport: hasInvoices && tokenHasPermission(user, "invoices", "export"),
      invoices: rows.map((row) => ({ ...row, payment: stateFor(receivables, row) })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      summary: {
        count: Number(totals[0]?.count || 0),
        amount: Number(totals[0]?.amount || 0),
        gst: Number(totals[0]?.gst || 0),
        taxable: Number(totals[0]?.taxable || 0),
        outstanding: receivables.outstanding,
        overdueCount: receivables.overdueCount,
        overdueAmount: receivables.overdueAmount,
      },
    });
  } catch (e) {
    console.error("Invoices list error:", e);
    return err("Failed to load invoices", 500);
  }
}

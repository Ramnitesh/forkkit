import { monthBounds } from "./gstr1.js";

const MAX_ROWS = 5000;

/**
 * Every document a business issued in one month (India time), any type and
 * status, oldest first, with the number of the invoice a credit note reverses.
 * @returns {Promise<object[] | null>} null for a month that is not YYYY-MM
 */
export async function loadMonthInvoices(db, tenantId, month) {
  const bounds = monthBounds(month);

  if (!bounds) return null;

  const { rows } = await db.query(
    `
      SELECT i.*, ref.number AS "refInvoiceNumber"
      FROM invoices i
      LEFT JOIN invoices ref ON ref.id = i."refInvoiceId" AND ref."tenantId" = i."tenantId"
      WHERE i."tenantId" = $1 AND i."issuedAt" >= $2 AND i."issuedAt" <= $3
      ORDER BY i."issuedAt" ASC
      LIMIT ${MAX_ROWS}
    `,
    [tenantId, bounds.start, bounds.end],
  );

  return rows;
}

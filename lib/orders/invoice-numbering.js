import { DOC_TYPE_PREFIX } from "./gst/doc-type.js";
import { fiscalYearLabel } from "./gst/fiscal-year.js";

const TYPE_LETTER = { bill_of_supply: "B", receipt: "R", credit_note: "C" };

/**
 * The prefix of one series. Each document type has its own counter, so a
 * custom prefix must differ per type or two series would both print
 * HR/26-27/0001 (the unique number index then rejects the second one).
 * Tax invoices keep the plain prefix; the others add B, R or C.
 */
export function seriesPrefix(docType, prefix = "") {
  const base = String(prefix || "").trim();

  if (!base) return DOC_TYPE_PREFIX[docType] || "INV";

  const letter = TYPE_LETTER[docType];

  return letter ? `${base.slice(0, 3)}${letter}` : base;
}

/**
 * Next number in a tenant's series for one document type and financial year,
 * e.g. INV/26-27/0001 (16 characters at most: GST rule 46).
 *
 * The counter row is bumped with one atomic upsert, so two concurrent
 * completions never get the same number. Call it on the same client/transaction
 * as the invoice insert: if the insert rolls back, the number is not burned
 * and the series stays consecutive.
 */
export async function allocateInvoiceNumber(client, { tenantId, docType, prefix = "", date = new Date() }) {
  const fiscalYear = fiscalYearLabel(date);

  const { rows } = await client.query(
    `
      INSERT INTO invoice_sequences ("tenantId", "docType", "fiscalYear", "nextNumber")
      VALUES ($1, $2, $3, 2)
      ON CONFLICT ("tenantId", "docType", "fiscalYear")
      DO UPDATE SET "nextNumber" = invoice_sequences."nextNumber" + 1
      RETURNING "nextNumber" - 1 AS sequence
    `,
    [tenantId, docType, fiscalYear],
  );

  const head = seriesPrefix(docType, prefix);
  const number = `${head}/${fiscalYear}/${String(rows[0].sequence).padStart(4, "0")}`;

  return { number, fiscalYear };
}

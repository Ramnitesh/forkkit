#!/usr/bin/env node
/**
 * Brings invoices that existed before GST invoicing (migration 0018) in line
 * with the new model, and checks the new ones for problems.
 *
 * WHAT IT DOES (with --apply)
 * ---------------------------
 *   1. Fills `fiscalYear` (April to March, IST) from the day each invoice was
 *      issued, so old rows sort and export with the new ones.
 *   2. Repairs numbering counters (`invoice_sequences`) that sit at or behind a
 *      number already issued in the same series, so the next invoice can never
 *      repeat a number.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * --------------------------------
 * It does NOT turn old invoices into Tax Invoices. Migration 0018 gives every
 * existing row the document type "receipt", and that is the truth: before
 * GSTIN settings existed, no invoice carried a GSTIN, so none was a valid GST
 * document, whatever its heading said. Their numbers (INV-181126-0001) stay,
 * their amounts stay, and the single "GST (5%)" line some of them print still
 * prints. Issued documents are never rewritten; a customer who needs a tax
 * invoice for an old sale gets one from the Invoices page ("Issue tax
 * invoice"), which cancels the receipt and issues a new numbered document.
 *
 * WHAT IT ONLY REPORTS
 * --------------------
 * Tax invoices and credit notes whose parts do not add up to the total, with no
 * seller GSTIN, or charging both CGST/SGST and IGST; credit notes with no
 * original. Review them by hand.
 *
 * IDEMPOTENT: a second run finds nothing left to do.
 *
 * USAGE
 *   node --env-file=.env scripts/data/backfill-gst-invoices.mjs            (report only)
 *   node --env-file=.env scripts/data/backfill-gst-invoices.mjs --apply
 *   node --env-file=.env scripts/data/backfill-gst-invoices.mjs --tenant <slug>
 *
 * Run `npm run migrate` first: this needs the 0018 columns and tables.
 */

import {
  fiscalYearFor,
  integrityProblems,
  sequenceRepairs,
} from "../../lib/orders/invoice-backfill.js";

const argv = process.argv.slice(2);
const APPLY = argv.includes("--apply");
const tenantFlag = argv.indexOf("--tenant");
const TENANT_SLUG = tenantFlag === -1 ? null : argv[tenantFlag + 1];

const { default: pg } = await import("pg");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
});

try {
  const tenants = (
    await pool.query(
      TENANT_SLUG
        ? `SELECT id, slug FROM tenants WHERE slug = $1`
        : `SELECT id, slug FROM tenants`,
      TENANT_SLUG ? [TENANT_SLUG] : [],
    )
  ).rows;

  if (TENANT_SLUG && !tenants.length) {
    console.error(`No tenant with slug "${TENANT_SLUG}".`);
    process.exitCode = 1;
  }

  const slugById = new Map(tenants.map((tenant) => [tenant.id, tenant.slug]));
  const tenantIds = tenants.map((tenant) => tenant.id);

  const { rows: invoices } = await pool.query(
    `
      SELECT id, "tenantId", number, "docType", status, "issuedAt", "createdAt", "fiscalYear",
             seller, "taxableValue", cgst, sgst, igst, "roundOff", total, "refInvoiceId"
      FROM invoices
      WHERE "tenantId" = ANY($1::text[])
    `,
    [tenantIds],
  );

  const { rows: sequences } = await pool.query(
    `SELECT "tenantId", "docType", "fiscalYear", "nextNumber" FROM invoice_sequences WHERE "tenantId" = ANY($1::text[])`,
    [tenantIds],
  );

  /* 1. fiscal years */
  const missingYear = invoices
    .filter((invoice) => !invoice.fiscalYear)
    .map((invoice) => ({ id: invoice.id, year: fiscalYearFor(invoice) }))
    .filter((entry) => entry.year);

  /* 2. numbering counters */
  const repairs = sequenceRepairs(invoices, sequences);

  /* 3. problems, report only */
  const problems = invoices.flatMap((invoice) =>
    integrityProblems(invoice).map((problem) => ({ invoice, problem })),
  );

  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${invoices.length} invoices across ${tenants.length} tenant(s)\n`);
  console.log(`Fiscal year missing:      ${missingYear.length}`);
  console.log(`Counters to repair:       ${repairs.length}`);
  console.log(`Documents to review:      ${problems.length}\n`);

  for (const repair of repairs) {
    console.log(
      `  counter  ${slugById.get(repair.tenantId)}  ${repair.docType} ${repair.fiscalYear}: ${repair.from ?? "none"} -> ${repair.to}`,
    );
  }

  for (const { invoice, problem } of problems) {
    console.log(`  review   ${slugById.get(invoice.tenantId)}  ${invoice.number} (${invoice.docType}): ${problem}`);
  }

  if (!APPLY) {
    console.log("\nNothing was changed. Re-run with --apply to write the fixes above.");
  } else {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      if (missingYear.length) {
        await client.query(
          `
            UPDATE invoices AS i
            SET "fiscalYear" = v.year
            FROM unnest($1::text[], $2::text[]) AS v(id, year)
            WHERE i.id = v.id AND i."fiscalYear" IS NULL
          `,
          [missingYear.map((entry) => entry.id), missingYear.map((entry) => entry.year)],
        );
      }

      for (const repair of repairs) {
        await client.query(
          `
            INSERT INTO invoice_sequences ("tenantId", "docType", "fiscalYear", "nextNumber")
            VALUES ($1, $2, $3, $4)
            ON CONFLICT ("tenantId", "docType", "fiscalYear")
            DO UPDATE SET "nextNumber" = GREATEST(invoice_sequences."nextNumber", EXCLUDED."nextNumber")
          `,
          [repair.tenantId, repair.docType, repair.fiscalYear, repair.to],
        );
      }

      await client.query("COMMIT");
      console.log("\nDone.");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}

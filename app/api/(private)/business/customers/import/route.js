import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { importCustomers } from "@/lib/business/customer-import/commit";
import { MAX_IMPORT_ROWS, ROW_FIELDS, rowErrors } from "@/lib/business/customer-import/rows.mjs";

/** POST /api/business/customers/import: adds the customers reviewed on the upload screen. */
export async function POST(request) {
  const { user, error } = await requireModule(request, "customers", "customers");

  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.customerImport, body);
    if (invalid) return invalid;

    const sent = Array.isArray(body.rows) ? body.rows : [];
    if (!sent.length) return err("There is nothing to import.", 400);
    if (sent.length > MAX_IMPORT_ROWS) return err(`Import up to ${MAX_IMPORT_ROWS} customers at a time.`, 400);

    const rows = [];

    for (const entry of sent) {
      const row = {};
      for (const field of ROW_FIELDS) row[field] = String(entry?.[field] ?? "").trim().slice(0, 200);

      const problems = rowErrors(row);
      if (problems.length) return err(`${row.name || row.phone || "A row"}: ${problems[0]}`, 400);

      rows.push(row);
    }

    const result = await importCustomers(getDb(), { tenantId: user.tenantId, rows });

    return json(result, 201);
  } catch (e) {
    console.error("Customer import error:", e);
    return err("Failed to import customers", 500);
  }
}

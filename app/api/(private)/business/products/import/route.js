import { ensureSchema, getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { getCatalogEntitlement } from "@/lib/growth/plan-limits";
import { validateOutletForWrite } from "@/lib/business/outlets";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { ImportError, importProducts } from "@/lib/catalog/import/commit";
import { MAX_IMPORT_ROWS, ROW_FIELDS, rowErrors } from "@/lib/catalog/import/rows.mjs";

/** POST /api/business/products/import: saves the rows reviewed on the upload screen. */
export async function POST(request) {
  const { user, error } = await requirePermission(request, "products", "create");

  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.productImport, body);
    if (invalid) return invalid;

    const sent = Array.isArray(body.rows) ? body.rows : [];
    const rows = [];

    for (const entry of sent) {
      if (!entry || !["create", "update"].includes(entry.action)) continue;

      const row = { action: entry.action, productId: String(entry.productId || "") };
      for (const field of ROW_FIELDS) row[field] = String(entry[field] ?? "").trim().slice(0, 2000);

      const problems = rowErrors(row, row.action);
      if (row.action === "update" && !row.productId) problems.push("Product to update is missing");
      if (problems.length) return err(`${row.name || "A row"}: ${problems[0]}`, 400);

      rows.push(row);
    }

    if (!rows.length) return err("There is nothing to import.", 400);
    if (rows.length > MAX_IMPORT_ROWS) return err(`Import up to ${MAX_IMPORT_ROWS} products at a time.`, 400);

    if (rows.some((row) => row.action === "update")) {
      const { error: editError } = await requirePermission(request, "products", "edit");
      if (editError) return editError;
    }

    await ensureSchema();
    const db = getDb();

    if (
      rows.some((row) => row.barcode) &&
      !(await getTenantEnabledModules(user.tenantId)).includes("productBarcode")
    ) {
      return err("Enable the Product Barcode feature to import barcodes.", 403);
    }

    const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);
    if (!outletCheck.ok) return err(outletCheck.error, 400);

    const { rows: tenantRows } = await db.query(
      `SELECT template, industry, "storefrontSettings" FROM tenants WHERE id = $1 LIMIT 1`,
      [user.tenantId],
    );

    const result = await importProducts(db, {
      tenantId: user.tenantId,
      outletId: outletCheck.outlet ? outletCheck.outlet.id : null,
      labelKind: resolveProductLabel(tenantRows[0] || {}).kind,
      limits: await getCatalogEntitlement(user.tenantId),
      rows,
    });

    return json(result, 201);
  } catch (error) {
    if (error instanceof ImportError) return err(error.message, error.status, error.code);

    console.error("Product import error:", error);
    return err("Failed to import products", 500);
  }
}

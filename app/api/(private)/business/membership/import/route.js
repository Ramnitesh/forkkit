import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { importMemberships } from "@/lib/growth/membership-import/commit";
import { MAX_IMPORT_ROWS, ROW_FIELDS, planSpecErrors, rowErrors } from "@/lib/growth/membership-import/rows.mjs";

/**
 * POST /api/business/membership/import: enrolls the reviewed rows as individual members of the
 * plan named on each row. newPlans holds the price, validity and discount for plans to create.
 */
export async function POST(request) {
  const { user, error } = await requireModule(request, "membership", "membership");

  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.membershipImport, body);
    if (invalid) return invalid;

    const idempotencyKey = String(body.idempotencyKey || "").trim().slice(0, 100);
    const sent = Array.isArray(body.rows) ? body.rows : [];

    if (!idempotencyKey) return err("idempotencyKey is required", 400);
    if (!sent.length) return err("There is nothing to import.", 400);
    if (sent.length > MAX_IMPORT_ROWS) return err(`Import up to ${MAX_IMPORT_ROWS} members at a time.`, 400);

    const rows = [];

    for (const entry of sent) {
      const row = {};
      for (const field of ROW_FIELDS) row[field] = String(entry?.[field] ?? "").trim().slice(0, 200);

      const problems = rowErrors(row);
      if (problems.length) return err(`${row.name || row.phone || "A row"}: ${problems[0]}`, 400);

      rows.push(row);
    }

    const newPlans = [];

    for (const entry of Array.isArray(body.newPlans) ? body.newPlans.slice(0, 200) : []) {
      const spec = {
        name: String(entry?.name ?? "").trim().slice(0, 200),
        price: String(entry?.price ?? ""),
        durationDays: String(entry?.durationDays ?? ""),
        discountPercent: String(entry?.discountPercent ?? ""),
      };
      const problems = planSpecErrors(spec);
      if (problems.length) return err(`${spec.name || "A new plan"}: ${problems[0]}`, 400);

      newPlans.push(spec);
    }

    const result = await importMemberships({
      tenantId: user.tenantId,
      rows,
      newPlans,
      idempotencyKey,
      createdBy: user.userId,
    });

    return json(result, 201);
  } catch (e) {
    console.error("Membership import error:", e);
    return err("Failed to import members", 500);
  }
}

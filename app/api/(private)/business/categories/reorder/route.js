import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/** PUT /api/business/categories/reorder */
export async function PUT(request) {
  const db = getDb();
  const { user, error } = await requirePermission(request, "products", "edit");
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const invalid = refuseBody(privateBodies.categoryOrder, body);
  if (invalid) return invalid;
  const order = Array.isArray(body?.order) ? body.order : null;

  if (!order || order.length === 0) {
    return err("Missing order", 400);
  }

  const seen = new Set();
  for (const item of order) {
    const id = String(item?.id || "").trim();
    const orderIndex = Number(item?.orderIndex);
    if (!id || !Number.isFinite(orderIndex) || orderIndex < 1) {
      return err("Invalid order payload", 400);
    }
    if (seen.has(id)) return err("Duplicate category in order", 400);
    seen.add(id);
  }

  const ids = order.map((item) => String(item.id));
  const { rows: existing } = await db.query(
    `
      SELECT id
      FROM categories
      WHERE "tenantId" = $1 AND id = ANY($2::text[])
    `,
    [user.tenantId, ids],
  );

  if (existing.length !== ids.length) {
    return err("One or more categories not found", 400);
  }

  const client = typeof db.connect === "function" ? await db.connect() : db;
  const run = client.query ? client.query.bind(client) : db.query.bind(db);
  const release = client.release ? client.release.bind(client) : null;

  try {
    if (client.query) await run("BEGIN");
    for (const item of order) {
      await run(
        `
          UPDATE categories
          SET "orderIndex" = $1
          WHERE id = $2 AND "tenantId" = $3
        `,
        [Number(item.orderIndex), String(item.id), user.tenantId],
      );
    }
    if (client.query) await run("COMMIT");
  } catch (e) {
    if (client.query) {
      try { await run("ROLLBACK"); } catch {}
    }
    throw e;
  } finally {
    if (release) release();
  }

  return json({ success: true });
}

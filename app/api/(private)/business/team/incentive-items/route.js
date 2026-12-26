import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { withDisplayName } from "@/lib/catalog/display-names";

const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/**
 * GET /api/business/team/incentive-items - the products, services and categories
 * the owner can pick from when limiting an incentive to selected items.
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, "teams", null, "read", TEAM_OWNER_ROLES);
  if (error) return error;

  try {
    const { rows } = await getDb().query(
      `SELECT pr.id, pr.name, pr."categoryId", c.name AS "categoryName"
         FROM products pr
         LEFT JOIN categories c ON c.id = pr."categoryId" AND c."tenantId" = pr."tenantId"
        WHERE pr."tenantId" = $1
        ORDER BY c.name NULLS LAST, pr.name`,
      [user.tenantId],
    );
    const categories = [];

    for (const row of rows) {
      if (row.categoryId && !categories.some((category) => category.id === row.categoryId)) {
        categories.push({ id: row.categoryId, name: withDisplayName({ name: row.categoryName }).name });
      }
    }

    return json({
      products: rows.map((row) => ({
        id: row.id,
        name: withDisplayName({ name: row.name }).name,
        categoryId: row.categoryId,
      })),
      categories,
    });
  } catch (e) {
    console.error("Incentive items error:", e);
    return err("Failed to load items", 500);
  }
}

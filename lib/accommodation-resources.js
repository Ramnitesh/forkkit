import { v4 as uuid } from "uuid";

import {
  ACCOMMODATION_RESOURCE_LIMIT,
  getDefaultAccommodationResources,
  isAccommodationBusiness,
} from "./accommodation.js";

/**
 * Seed the two starter room types for a newly created hotel / guest house.
 *
 * Idempotent: a property that already has any resource rows is left alone, so
 * this is safe to call on signup, on a platform business-type change, and on
 * retries. Runs on the caller's transaction/client.
 */
export async function seedDefaultAccommodationResources(
  db,
  tenantId,
  { template, industry } = {},
) {
  if (!tenantId || !isAccommodationBusiness({ template, industry })) {
    return { created: 0 };
  }

  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS count FROM resources WHERE "tenantId" = $1`,
    [tenantId],
  );

  if (Number(rows[0]?.count || 0) > 0) {
    return { created: 0 };
  }

  const defaults = getDefaultAccommodationResources({
    template,
    industry,
  }).slice(0, ACCOMMODATION_RESOURCE_LIMIT);

  const createdAt = new Date().toISOString();

  let orderIndex = 1;

  for (const resource of defaults) {
    await db.query(
      `
        INSERT INTO resources (
          id, "tenantId", name, type, zone, capacity, "stockQty", price,
          images, description, amenities, "orderIndex", "isActive", "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::jsonb, $12, true, $13)
      `,
      [
        uuid(),
        tenantId,
        resource.name,
        resource.type || "room",
        resource.zone || null,
        Math.max(1, Math.trunc(Number(resource.capacity || 1))),
        Math.max(1, Math.trunc(Number(resource.stockQty || 1))),
        Math.max(0, Number(resource.price || 0) || 0),
        JSON.stringify(resource.images || []),
        resource.description || null,
        JSON.stringify(resource.amenities || []),
        orderIndex++,
        createdAt,
      ],
    );
  }

  return { created: defaults.length };
}

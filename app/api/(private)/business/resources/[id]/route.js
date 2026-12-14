import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { isAccommodationBusiness } from "@/lib/bookings/accommodation";
import {
  normalizeResourceAmenities,
  normalizeResourceDescription,
} from "@/lib/bookings/resource-details";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const RESOURCE_TYPES = [
  "table",
  "room",
  "bed",
  "seat",
  "parking",
  "workstation",
  "chair",
  "other",
];

/**
 * Resource writes are gated by the bookings add-on, except for hotels and
 * guest houses, which manage their rooms without it.
 */
async function canManageResources(db, tenantId) {
  const { rows } = await db.query(
    `SELECT template, industry FROM tenants WHERE id = $1 LIMIT 1`,
    [tenantId],
  );

  if (isAccommodationBusiness(rows[0])) return true;

  const modules = await getTenantEnabledModules(tenantId);

  return modules.includes("bookings");
}

/**
 * PATCH /api/business/resources/:id - rename, retype, move zones,
 * change capacity or toggle availability.
 */
export async function PATCH(request, { params }) {
  const { user, error } = await requirePermission(request, "resources", "edit");

  if (error) return error;

  try {
    const db = getDb();

    if (!(await canManageResources(db, user.tenantId))) {
      return err("Enable Bookings, Appointments & Resources to manage resources", 403);
    }

    const { id } = await params;

    const body = await request.json();
    const invalid = refuseBody(privateBodies.resource, body);
    if (invalid) return invalid;

    const setParts = [];

    const values = [];

    let index = 1;

    if (body.name !== undefined) {
      const name = String(body.name || "").trim();

      if (!name) return err("Name cannot be empty", 400);

      setParts.push(`"name"=$${index++}`);
      values.push(name);
    }

    if (body.type !== undefined) {
      const type = String(body.type || "").trim().toLowerCase();

      if (!RESOURCE_TYPES.includes(type)) {
        return err("Invalid resource type", 400);
      }

      setParts.push(`"type"=$${index++}`);
      values.push(type);
    }

    if (body.zone !== undefined) {
      setParts.push(`"zone"=$${index++}`);
      values.push(String(body.zone || "").trim() || null);
    }

    if (body.description !== undefined) {
      setParts.push(`"description"=$${index++}`);
      values.push(normalizeResourceDescription(body.description));
    }

    if (body.amenities !== undefined) {
      setParts.push(`"amenities"=$${index++}::jsonb`);
      values.push(JSON.stringify(normalizeResourceAmenities(body.amenities)));
    }

    if (body.capacity !== undefined) {
      setParts.push(`"capacity"=$${index++}`);
      values.push(Math.max(1, Math.trunc(Number(body.capacity || 1))));
    }

    if (body.stockQty !== undefined) {
      setParts.push(`"stockQty"=$${index++}`);
      values.push(Math.max(1, Math.trunc(Number(body.stockQty || 1))));
    }

    if (body.price !== undefined) {
      setParts.push(`"price"=$${index++}`);
      values.push(Math.max(0, Number(body.price || 0) || 0));
    }

    if (body.images !== undefined) {
      const images = Array.isArray(body.images)
        ? body.images
            .filter((src) => typeof src === "string" && src.trim())
            .map((src) => src.trim())
            .slice(0, 8)
        : [];

      setParts.push(`"images"=$${index++}::jsonb`);
      values.push(JSON.stringify(images));
    }

    if (body.isActive !== undefined) {
      setParts.push(`"isActive"=$${index++}`);
      values.push(Boolean(body.isActive));
    }

    if (body.orderIndex !== undefined) {
      setParts.push(`"orderIndex"=$${index++}`);
      values.push(Math.max(0, Math.trunc(Number(body.orderIndex || 0))));
    }

    if (!setParts.length) {
      return err("Nothing to update", 400);
    }

    values.push(id, user.tenantId);

    const { rows } = await db.query(
      `
        UPDATE resources
        SET ${setParts.join(", ")}
        WHERE id = $${values.length - 1}
          AND "tenantId" = $${values.length}
        RETURNING id, name, type, zone, capacity, "stockQty", price, images, description, amenities, "isActive", "orderIndex"
      `,
      values,
    );

    if (!rows[0]) {
      return err("Resource not found", 404);
    }

    return json({ success: true, resource: rows[0] });
  } catch (e) {
    console.error("Resource update error:", e);
    return err("Failed to update resource", 500);
  }
}

/**
 * DELETE /api/business/resources/:id - remove a resource. Existing
 * bookings keep working (resourceId is SET NULL on delete).
 */
export async function DELETE(request, { params }) {
  const { user, error } = await requirePermission(request, "resources", "delete");

  if (error) return error;

  try {
    const db = getDb();

    if (!(await canManageResources(db, user.tenantId))) {
      return err("Enable Bookings, Appointments & Resources to manage resources", 403);
    }

    const { id } = await params;

    const { rows } = await db.query(
      `
        DELETE FROM resources
        WHERE id = $1 AND "tenantId" = $2
        RETURNING id
      `,
      [id, user.tenantId],
    );

    if (!rows[0]) {
      return err("Resource not found", 404);
    }

    return json({ success: true });
  } catch (e) {
    console.error("Resource delete error:", e);
    return err("Failed to delete resource", 500);
  }
}

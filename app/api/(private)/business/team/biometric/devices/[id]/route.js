import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const ROLES = ["owner", "manager", "super_admin"];

/** PATCH - rename, move to another outlet, or pause a device. Body { name?, outletId?, isActive? } */
export async function PATCH(request, { params }) {
  const { user, error } = await requireModule(request, BIOMETRIC_ATTENDANCE_KEY, null, "read", ROLES);
  if (error) return error;

  try {
    const { id } = await params;
    const body = await request.json();
    const invalid = refuseBody(privateBodies.biometricDevice, body);
    if (invalid) return invalid;

    const db = getDb();
    const sets = [];
    const values = [id, user.tenantId];

    if (typeof body.name === "string" && body.name.trim()) {
      values.push(body.name.trim());
      sets.push(`name = $${values.length}`);
    }

    if (typeof body.isActive === "boolean") {
      values.push(body.isActive);
      sets.push(`active = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, "outletId")) {
      const outletId = String(body.outletId || "").trim() || null;

      if (outletId) {
        const { rows } = await db.query(
          `SELECT id FROM outlets WHERE id = $1 AND "tenantId" = $2`,
          [outletId, user.tenantId],
        );
        if (!rows.length) return err("Outlet not found", 404);
      }

      values.push(outletId);
      sets.push(`"outletId" = $${values.length}`);
    }

    if (!sets.length) return err("Nothing to update", 400);

    const { rowCount } = await db.query(
      `UPDATE attendance_devices SET ${sets.join(", ")} WHERE id = $1 AND "tenantId" = $2`,
      values,
    );

    if (!rowCount) return err("Device not found", 404);

    return json({ success: true });
  } catch (e) {
    console.error("Update device error:", e);
    return err("Failed to update device", 500);
  }
}

/** DELETE - remove a device and its punch log (attendance already recorded stays). */
export async function DELETE(request, { params }) {
  const { user, error } = await requireModule(request, BIOMETRIC_ATTENDANCE_KEY, null, "read", ROLES);
  if (error) return error;

  try {
    const { id } = await params;

    const { rowCount } = await getDb().query(
      `DELETE FROM attendance_devices WHERE id = $1 AND "tenantId" = $2`,
      [id, user.tenantId],
    );

    if (!rowCount) return err("Device not found", 404);

    return json({ success: true });
  } catch (e) {
    console.error("Delete device error:", e);
    return err("Failed to delete device", 500);
  }
}

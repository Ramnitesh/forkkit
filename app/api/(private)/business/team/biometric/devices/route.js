import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

const ROLES = ["owner", "manager", "super_admin"];

const SERIAL_RE = /^[A-Za-z0-9]{4,40}$/;

/** GET /api/business/team/biometric/devices - registered fingerprint devices. */
export async function GET(request) {
  const { user, error } = await requireModule(request, BIOMETRIC_ATTENDANCE_KEY, null, "read", ROLES);
  if (error) return error;

  try {
    const { rows } = await getDb().query(
      `
        SELECT d.id, d.name, d."serialNumber", d."outletId", o.name AS "outletName",
               d.active, d."lastSeenAt", d."lastPunchAt"
        FROM attendance_devices d
        LEFT JOIN outlets o ON o.id = d."outletId"
        WHERE d."tenantId" = $1
        ORDER BY d."createdAt" ASC
      `,
      [user.tenantId],
    );

    return json({ devices: rows });
  } catch (e) {
    console.error("Biometric devices error:", e);
    return err("Failed to load devices", 500);
  }
}

/** POST - register a device by the serial number printed on it. Body { name, serialNumber, outletId? } */
export async function POST(request) {
  const { user, error } = await requireModule(request, BIOMETRIC_ATTENDANCE_KEY, null, "read", ROLES);
  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.biometricDevice, body);
    if (invalid) return invalid;

    const name = String(body.name || "").trim();
    const serialNumber = String(body.serialNumber || "").trim();
    const outletId = String(body.outletId || "").trim() || null;

    if (!name) return err("Device name is required", 400);
    if (!SERIAL_RE.test(serialNumber)) {
      return err("Enter the serial number printed on the device", 400);
    }

    const db = getDb();

    if (outletId) {
      const { rows } = await db.query(
        `SELECT id FROM outlets WHERE id = $1 AND "tenantId" = $2`,
        [outletId, user.tenantId],
      );
      if (!rows.length) return err("Outlet not found", 404);
    }

    const { rows } = await db.query(
      `
        INSERT INTO attendance_devices (id, "tenantId", "outletId", name, "serialNumber", "createdAt")
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT ("serialNumber") DO NOTHING
        RETURNING id
      `,
      [uuid(), user.tenantId, outletId, name, serialNumber, new Date().toISOString()],
    );

    /* Same message whoever owns it, so serials cannot be probed. */
    if (!rows.length) return err("That serial number cannot be registered", 409);

    return json({ success: true, id: rows[0].id }, 201);
  } catch (e) {
    console.error("Register device error:", e);
    return err("Failed to register device", 500);
  }
}

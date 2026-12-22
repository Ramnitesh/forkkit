import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import {
  MAX_IMPORT_PUNCHES,
  parseAttLog,
} from "@/lib/business/biometric-attendance";
import { recordPunches } from "@/lib/business/biometric-ingest";

const ROLES = ["owner", "manager", "super_admin"];

/**
 * POST /api/business/team/biometric/devices/:id/import
 *
 * For devices that cannot push (USB-only models such as the ZKTeco LX50): the
 * owner uploads the attendance file exported to a USB drive. The screen sends
 * it in slices; each slice goes through the same rules as a live punch, and
 * importing a slice twice stores nothing new.
 *
 * Body: { punchFile } - tab-separated lines "PIN  YYYY-MM-DD HH:MM:SS ..."
 */
export async function POST(request, { params }) {
  const { user, error } = await requireModule(
    request,
    BIOMETRIC_ATTENDANCE_KEY,
    null,
    "read",
    ROLES,
  );
  if (error) return error;

  try {
    const { id } = await params;
    const body = await request.json();
    const invalid = refuseBody(privateBodies.biometricImport, body);
    if (invalid) return invalid;

    const db = getDb();

    const { rows } = await db.query(
      `SELECT id, "tenantId" FROM attendance_devices WHERE id = $1 AND "tenantId" = $2`,
      [id, user.tenantId],
    );

    if (!rows[0]) return err("Device not found", 404);

    const punches = parseAttLog(body.punchFile, MAX_IMPORT_PUNCHES);

    if (!punches.length) {
      return err("No attendance lines found in this file", 400);
    }

    const { stored, unmatched } = await recordPunches(db, rows[0], punches);

    await db.query(
      `UPDATE attendance_devices SET "lastPunchAt" = $2 WHERE id = $1`,
      [id, new Date().toISOString()],
    );

    return json({
      read: punches.length,
      stored,
      duplicates: punches.length - stored,
      unmatched,
    });
  } catch (e) {
    console.error("Import punches error:", e);
    return err("Failed to import attendance", 500);
  }
}

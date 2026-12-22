import { getDb } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { BIOMETRIC_ATTENDANCE_KEY } from "@/lib/business/modules";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { replayUnmatchedPunches } from "@/lib/business/biometric-ingest";

const ROLES = ["owner", "manager", "super_admin"];

const PIN_RE = /^[A-Za-z0-9]{1,32}$/;

/**
 * GET - each member's device PIN, plus PINs the devices have sent that no
 * member owns yet (so they can be mapped).
 */
export async function GET(request) {
  const { user, error } = await requireModule(request, BIOMETRIC_ATTENDANCE_KEY, null, "read", ROLES);
  if (error) return error;

  try {
    const db = getDb();

    const [members, unmatched] = await Promise.all([
      db.query(
        `
          SELECT id, name, role, "biometricPin"
          FROM users
          WHERE "tenantId" = $1 AND "isActive" != false
          ORDER BY name ASC
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT "devicePin" AS pin, COUNT(*)::int AS punches, MAX("punchedAt") AS "lastPunchAt"
          FROM attendance_punches
          WHERE "tenantId" = $1 AND "userId" IS NULL
          GROUP BY "devicePin"
          ORDER BY MAX("punchedAt") DESC
          LIMIT 50
        `,
        [user.tenantId],
      ),
    ]);

    return json({ members: members.rows, unmatched: unmatched.rows });
  } catch (e) {
    console.error("Biometric pins error:", e);
    return err("Failed to load fingerprint IDs", 500);
  }
}

/** PATCH - set or clear one member's device PIN. Body { userId, biometricPin } ("" clears). */
export async function PATCH(request) {
  const { user, error } = await requireModule(request, BIOMETRIC_ATTENDANCE_KEY, null, "read", ROLES);
  if (error) return error;

  try {
    const body = await request.json();
    const invalid = refuseBody(privateBodies.biometricPin, body);
    if (invalid) return invalid;

    const userId = String(body.userId || "");
    const pin = String(body.biometricPin || "").trim();

    if (!userId) return err("userId is required", 400);
    if (pin && !PIN_RE.test(pin)) {
      return err("Fingerprint ID must be letters or numbers only", 400);
    }

    const db = getDb();

    const { rows: taken } = pin
      ? await db.query(
          `SELECT id FROM users WHERE "tenantId" = $1 AND "biometricPin" = $2 AND id != $3`,
          [user.tenantId, pin, userId],
        )
      : { rows: [] };

    if (taken.length) {
      return err("That fingerprint ID is already used by someone else", 409);
    }

    const { rowCount } = await db.query(
      `UPDATE users SET "biometricPin" = $3 WHERE id = $1 AND "tenantId" = $2`,
      [userId, user.tenantId, pin || null],
    );

    if (!rowCount) return err("Member not found", 404);

    const replayed = pin
      ? await replayUnmatchedPunches(db, user.tenantId, pin, userId)
      : 0;

    return json({ success: true, replayed });
  } catch (e) {
    console.error("Set fingerprint ID error:", e);
    return err("Failed to save fingerprint ID", 500);
  }
}

import { getDb } from "@/lib/core/mongodb";
import { json, err } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import { generateLoginPin } from "@/lib/auth/generate-login-pin";
import { hashLoginPin } from "@/lib/auth/login-pin";

const TEAM_OWNER_ROLES = ["owner", "super_admin"];

/**
 * POST /api/business/team/:id/pin - the owner generates a new login PIN for a staff
 * member or manager. The PIN is returned once and only its hash is kept. A lockout
 * from wrong attempts is cleared. The member can change it from their own profile.
 */
export async function POST(request, { params }) {
  const { user, error } = await requireModule(request, "teams", null, "read", TEAM_OWNER_ROLES);
  if (error) return error;

  try {
    const { id } = await params;

    if (id === user.userId) return err("Set your own PIN from your profile", 400);

    const pin = generateLoginPin();

    const { rowCount } = await getDb().query(
      `
        UPDATE users
        SET "loginPinHash" = $1, "loginPinFailedAttempts" = 0, "loginPinLockedUntil" = NULL
        WHERE id = $2 AND "tenantId" = $3 AND role IN ('staff', 'manager')
      `,
      [hashLoginPin(pin), id, user.tenantId],
    );

    if (!rowCount) return err("Member not found", 404);

    const response = json({ pin });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (e) {
    console.error("Team PIN generation error:", e);
    return err("Unable to generate a PIN", 500);
  }
}

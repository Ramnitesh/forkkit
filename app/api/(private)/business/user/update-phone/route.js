import { getDb, ensureSchema } from "@/lib/core/mongodb";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireAuth, BUSINESS_WRITE_ROLES } from "@/api/_lib/auth";
import { normalizePhone, phoneLookupValues } from "@/lib/core/phone";
import { verifyLoginOtp } from "@/lib/auth/phone-auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/**
 * POST /api/business/user/update-phone
 *
 * Changes the authenticated user's mobile number only after the new number has
 * passed a Supabase phone OTP check. The plain profile PUT deliberately does
 * not accept phone changes, so a signed-in user cannot claim a number they do
 * not control.
 */
export async function POST(request) {
  const db = getDb();

  await ensureSchema();

  const { user, error } = await requireAuth(request, BUSINESS_WRITE_ROLES);

  if (error) return error;

  const body = await request.json();
  const invalid = refuseBody(privateBodies.phoneChange, body);
  if (invalid) return invalid;
  const phone = normalizePhone(body.phone);
  const code = String(body.code || "").replace(/\D/g, "");

  if (!phone) {
    return err("Enter a valid mobile number", 400);
  }

  if (code.length !== 6) {
    return err("Enter the 6-digit OTP", 400);
  }

  const { rows: taken } = await db.query(
    `
      SELECT id
      FROM users
      WHERE phone = ANY($1::text[]) AND id <> $2
      LIMIT 1
    `,
    [phoneLookupValues(phone), user.userId],
  );

  if (taken.length) {
    return err("This mobile number is already in use", 409);
  }

  try {
    await verifyLoginOtp(phone, code);
  } catch (otpError) {
    console.error("Profile phone OTP verification failed:", otpError);
    return err("Invalid or expired OTP", 401);
  }

  await db.query(`UPDATE users SET "phone"=$1 WHERE id=$2`, [
    phone,
    user.userId,
  ]);

  const { rows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        email,
        name,
        phone,
        role,
        "partnerAccountId"
      FROM users
      WHERE id=$1
    `,
    [user.userId],
  );

  return json({ success: true, user: rows[0] });
}

import { phoneLookupValues } from "../core/phone.js";
import { isActivePlatformAdmin } from "../auth/permissions.js";

export async function findActivePlatformAdminByPhone(db, phone) {
  const { rows } = await db.query(
    `
      SELECT id, "tenantId", role, "isActive"
      FROM users
      WHERE phone = ANY($1::text[])
        AND role = 'admin'
        AND "tenantId" IS NULL
        AND "isActive" IS NOT FALSE
      LIMIT 1
    `,
    [phoneLookupValues(phone)],
  );

  const user = rows[0] || null;
  return isActivePlatformAdmin(user) ? user : null;
}

export async function findPlatformAdminLoginUserByPhone(db, phone) {
  const { rows } = await db.query(
    `
      SELECT
        id,
        "tenantId",
        email,
        name,
        phone,
        role,
        "platformPermissions",
        "isActive",
        "loginPinHash",
        "loginPinLockedUntil"
      FROM users
      WHERE phone = ANY($1::text[])
        AND role = 'admin'
        AND "tenantId" IS NULL
      LIMIT 1
    `,
    [phoneLookupValues(phone)],
  );

  const user = rows[0] || null;
  return isActivePlatformAdmin(user) ? user : null;
}

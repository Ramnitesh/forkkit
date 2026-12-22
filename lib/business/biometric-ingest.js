import { v4 as uuid } from "uuid";

import { applyPunch } from "@/lib/business/biometric-attendance";

/*
 * Database side of fingerprint-device attendance: store each punch once and
 * fold it into `staff_attendance`. Punches whose device PIN is not mapped to a
 * staff member yet are kept with a NULL "userId" and replayed once it is.
 */

async function foldIntoAttendance(db, tenantId, userId, punch) {
  const { rows } = await db.query(
    `
      SELECT "checkIn", "checkOut"
      FROM staff_attendance
      WHERE "tenantId" = $1 AND "userId" = $2 AND date = $3
      LIMIT 1
    `,
    [tenantId, userId, punch.date],
  );

  const next = applyPunch(rows[0], punch.time);

  if (!next.changed) return;

  await db.query(
    `
      INSERT INTO staff_attendance (
        id, "tenantId", "userId", date, status, "checkIn", "checkOut", note, "createdAt"
      )
      VALUES ($1, $2, $3, $4, 'present', $5, $6, 'biometric', $7)
      ON CONFLICT ("userId", date)
      DO UPDATE SET
        status = 'present',
        "checkIn" = EXCLUDED."checkIn",
        "checkOut" = EXCLUDED."checkOut",
        note = 'biometric'
    `,
    [
      uuid(),
      tenantId,
      userId,
      punch.date,
      next.checkIn,
      next.checkOut,
      new Date().toISOString(),
    ],
  );
}

/** Store parsed punches from one device. Returns counts for logging. */
export async function recordPunches(db, device, punches) {
  const users = new Map();
  let stored = 0;
  let unmatched = 0;

  for (const punch of punches) {
    if (!users.has(punch.pin)) {
      const { rows } = await db.query(
        `SELECT id FROM users WHERE "tenantId" = $1 AND "biometricPin" = $2 LIMIT 1`,
        [device.tenantId, punch.pin],
      );
      users.set(punch.pin, rows[0]?.id || null);
    }

    const userId = users.get(punch.pin);

    const { rows: inserted } = await db.query(
      `
        INSERT INTO attendance_punches (
          id, "tenantId", "deviceId", "devicePin", "userId", "punchedAt", raw, "createdAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT ("deviceId", "devicePin", "punchedAt") DO NOTHING
        RETURNING id
      `,
      [
        uuid(),
        device.tenantId,
        device.id,
        punch.pin,
        userId,
        punch.punchedAt,
        punch.raw,
        new Date().toISOString(),
      ],
    );

    if (!inserted.length) continue;

    stored += 1;

    if (userId) await foldIntoAttendance(db, device.tenantId, userId, punch);
    else unmatched += 1;
  }

  return { stored, unmatched };
}

/** After a PIN is mapped to a member, apply the punches kept for it. */
export async function replayUnmatchedPunches(db, tenantId, pin, userId) {
  const { rows } = await db.query(
    `
      UPDATE attendance_punches
      SET "userId" = $3
      WHERE "tenantId" = $1 AND "devicePin" = $2 AND "userId" IS NULL
      RETURNING "punchedAt"
    `,
    [tenantId, pin, userId],
  );

  const punches = rows
    .map((r) => r.punchedAt)
    .sort()
    .map((stamp) => ({ date: stamp.slice(0, 10), time: stamp.slice(11, 16) }));

  for (const punch of punches) {
    await foldIntoAttendance(db, tenantId, userId, punch);
  }

  return punches.length;
}

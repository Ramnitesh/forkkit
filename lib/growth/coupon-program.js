/*
 * The tenant's coupon program: its settings and the feature key that gates it.
 */
import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import {
  DEFAULT_PROGRAM,
  normalizeAmount,
  normalizeQualifiesOn,
  normalizeWindowDays,
} from "./coupon-rules.js";

/** The feature key that gates this module in the Features catalog. */
export const COUPON_FEATURE_KEY = "coupons";

/** Map a `coupon_programs` row to the API shape. */
function mapProgramRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    tenantId: row.tenantId,
    isActive: Boolean(row.isActive),
    sharerRewardAmount: Number(row.sharerRewardAmount || 0),
    redeemerRewardAmount: Number(row.redeemerRewardAmount || 0),
    minOrderValue: Number(row.minOrderValue || 0),
    attributionWindowDays: Number(row.attributionWindowDays || 0),
    qualifiesOn: normalizeQualifiesOn(row.qualifiesOn),
    requirePaid: Boolean(row.requirePaid),
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

/** The tenant's program, or null if they have never opened the panel. */
export async function getProgram(tenantId, db = null) {
  if (!tenantId) return null;
  await ensureSchema();

  const exec = db || getDb();

  const { rows } = await exec.query(
    `
      SELECT *
      FROM coupon_programs
      WHERE "tenantId" = $1
      LIMIT 1
    `,
    [tenantId],
  );

  return mapProgramRow(rows[0]);
}

/** The tenant's program, creating a defaults row on first use. */
export async function getOrCreateProgram(tenantId, db = null) {
  await ensureSchema();

  const existing = await getProgram(tenantId, db);
  if (existing) return existing;

  const exec = db || getDb();
  const now = new Date().toISOString();

  /* Two concurrent first-opens can race here; the unique index on
     tenantId decides the winner and the loser just re-reads. */
  await exec
    .query(
      `
        INSERT INTO coupon_programs (
          id, "tenantId", "isActive",
          "sharerRewardAmount", "redeemerRewardAmount",
          "minOrderValue", "attributionWindowDays",
          "qualifiesOn", "requirePaid", "createdAt", "updatedAt"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
        ON CONFLICT ("tenantId") DO NOTHING
      `,
      [
        uuid(),
        tenantId,
        DEFAULT_PROGRAM.isActive,
        DEFAULT_PROGRAM.sharerRewardAmount,
        DEFAULT_PROGRAM.redeemerRewardAmount,
        DEFAULT_PROGRAM.minOrderValue,
        DEFAULT_PROGRAM.attributionWindowDays,
        DEFAULT_PROGRAM.qualifiesOn,
        DEFAULT_PROGRAM.requirePaid,
        now,
      ],
    )
    .catch((error) => {
      /* 23505 = unique violation. Anything else is real. */
      if (error?.code !== "23505") throw error;
    });

  return getProgram(tenantId, db);
}

/**
 * Update the tenant's program settings.
 *
 * Only the keys present in `patch` are touched, and every one is clamped,
 * so a hand-crafted request cannot store a negative reward or a
 * non-numeric minimum.
 */
export async function saveProgram(tenantId, patch = {}) {
  await ensureSchema();

  await getOrCreateProgram(tenantId);

  const db = getDb();
  const setParts = [];
  const values = [];

  const push = (sql, value) => {
    values.push(value);
    setParts.push(`${sql} = $${values.length}`);
  };

  if (patch.isActive !== undefined) push('"isActive"', Boolean(patch.isActive));

  if (patch.sharerRewardAmount !== undefined) {
    push('"sharerRewardAmount"', normalizeAmount(patch.sharerRewardAmount));
  }

  if (patch.redeemerRewardAmount !== undefined) {
    push('"redeemerRewardAmount"', normalizeAmount(patch.redeemerRewardAmount));
  }

  if (patch.minOrderValue !== undefined) {
    push('"minOrderValue"', normalizeAmount(patch.minOrderValue));
  }

  if (patch.attributionWindowDays !== undefined) {
    push('"attributionWindowDays"', normalizeWindowDays(patch.attributionWindowDays));
  }

  if (patch.qualifiesOn !== undefined) {
    push('"qualifiesOn"', normalizeQualifiesOn(patch.qualifiesOn));
  }

  if (patch.requirePaid !== undefined) push('"requirePaid"', Boolean(patch.requirePaid));

  if (!setParts.length) return { ok: false, error: "Nothing to update" };

  values.push(new Date().toISOString());
  const updatedAtParam = `$${values.length}`;
  values.push(tenantId);

  await db.query(
    `
      UPDATE coupon_programs
      SET ${setParts.join(", ")}, "updatedAt" = ${updatedAtParam}
      WHERE "tenantId" = $${values.length}
    `,
    values,
  );

  return { ok: true, program: await getProgram(tenantId) };
}

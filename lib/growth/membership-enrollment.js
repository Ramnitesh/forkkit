/*
 * Joining and leaving a plan: enrolment, duplicate clean-up, cancel and delete.
 */
import { recordMembershipPayment } from "./membership-payments.js";
import { carryOverdraft } from "@/lib/growth/membership-overdraft-carry";
import { v4 as uuid } from "uuid";
import { getDb } from "../core/mongodb";
import { withTransaction } from "../core/transaction.mjs";
import { applyWalletTransaction } from "./wallet";
import { groupBelongsToStore } from "./membership-group-names.js";
import { expireStaleMemberships } from "./membership-discount";

/* Money is kept to the paisa, so float leftovers never read as an unpaid due. */
const toPaise = (value) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Enroll a customer into a plan.
 *
 * paymentType:
 *   - 'wallet' → debits the customer's wallet (fails on low balance)
 *   - 'manual' → owner records an off-app payment
 *
 * Renewal: if the customer already has an active membership on the
 * same plan, the new run starts when the current one ends instead of
 * today (no lost days).
 *
 * When the plan grants a walletCredit, the amount is credited to the
 * customer's wallet after a successful join.
 *
 * amountPaid: cash received now. Omitted = the full price. Anything less is a
 * part payment and the rest shows as due (pricePaid - amountPaid).
 *
 * Returns { ok, membership } or { ok: false, error }.
 */
export async function enrollCustomerInPlan({
  tenantId,
  customerId,
  planId,
  paymentType = "manual",
  paymentMethod = null,
  createdBy = null,
  groupId = null,
  amount = null,
  amountPaid = null,
  openingUsed = 0,
  sharedRunId = null,
  idempotencyKey = null,
}) {
  if (!tenantId || !customerId || !planId) {
    return { ok: false, error: "Missing enrollment details" };
  }

  await expireStaleMemberships(tenantId);

  const key = idempotencyKey
    ? String(idempotencyKey).trim().slice(0, 200)
    : null;

  const db = getDb();
  const client = await db.connect();

  const shapeExisting = (row) => ({
    ok: true,
    duplicate: true,
    membership: {
      id: row.id,
      planId: row.planId,
      planName: row.planName,
      startedAt: row.startedAt,
      expiresAt: row.expiresAt || null,
      pricePaid: Number(row.pricePaid || 0),
      paymentType: row.paymentType,
      walletCredit: Number(row.walletCredit || 0),
    },
  });

  const findExisting = async (executor) => {
    const { rows } = await executor.query(
      `
        SELECT m.id, m."planId", p.name AS "planName", m."startedAt",
               m."expiresAt", m."pricePaid", m."paymentType", p."walletCredit"
        FROM customer_memberships m
        JOIN membership_plans p ON p.id = m."planId"
        WHERE m."tenantId" = $1 AND m."idempotencyKey" = $2
        ORDER BY m."createdAt" DESC
        LIMIT 1
      `,
      [tenantId, key],
    );

    return rows[0] ? shapeExisting(rows[0]) : null;
  };

  const isConflict = (error) =>
    error?.code === "23505" &&
    (error?.constraint === "customer_memberships_idempotency_key_idx" ||
      String(error?.message || "").includes("idempotency_key"));

  try {
    await client.query("BEGIN");

    if (key) {
      const existing = await findExisting(client);

      if (existing) {
        await client.query("COMMIT");
        return existing;
      }
    }

    const { rows: planRows } = await client.query(
      `
        SELECT id, name, price, "durationDays", "discountPercent", "isActive",
               "walletCredit", "maxUsesPerMembership", "maxUsesPerItem", benefits
        FROM membership_plans
        WHERE id = $1 AND "tenantId" = $2
        LIMIT 1
      `,
      [planId, tenantId],
    );

    const plan = planRows[0];

    if (!plan) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Membership plan not found" };
    }

    if (!plan.isActive) {
      await client.query("ROLLBACK");
      return { ok: false, error: "This membership plan is not available" };
    }

    const { rows: customerRows } = await client.query(
      `
        SELECT id, name FROM customers
        WHERE id = $1 AND "tenantId" = $2 AND "isActive" = true
        LIMIT 1
      `,
      [customerId, tenantId],
    );

    if (!customerRows[0]) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Customer not found" };
    }

    if (groupId && !(await groupBelongsToStore(client, tenantId, groupId))) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Membership group not found" };
    }

    const listed = Math.max(
      0,
      Number(amount != null ? amount : plan.price || 0),
    );
    const type = paymentType === "wallet" ? "wallet" : "manual";
    const requested =
      amountPaid == null || amountPaid === ""
        ? listed
        : Math.max(0, toPaise(amountPaid));
    /* Paying more than the plan price is allowed: the whole amount becomes the membership's credit. */
    const price = Math.max(listed, requested);
    const paid = requested;

    const membershipId = uuid();

    if (type === "wallet" && paid > 0) {
      const result = await applyWalletTransaction({
        tenantId,
        customerId,
        type: "debit",
        amount: paid,
        reason: `Membership - ${plan.name}`,
        membershipId,
        db: client,
      });

      if (!result.ok) {
        await client.query("ROLLBACK");
        return { ok: false, error: result.error || "Wallet payment failed" };
      }
    }

    const { rows: currentRows } = await client.query(
      `
        SELECT "expiresAt"
        FROM customer_memberships
        WHERE "tenantId" = $1
          AND "customerId" = $2
          AND "planId" = $3
          AND status = 'active'
          AND "expiresAt" IS NOT NULL
        ORDER BY "expiresAt" DESC
        LIMIT 1
      `,
      [tenantId, customerId, planId],
    );

    const now = new Date();
    let startedAt = now;

    const previous = currentRows[0]?.expiresAt
      ? new Date(currentRows[0].expiresAt)
      : null;

    if (previous && !Number.isNaN(previous.getTime()) && previous > now) {
      startedAt = previous;
    }

    const durationDays = Number(plan.durationDays || 0);
    let expiresAt = null;

    if (durationDays > 0) {
      expiresAt = new Date(startedAt);
      expiresAt.setDate(expiresAt.getDate() + durationDays);
    }

    /* An earlier overdraft on this plan comes off the new run's credit. */
    const carried = groupId
      ? 0
      : await carryOverdraft(client, { tenantId, customerId, planId });

    await client.query(
      `
        INSERT INTO customer_memberships (
          id,
          "tenantId",
          "customerId",
          "planId",
          "groupId",
          "sharedRunId",
          status,
          "pricePaid",
          "amountPaid",
          "paymentType",
          "startedAt",
          "expiresAt",
          "createdBy",
          "createdAt",
          "idempotencyKey",
          "discountReceived"
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $14, $8, $9, $10, $11, $12, $13, $15)
      `,
      [
        membershipId,
        tenantId,
        customerId,
        planId,
        groupId,
        sharedRunId || null,
        price,
        type,
        startedAt.toISOString(),
        expiresAt ? expiresAt.toISOString() : null,
        createdBy,
        now.toISOString(),
        key,
        paid,
        Math.max(0, toPaise(openingUsed)) + carried,
      ],
    );

    await recordMembershipPayment(client, { tenantId, membershipId, amount: paid, paymentType: type, paymentMethod, kind: "enrol" });

    const walletCredit = Math.max(0, Number(plan.walletCredit || 0));

    if (walletCredit > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId,
        type: "credit",
        amount: walletCredit,
        reason: `Membership benefit - ${plan.name}`,
        membershipId,
        db: client,
      });
    }

    await client.query("COMMIT");

    return {
      ok: true,
      membership: {
        id: membershipId,
        planId,
        planName: plan.name,
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        pricePaid: price,
        amountPaid: paid,
        due: toPaise(price - paid),
        paymentType: type,
        walletCredit,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});

    if (key && isConflict(error)) {
      const existing = await findExisting(db);

      if (existing) return existing;
    }

    return { ok: false, error: error?.message || "Enrollment failed" };
  } finally {
    client.release();
  }
}

/*
 * Removes an enrolment submitted twice and returns its money. It runs when the
 * membership page opens, so calls can overlap: one transaction under a lock per
 * store, with the duplicates read after the lock, refunds each of them once.
 */
export async function cleanupDuplicateEnrollments(tenantId) {
  if (!tenantId) return 0;

  return withTransaction(getDb(), async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      `membership-cleanup:${tenantId}`,
    ]);

    const { rows } = await db.query(
      `
        WITH candidates AS (
          SELECT
            id,
            "customerId",
            "planId",
            "pricePaid",
            "amountPaid",
            "paymentType",
            "startedAt"::timestamptz AS started_at,
            ROW_NUMBER() OVER (
              PARTITION BY "customerId", "planId"
              ORDER BY "startedAt"::timestamptz ASC, "createdAt"::timestamptz ASC, id ASC
            ) AS rn,
            MIN("startedAt"::timestamptz) OVER (
              PARTITION BY "customerId", "planId"
            ) AS first_start
          FROM customer_memberships
          WHERE "tenantId" = $1
            AND status = 'active'
            AND "sharedRunId" IS NULL
            AND "idempotencyKey" IS NULL
            AND "createdAt"::timestamptz >= NOW() - INTERVAL '10 minutes'
        )
        SELECT c.id, c."customerId", c."pricePaid", c."amountPaid", c."paymentType",
               p.name AS "planName", p."walletCredit"
        FROM candidates c
        JOIN membership_plans p ON p.id = c."planId"
        WHERE c.rn > 1
          AND c.started_at <= c.first_start + INTERVAL '5 minutes'
      `,
      [tenantId],
    );

    let removed = 0;

    for (const row of rows) {
      const { rows: safeRows } = await db.query(
        `
          SELECT
            NOT EXISTS (
              SELECT 1 FROM membership_usages WHERE "membershipId" = $1
            ) AS no_usage,
            NOT EXISTS (
              SELECT 1 FROM orders WHERE "membershipId" = $1
            ) AS no_order
        `,
        [row.id],
      );

      if (!safeRows[0]?.no_usage || !safeRows[0]?.no_order) continue;

      const price = Number(row.amountPaid ?? row.pricePaid ?? 0);
      const walletCredit = Number(row.walletCredit || 0);

      if (row.paymentType === "wallet" && price > 0) {
        await applyWalletTransaction({
          tenantId,
          customerId: row.customerId,
          type: "credit",
          amount: price,
          reason: `Duplicate enrollment refund - ${row.planName}`,
          membershipId: row.id,
          db,
        });
      }

      if (walletCredit > 0) {
        await applyWalletTransaction({
          tenantId,
          customerId: row.customerId,
          type: "debit",
          amount: walletCredit,
          reason: `Duplicate membership benefit reversed - ${row.planName}`,
          membershipId: row.id,
          allowNegative: true,
          db,
        });
      }

      await db.query(
        `DELETE FROM customer_memberships WHERE id = $1 AND "tenantId" = $2`,
        [row.id, tenantId],
      );

      removed += 1;
    }

    return removed;
  });
}

/**
 * Cancel a membership (owner action). Wallet payments are NOT refunded
 * automatically - the owner can credit the wallet separately.
 */
export async function cancelMembership(tenantId, membershipId) {
  const db = getDb();

  const { rows } = await db.query(
    `
      UPDATE customer_memberships
      SET status = 'cancelled'
      WHERE id = $1
        AND "tenantId" = $2
        AND status = 'active'
      RETURNING id
    `,
    [membershipId, tenantId],
  );

  return Boolean(rows[0]);
}

/* Drops a member from a group once they hold nothing in it any more. */
export async function leaveGroup(client, groupId, customerId) {
  await client.query(
    `
      DELETE FROM membership_group_members gm
      WHERE gm."groupId" = $1 AND gm."customerId" = $2
        AND NOT EXISTS (
          SELECT 1 FROM customer_memberships m
          WHERE m."groupId" = $1 AND m."customerId" = $2 AND m.status = 'active'
        )
    `,
    [groupId, customerId],
  );
}

/*
 * Delete one membership inside the caller's transaction, returning its money.
 * Returns { ok: false, error } without rolling back; the caller does that.
 */
export async function removeMembership(client, tenantId, membershipId) {
  const { rows } = await client.query(
    `
      SELECT m.id, m."customerId", m."groupId", m."pricePaid", m."amountPaid", m."paymentType",
             p.name AS "planName", p."walletCredit"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m.id = $1 AND m."tenantId" = $2
      LIMIT 1
    `,
    [membershipId, tenantId],
  );

  const membership = rows[0];

  if (!membership) {
    return { ok: false, error: "Membership not found" };
  }

  const { rows: safetyRows } = await client.query(
    `
      SELECT
        EXISTS (
          SELECT 1 FROM membership_usages WHERE "membershipId" = $1
        ) AS "hasUsage",
        EXISTS (
          SELECT 1 FROM orders WHERE "membershipId" = $1
        ) AS "hasOrder"
    `,
    [membershipId],
  );

  if (safetyRows[0]?.hasUsage || safetyRows[0]?.hasOrder) {
    return {
      ok: false,
      error:
        "This membership is linked to an order. Cancel it instead of deleting it.",
    };
  }

  const price = Number(membership.amountPaid ?? membership.pricePaid ?? 0);
  const walletCredit = Number(membership.walletCredit || 0);

  if (membership.paymentType === "wallet" && price > 0) {
    await applyWalletTransaction({
      tenantId,
      customerId: membership.customerId,
      type: "credit",
      amount: price,
      reason: `Duplicate enrollment refund - ${membership.planName}`,
      membershipId: membership.id,
      db: client,
    });
  }

  if (walletCredit > 0) {
    await applyWalletTransaction({
      tenantId,
      customerId: membership.customerId,
      type: "debit",
      amount: walletCredit,
      reason: `Duplicate membership benefit reversed - ${membership.planName}`,
      membershipId: membership.id,
      allowNegative: true,
      db: client,
    });
  }

  await client.query(
    `DELETE FROM customer_memberships WHERE id = $1 AND "tenantId" = $2`,
    [membershipId, tenantId],
  );

  if (membership.groupId) await leaveGroup(client, membership.groupId, membership.customerId);

  return { ok: true };
}

export async function deleteMembership(tenantId, membershipId) {
  if (!tenantId || !membershipId) {
    return { ok: false, error: "Membership details are missing" };
  }

  const client = await getDb().connect();

  try {
    await client.query("BEGIN");

    const result = await removeMembership(client, tenantId, membershipId);

    await client.query(result.ok ? "COMMIT" : "ROLLBACK");

    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return {
      ok: false,
      error: error?.message || "Unable to delete membership",
    };
  } finally {
    client.release();
  }
}

/**
 * Collect (part of) what a member still owes on their membership.
 * paymentType 'wallet' debits the customer's wallet; 'manual' records cash/UPI.
 * More than what is due is accepted and kept as extra credit. Returns { ok, amountPaid, due, extra }.
 */
export async function collectMembershipDue({ tenantId, membershipId, amount, paymentType = "manual", paymentMethod = null }) {
  const pay = Number.isFinite(Number(amount)) ? toPaise(amount) : 0;

  if (!membershipId || pay <= 0) {
    return { ok: false, error: "Enter an amount greater than zero" };
  }

  const client = await getDb().connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `
        SELECT m.id, m."customerId", m."pricePaid", m."amountPaid", m."sharedRunId", p.name AS "planName"
        FROM customer_memberships m
        JOIN membership_plans p ON p.id = m."planId"
        WHERE m.id = $1 AND m."tenantId" = $2
        FOR UPDATE OF m
      `,
      [membershipId, tenantId],
    );

    const row = rows[0];

    if (!row || row.sharedRunId) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Membership not found" };
    }

    const due = Math.max(0, toPaise(Number(row.pricePaid || 0) - Number(row.amountPaid || 0)));

    if (due <= 0) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Nothing is due on this membership" };
    }

    if (paymentType === "wallet") {
      const result = await applyWalletTransaction({
        tenantId,
        customerId: row.customerId,
        type: "debit",
        amount: pay,
        reason: `Membership due - ${row.planName}`,
        membershipId,
        db: client,
      });

      if (!result.ok) {
        await client.query("ROLLBACK");
        return { ok: false, error: result.error || "Wallet payment failed" };
      }
    }

    const paid = toPaise(Number(row.amountPaid || 0) + pay);

    /* Taking more than the due is allowed: the extra stays on the membership as credit, so the price it was bought for rises to what has been paid. */
    await client.query(
      `UPDATE customer_memberships SET "amountPaid" = $1, "pricePaid" = GREATEST("pricePaid", $1) WHERE id = $2`,
      [paid, membershipId],
    );
    await recordMembershipPayment(client, { tenantId, membershipId, amount: pay, paymentType, paymentMethod, kind: "due" });
    await client.query("COMMIT");

    return { ok: true, amountPaid: paid, due: Math.max(0, toPaise(due - pay)), extra: Math.max(0, toPaise(pay - due)) };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: error?.message || "Could not record payment" };
  } finally {
    client.release();
  }
}

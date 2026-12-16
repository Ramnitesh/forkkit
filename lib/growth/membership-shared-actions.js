/*
 * Ending shared memberships: cancel or delete a whole term, or withdraw one
 * member from it.
 */
import { getDb } from "../core/mongodb";
import { withTransaction } from "../core/transaction.mjs";
import { creditLeft, toPaise } from "./membership-balance.js";
import { leaveGroup, removeMembership } from "./membership-enrollment";
import { applyWalletTransaction } from "./wallet";

/* Cancels every active share. As with a solo cancel, no money is returned. */
export async function cancelSharedRun(tenantId, runId) {
  const { rowCount } = await getDb().query(
    `
      UPDATE customer_memberships
      SET status = 'cancelled'
      WHERE "tenantId" = $1 AND "sharedRunId" = $2 AND status = 'active'
    `,
    [tenantId, runId],
  );

  return rowCount
    ? { ok: true, cancelled: rowCount }
    : { ok: false, error: "Active shared membership not found" };
}

/* Removes the whole term, or nothing if any share has been used. */
export async function deleteSharedRun(tenantId, runId) {
  const refused = (error) => Object.assign(new Error(error), { refused: true });

  try {
    return await withTransaction(getDb(), async (client) => {
      const { rows } = await client.query(
        `
          SELECT id FROM customer_memberships
          WHERE "tenantId" = $1 AND "sharedRunId" = $2
          FOR UPDATE
        `,
        [tenantId, runId],
      );

      if (!rows.length) throw refused("Shared membership not found");

      for (const row of rows) {
        const result = await removeMembership(client, tenantId, row.id);

        if (!result.ok) {
          throw refused(
            "A member has already used this membership. Cancel it instead of deleting it.",
          );
        }
      }

      return { ok: true, deleted: rows.length };
    });
  } catch (error) {
    if (error.refused) return { ok: false, error: error.message };
    throw error;
  }
}

/**
 * Take one member out of a shared term. What they paid and nobody has drawn
 * goes to their wallet; their share of the run shrinks to what was used, which
 * raises the group due. The joining bonus is taken back if they never used it.
 */
export async function withdrawShare({ tenantId, membershipId, createdBy = null }) {
  return withTransaction(getDb(), async (client) => {
    const { rows } = await client.query(
      `
        SELECT m.id, m."customerId", m."groupId", m."sharedRunId", m.status,
               m."amountPaid", m."discountReceived", m."usesCount",
               p.name AS "planName", p."walletCredit"
        FROM customer_memberships m
        JOIN membership_plans p ON p.id = m."planId"
        WHERE m.id = $1 AND m."tenantId" = $2
        FOR UPDATE OF m
      `,
      [membershipId, tenantId],
    );

    const share = rows[0];

    if (!share?.sharedRunId || share.status !== "active") {
      return { ok: false, error: "Active shared membership not found" };
    }

    const refund = creditLeft(share);
    const kept = toPaise(Number(share.amountPaid || 0) - refund);

    await client.query(
      `
        UPDATE customer_memberships
        SET status = 'cancelled', "amountPaid" = $1, "pricePaid" = $1
        WHERE id = $2
      `,
      [kept, membershipId],
    );

    if (refund > 0) {
      await applyWalletTransaction({
        tenantId,
        customerId: share.customerId,
        type: "credit",
        amount: refund,
        reason: `Membership withdrawal refund - ${share.planName}`,
        membershipId,
        createdBy,
        db: client,
      });
    }

    const bonus = Math.max(0, Number(share.walletCredit || 0));

    if (bonus > 0 && !Number(share.usesCount || 0)) {
      await applyWalletTransaction({
        tenantId,
        customerId: share.customerId,
        type: "debit",
        amount: bonus,
        reason: `Membership benefit reversed on withdrawal - ${share.planName}`,
        membershipId,
        createdBy,
        allowNegative: true,
        db: client,
      });
    }

    if (share.groupId) await leaveGroup(client, share.groupId, share.customerId);

    return { ok: true, refunded: refund };
  });
}

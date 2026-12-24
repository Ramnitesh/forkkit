/*
 * Runs shared by several members, and the views of a run's members and usage.
 */
import { v4 as uuid } from "uuid";
import { getDb } from "../core/mongodb";
import { amountDue, creditLeft, groupDue, overdrawn, paidAmount, runFundedSql } from "./membership-balance.js";
import { generatedGroupName, postfixedGroupName } from "./membership-group-naming.js";
import { GROUP_NAME_TAKEN, groupNameTaken, isGroupNameConflict } from "./membership-group-names.js";
import { applyWalletTransaction } from "./wallet";
import { recordMembershipPayment, getPaymentEntries } from "./membership-payments.js";

/**
 * Create ONE shared membership run funded by several customers.
 *
 * contributions: [{ customerId, amount, paymentType }]
 *   - amount: ₹ this customer contributes toward the plan price.
 *   - paymentType: 'wallet' → debits that customer's wallet;
 *     'manual' → owner records an off-app payment.
 *
 * Rules:
 *   - Σ amounts must be > 0 and must not exceed the plan price
 *     (partial funding is allowed; shares can be topped up later).
 *   - All-or-nothing: membership rows + wallet debits commit
 *     together, so a failed wallet payment leaves nothing behind.
 *
 * Returns { ok, runId, groupId, memberIds } or { ok: false, error }.
 */
export async function createSharedRun({
  tenantId,
  planId,
  contributions = [],
  createdBy = null,
  groupId = null,
  groupName = null,
  groupDescription = null,
  /* The run being renewed: the new term follows it and may change plan. */
  renewRunId = null,
}) {
  if (!tenantId || !planId) {
    return { ok: false, error: "Missing plan details" };
  }

  const entries = [];

  for (const c of Array.isArray(contributions) ? contributions : []) {
    const customerId = String(c?.customerId || "").trim();

    const amount = Math.max(0, Number(c?.amount || 0));

    if (!customerId || amount <= 0) continue;

    const existing = entries.find((e) => e.customerId === customerId);

    if (existing) {
      existing.amount += amount;

      if (c?.paymentType === "wallet") existing.paymentType = "wallet";
    } else {
      entries.push({
        customerId,
        amount,
        paymentType: c?.paymentType === "wallet" ? "wallet" : "manual",
      });
    }
  }

  const funded = entries.reduce((sum, e) => sum + e.amount, 0);

  if (!entries.length || funded <= 0) {
    return { ok: false, error: "Add at least one contribution" };
  }

  const db = getDb();

  let name = String(groupName || "").trim();

  let renewed = null;

  if (renewRunId) {
    const { rows } = await db.query(
      `
        SELECT "groupId", MAX("expiresAt") AS "expiresAt", MAX("createdAt") AS "createdAt"
        FROM customer_memberships
        WHERE "tenantId" = $1 AND "sharedRunId" = $2
        GROUP BY "groupId"
        LIMIT 1
      `,
      [tenantId, renewRunId],
    );

    renewed = rows[0];

    if (!renewed) return { ok: false, error: "Shared membership run not found" };

    groupId = renewed.groupId;
  }

  const { rows: planRows } = await db.query(
    `
      SELECT id, name, price, "durationDays", "isActive", "walletCredit"
      FROM membership_plans
      WHERE id = $1 AND "tenantId" = $2
      LIMIT 1
    `,
    [planId, tenantId],
  );

  const plan = planRows[0];

  if (!plan) return { ok: false, error: "Membership plan not found" };

  if (!plan.isActive) {
    return { ok: false, error: "This membership plan is not available" };
  }

  const taken = (candidate) => groupNameTaken(db, tenantId, candidate);

  /*
   * A new enrolment never goes into a group that already has a shared membership: that
   * would hide the earlier one. It gets a new group named after the chosen one, "Family (2)".
   * With no group chosen and no name typed, the system names it, "GRP-FAMILY-0007".
   */
  if (!renewed && groupId) {
    const { rows } = await db.query(
      `
        SELECT g.name,
               EXISTS (
                 SELECT 1 FROM customer_memberships m
                 WHERE m."tenantId" = g."tenantId" AND m."groupId" = g.id AND m."sharedRunId" IS NOT NULL
               ) AS "hasRun"
        FROM membership_groups g
        WHERE g.id = $1 AND g."tenantId" = $2
      `,
      [groupId, tenantId],
    );

    if (rows[0]?.hasRun) {
      /* A name typed for the new group wins over the postfixed one. */
      if (!name) name = await postfixedGroupName(rows[0].name, taken);
      groupId = null;
    }
  }

  if (!groupId) {
    if (!name) {
      const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM membership_groups WHERE "tenantId" = $1`, [tenantId]);
      name = await generatedGroupName(plan.name, rows[0]?.n, taken);
    } else if (await taken(name)) {
      return { ok: false, error: GROUP_NAME_TAKEN };
    }
  }

  const price = Math.max(0, Number(plan.price || 0));

  if (price > 0 && funded > price) {
    return { ok: false, error: "Contributions exceed the plan price" };
  }

  const { rows: customerRows } = await db.query(
    `
      SELECT id
      FROM customers
      WHERE id = ANY($1::text[]) AND "tenantId" = $2 AND "isActive" = true
    `,
    [entries.map((e) => e.customerId), tenantId],
  );

  const validIds = new Set(customerRows.map((r) => r.id));

  if (entries.some((e) => !validIds.has(e.customerId))) {
    return { ok: false, error: "One or more customers were not found" };
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    let useGroupId = null;

    if (groupId) {
      const { rows: groupRows } = await client.query(
        `
          SELECT id, "planId"
          FROM membership_groups
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
          FOR UPDATE
        `,
        [groupId, tenantId],
      );

      const group = groupRows[0];

      if (!group) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Membership group not found" };
      }

      /* The group row is locked, so a double submit sees the first renewal. */
      if (renewed) {
        const { rows: later } = await client.query(
          `
            SELECT 1 FROM customer_memberships
            WHERE "tenantId" = $1 AND "groupId" = $2 AND status <> 'cancelled'
              AND "sharedRunId" IS DISTINCT FROM $3 AND "createdAt" > $4
            LIMIT 1
          `,
          [tenantId, group.id, renewRunId, renewed.createdAt],
        );

        if (later.length) {
          await client.query("ROLLBACK");
          return { ok: false, error: "This shared membership has already been renewed" };
        }
      }

      if (!renewed && group.planId && group.planId !== planId) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Group belongs to a different plan" };
      }

      useGroupId = group.id;

      await client.query(
        `
          UPDATE membership_groups
          SET "isShared" = true, "planId" = $1
          WHERE id = $2
        `,
        [planId, group.id],
      );
    } else {
      const newGroupId = uuid();

      await client.query(
        `
          INSERT INTO membership_groups (
            id, "tenantId", name, description, "planId", "isShared", "createdAt"
          )
          VALUES ($1, $2, $3, $4, $5, true, $6)
        `,
        [
          newGroupId,
          tenantId,
          name,
          groupDescription ? String(groupDescription).trim() : null,
          planId,
          new Date().toISOString(),
        ],
      );

      useGroupId = newGroupId;
    }

    const runId = uuid();

    const now = new Date();

    /* A renewal made early starts when the current term ends. */
    const previousEnd = renewed?.expiresAt ? new Date(renewed.expiresAt) : null;
    const startsAt = previousEnd && previousEnd > now ? previousEnd : now;

    const durationDays = Number(plan.durationDays || 0);

    let expiresAt = null;

    if (durationDays > 0) {
      expiresAt = new Date(startsAt);

      expiresAt.setDate(expiresAt.getDate() + durationDays);
    }

    const memberIds = [];

    const walletCredit = Math.max(0, Number(plan.walletCredit || 0));

    for (const entry of entries) {
      const { customerId, amount, paymentType } = entry;

      const membershipId = uuid();

      /* Wallet payment first - the run fails if any balance is short. */
      if (paymentType === "wallet" && amount > 0) {
        const result = await applyWalletTransaction({
          tenantId,
          customerId,
          type: "debit",
          amount,
          reason: `Membership share - ${plan.name}`,
          membershipId,
          db: client,
        });

        if (!result.ok) {
          await client.query("ROLLBACK");
          return {
            ok: false,
            error: `Wallet payment failed for a member: ${result.error}`,
          };
        }
      }

      await client.query(
        `
          INSERT INTO customer_memberships (
            id, "tenantId", "customerId", "planId", "groupId", "sharedRunId",
            status, "pricePaid", "amountPaid", "paymentType",
            "startedAt", "expiresAt", "createdBy", "createdAt"
          )
          VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $7, $8, $9, $10, $11, $12)
        `,
        [
          membershipId,
          tenantId,
          customerId,
          planId,
          useGroupId,
          runId,
          amount,
          paymentType,
          startsAt.toISOString(),
          expiresAt ? expiresAt.toISOString() : null,
          createdBy,
          now.toISOString(),
        ],
      );

      await recordMembershipPayment(client, { tenantId, membershipId, amount, paymentType, kind: "enrol" });

      await client.query(
        `
          INSERT INTO membership_group_members ("groupId", "customerId", "createdAt")
          VALUES ($1, $2, $3)
          ON CONFLICT ("groupId", "customerId") DO NOTHING
        `,
        [useGroupId, customerId, now.toISOString()],
      );

      /* Join bonus - one wallet credit per contributing member. */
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

      memberIds.push(membershipId);
    }

    await client.query("COMMIT");

    return { ok: true, runId, groupId: useGroupId, memberIds };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    if (isGroupNameConflict(e)) return { ok: false, error: GROUP_NAME_TAKEN };
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Top up one member's share of a shared run (extends their remaining
 * balance). paymentType: 'wallet' (debits that customer's wallet) or
 * 'manual'. All-or-nothing with the wallet debit.
 */
export async function topUpShare({
  tenantId,
  membershipId,
  amount,
  paymentType = "manual",
  paymentMethod = null,
  createdBy = null,
}) {
  const value = Math.max(0, Number(amount || 0));

  if (!tenantId || !membershipId || value <= 0) {
    return { ok: false, error: "Invalid top-up details" };
  }

  const db = getDb();

  const { rows: membershipRows } = await db.query(
    `
      SELECT
        m.id,
        m."customerId",
        m."sharedRunId",
        p.price AS "planPrice",
        ${runFundedSql("m")} AS "cohortFunded"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      WHERE m.id = $1 AND m."tenantId" = $2 AND m.status = 'active'
      LIMIT 1
    `,
    [membershipId, tenantId],
  );

  const membership = membershipRows[0];

  if (!membership) {
    return { ok: false, error: "Active membership not found" };
  }

  if (!membership.sharedRunId) {
    return { ok: false, error: "Only shared membership shares can be topped up" };
  }

  /* Keep the pot ≤ plan price so renewals stay well-defined. */
  const planPrice = Math.max(0, Number(membership.planPrice || 0));

  const cohortFunded = Math.max(0, Number(membership.cohortFunded || 0));

  if (planPrice > 0 && cohortFunded + value > planPrice) {
    return {
      ok: false,
      error: `Contributions would exceed the plan price - only ${Math.max(
        0,
        planPrice - cohortFunded,
      )} more is allowed`,
    };
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    if (paymentType === "wallet") {
      const result = await applyWalletTransaction({
        tenantId,
        customerId: membership.customerId,
        type: "debit",
        amount: value,
        reason: `Membership top-up`,
        membershipId,
        createdBy,
        db: client,
      });

      if (!result.ok) {
        await client.query("ROLLBACK");
        return { ok: false, error: result.error || "Wallet payment failed" };
      }
    }

    const { rows } = await client.query(
      `
        UPDATE customer_memberships
        SET "pricePaid" = "pricePaid" + $1, "amountPaid" = "amountPaid" + $1
        WHERE id = $2 AND "tenantId" = $3
        RETURNING "pricePaid"
      `,
      [value, membershipId, tenantId],
    );

    await recordMembershipPayment(client, { tenantId, membershipId, amount: value, paymentType, paymentMethod, kind: "topup" });

    await client.query("COMMIT");

    return { ok: true, pricePaid: Number(rows[0]?.pricePaid || 0) };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * The customer-facing view of a shared membership run: who is in it,
 * what each contributed, and what everyone has redeemed.
 *
 * This is the storefront twin of `getMembershipUsageDetail` (which is the
 * business view) and is deliberately narrower:
 *
 *   - A cohort member's phone is another customer's contact detail, and
 *     this is served from a public storefront route, so it is returned
 *     ONLY as a display fallback for a member with no name on file -
 *     the counter has to have enrolled them somehow, and a bare
 *     "Member" row is useless to the rest of the group trying to work
 *     out who is who. A named member's `phone` is stripped to null
 *     before the row leaves this function, so their number never enters
 *     the payload at all and there is no second path that could widen
 *     it later. The UI renders the name when there is one.
 *   - `payments` is omitted entirely: wallet transaction history across
 *     other customers is nobody's business but theirs.
 *
 * `viewerCustomerId` only tags the caller's own row (`isSelf`) so the UI
 * can mark it without matching on names, which may be absent or shared.
 *
 * The pool totals are summed from the cohort, NOT taken from the viewer's
 * own membership - a member's `pricePaid` is their slice of the run, so
 * showing it beside a shared balance would read as the whole pot.
 */
export async function getSharedRunView({
  tenantId,
  sharedRunId,
  viewerCustomerId = null,
}) {
  if (!tenantId || !sharedRunId) return null;

  const db = getDb();

  const [{ rows: cohort }, { rows: groupRows }] = await Promise.all([
    db.query(
      `
        SELECT
          m."customerId",
          m.status,
          m."amountPaid",
          m."discountReceived",
          m."discountSaved",
          p.price AS "planPrice",
          c.name,
          c.phone
        FROM customer_memberships m
        JOIN customers c ON c.id = m."customerId"
        JOIN membership_plans p ON p.id = m."planId"
        WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
        ORDER BY m."createdAt"
      `,
      [tenantId, sharedRunId],
    ),
    db.query(
      `
        SELECT g.name
        FROM customer_memberships m
        JOIN membership_groups g ON g.id = m."groupId"
        WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
        LIMIT 1
      `,
      [tenantId, sharedRunId],
    ),
  ]);

  if (!cohort.length) return null;

  const members = cohort.map((row) => ({
    customerId: row.customerId,
    /*
     * Name when the counter captured one; the number only as a
     * fallback so an unnamed member is still identifiable to the rest
     * of the group. A named member's phone is dropped here.
     */
    name: row.name || null,
    phone: row.name ? null : row.phone || null,
    status: row.status,
    contributed: paidAmount(row),
    /*
     * `used` is the credit actually deducted from the member's prepaid
     * allowance (amountPaid − discountReceived elsewhere); `saved` is the
     * discount benefit granted on their bills. The two diverge when the
     * allowance runs short and the draw is clamped, so they are carried
     * separately rather than collapsed into one "spent" figure.
     */
    used: Math.max(0, Number(row.discountReceived || 0)),
    saved: Math.max(0, Number(row.discountSaved || 0)),
    remaining: creditLeft(row),
    isSelf: row.customerId === viewerCustomerId,
  }));

  /*
   * The viewer's own row goes first so the account screen can lead with
   * "You" instead of burying it between the other members. The stable
   * sort keeps the original createdAt order for everyone else.
   */
  members.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    return 0;
  });

  const pool = members.reduce(
    (acc, member) => ({
      contributed: acc.contributed + member.contributed,
      used: acc.used + member.used,
      saved: acc.saved + member.saved,
      remaining: acc.remaining + member.remaining,
    }),
    { contributed: 0, used: 0, saved: 0, remaining: 0 },
  );

  /*
   * Every member's redemptions in one feed - the point of the view. A
   * member looking at the pool wants to know it is draining and who is
   * draining it, which the per-member split alone does not show.
   */
  const { rows: usageRows } = await db.query(
    `
      SELECT
        u.id,
        u."customerId",
        u.type,
        u."itemsUsed",
        u."discountAmount",
        u."balanceDraw",
        u."totalAmount",
        u."createdAt",
        c.name,
        c.phone
      FROM membership_usages u
      JOIN customer_memberships m ON m.id = u."membershipId"
      LEFT JOIN customers c ON c.id = u."customerId"
      WHERE u."tenantId" = $1 AND m."sharedRunId" = $2
      ORDER BY u."createdAt" DESC
      LIMIT 20
    `,
    [tenantId, sharedRunId],
  );

  const activity = usageRows.map((row) => ({
    id: row.id,
    customerId: row.customerId,
    // Same name-else-number rule as the member rows above.
    customerName: row.name || null,
    customerPhone: row.name ? null : row.phone || null,
    isSelf: row.customerId === viewerCustomerId,
    type: row.type,
    /*
     * The figure that actually left the shared pool is balanceDraw; the
     * discount granted on the bill is discountAmount. They differ when a
     * short allowance clamps the draw, so the feed carries both and the
     * UI never labels the discount as a pool deduction.
     */
    deducted: Number(row.balanceDraw || 0),
    discountAmount: Number(row.discountAmount || 0),
    totalAmount: Number(row.totalAmount || 0),
    createdAt: row.createdAt,
    items: (Array.isArray(row.itemsUsed) ? row.itemsUsed : []).map((item) => ({
      name: item.name || "Item",
      qty: Math.max(1, Number(item.qty || 1)),
      amount: Number(item.amount || 0),
    })),
  }));

  return {
    groupName: groupRows[0]?.name || null,
    memberCount: members.length,
    groupDue: groupDue(
      cohort[0].planPrice,
      cohort.filter((row) => row.status !== "cancelled").reduce((sum, row) => sum + paidAmount(row), 0),
    ),
    pool,
    members,
    activity,
  };
}

/*
 * The credit before and after each use, newest first. Every membership holds its own credit:
 * the credit it has now is the anchor, and walking back each use returns what it drew.
 */
function withRunningBalance(usages, members) {
  const anchors = new Map(
    members.map((row) => [row.id, Math.round((Number(row.amountPaid || 0) - Number(row.discountReceived || 0)) * 100) / 100]),
  );

  return usages.map((usage) => {
    /* Stored when the use happened; older rows are worked out from the credit now. */
    if (usage.balanceBefore !== null && usage.balanceBefore !== undefined) {
      anchors.set(usage.membershipId, Number(usage.balanceBefore));
      return { ...usage, balanceBefore: Number(usage.balanceBefore), balanceAfter: Number(usage.balanceAfter) };
    }

    const after = anchors.get(usage.membershipId) ?? 0;
    const before = Math.round((after + Number(usage.balanceDraw || 0)) * 100) / 100;
    anchors.set(usage.membershipId, before);
    return { ...usage, balanceBefore: before, balanceAfter: after };
  });
}

/*
 * Newest first. A payment's balance follows from the entry after it in time, for the same
 * membership: the credit it left is what the next use started from, and before it the credit
 * was lower by the amount paid.
 */
function withPaymentBalances(entries, members) {
  const anchors = new Map(
    members.map((row) => [row.id, Math.round((Number(row.amountPaid || 0) - Number(row.discountReceived || 0)) * 100) / 100]),
  );

  return entries.map((entry) => {
    if (entry.entryType === "payment") {
      const balanceAfter = anchors.get(entry.membershipId) ?? 0;
      const balanceBefore = Math.round((balanceAfter - Number(entry.amount || 0)) * 100) / 100;
      anchors.set(entry.membershipId, balanceBefore);
      return { ...entry, balanceBefore, balanceAfter };
    }

    anchors.set(entry.membershipId, Number(entry.balanceBefore));
    return entry;
  });
}

/*
 * The group's credit: every member's paid minus drawn, together. Newest first, from the credit
 * now: a use gives back what it drew, a payment takes back what it added.
 */
function withGroupBalances(entries, members) {
  let anchor = members.reduce((sum, row) => sum + Number(row.amountPaid || 0) - Number(row.discountReceived || 0), 0);
  anchor = Math.round(anchor * 100) / 100;

  return entries.map((entry) => {
    const change = entry.entryType === "payment" ? Number(entry.amount || 0) : -Number(entry.balanceDraw || 0);
    const balanceAfter = anchor;
    anchor = Math.round((anchor - change) * 100) / 100;
    return { ...entry, balanceBefore: anchor, balanceAfter };
  });
}

/**
 * History of one membership run: every purchase/renewal payment and
 * every redeemed benefit, newest first. For a shared run, also returns
 * the per-customer shares (contributed / used / remaining).
 */
export async function getMembershipUsageDetail(tenantId, membershipId, { scope = "group" } = {}) {
  const db = getDb();

  const { rows: membershipRows } = await db.query(
    `
      SELECT
        m.id,
        m."customerId",
        m."planId",
        m."groupId",
        m."sharedRunId",
        m.status,
        m."pricePaid",
        m."amountPaid",
        m."paymentType",
        m."startedAt",
        m."expiresAt",
        m."usesCount",
        m."discountReceived",
        m."discountSaved",
        m."walletUsed",
        m."totalSpend",
        m."itemUses",
        p.name AS "planName",
        p."discountPercent",
        p.price AS "planPrice",
        c.name AS "customerName",
        c.phone AS "customerPhone"
      FROM customer_memberships m
      JOIN membership_plans p ON p.id = m."planId"
      JOIN customers c ON c.id = m."customerId"
      WHERE m.id = $1 AND m."tenantId" = $2
      LIMIT 1
    `,
    [membershipId, tenantId],
  );

  const membership = membershipRows[0];

  if (!membership) {
    return null;
  }

  const cohort = membership.sharedRunId
    ? (
        await db.query(
          `
            SELECT
              m.id,
              m."customerId",
              m.status,
              m."amountPaid",
              m."startedAt",
              m."discountReceived",
              m."discountSaved",
              c.name,
              c.phone
            FROM customer_memberships m
            JOIN customers c ON c.id = m."customerId"
            WHERE m."tenantId" = $1 AND m."sharedRunId" = $2
            ORDER BY m."createdAt"
          `,
          [tenantId, membership.sharedRunId],
        )
      ).rows
    : null;

  /* One member's own history, or everyone's in the group. */
  const historyMembers = cohort && scope !== "member" ? cohort : [cohort?.find((row) => row.id === membershipId) || membership];
  const membershipIds = historyMembers.map((row) => row.id);


  const [usages, payments] = await Promise.all([
    db.query(
      `
        SELECT
          u.id,
          u."membershipId",
          u."customerId",
          u."orderId",
          u.type,
          u."itemsUsed",
          u."discountAmount",
          u."balanceDraw",
          u."walletUsed",
          u."totalAmount",
          u."createdAt",
          u."balanceBefore",
          u."balanceAfter",
          c.name AS "customerName"
        FROM membership_usages u
        LEFT JOIN customers c ON c.id = u."customerId"
        WHERE u."membershipId" = ANY($1::text[])
        ORDER BY u."createdAt" DESC
        LIMIT 200
      `,
      [membershipIds],
    ),
    db.query(
      `
        SELECT "customerId", type, amount, reason, "createdAt"
        FROM wallet_transactions
        WHERE "membershipId" = ANY($1::text[])
        ORDER BY "createdAt" DESC
        LIMIT 100
      `,
      [membershipIds],
    ),
  ]);

  const usageRows = withRunningBalance(usages.rows, historyMembers).map((row) => ({ ...row, entryType: "usage" }));

  /* The money coming in sits in the same history as the money going out, newest first. */
  const paymentEntries = await getPaymentEntries(db, { tenantId, members: historyMembers });
  const timeline = [...usageRows, ...paymentEntries].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  /* A group view shows the group's credit; one member's view shows that member's own. */
  const history =
    historyMembers.length > 1 ? withGroupBalances(timeline, historyMembers) : withPaymentBalances(timeline, historyMembers);

  const shares = cohort
    ? cohort.map((row) => ({
        membershipId: row.id,
        customerId: row.customerId,
        customerName: row.name,
        customerPhone: row.phone,
        status: row.status,
        contributed: paidAmount(row),
        used: Number(row.discountReceived || 0),
        saved: Number(row.discountSaved || 0),
        remaining: creditLeft(row),
        overdrawn: overdrawn(row),
      }))
    : null;

  return {
    membership: {
      ...membership,
      contributed: paidAmount(membership),
      used: Number(membership.discountReceived || 0),
      remaining: creditLeft(membership),
      overdrawn: overdrawn(membership),
      due: amountDue(membership),
      groupDue: cohort
        ? groupDue(
            membership.planPrice,
            cohort.filter((row) => row.status !== "cancelled").reduce((sum, row) => sum + paidAmount(row), 0),
          )
        : 0,
    },
    isShared: Boolean(membership.sharedRunId),
    shares,
    usages: history,
    payments: payments.rows,
  };
}

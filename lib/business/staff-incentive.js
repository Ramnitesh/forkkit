/*
 * Incentives for staff and managers, kept in their own books apart from commission.
 *
 * Target bonus: when the sales of the chosen items in a period (a day, week, month, quarter or year)
 * reach a slab's target, the member earns that slab's bonus, split across the orders that made it up
 * (note "incentive:<period key>", one row per order).
 *
 * Per-item incentive: an amount or a percent on each sale of a chosen product or category, no target
 * (note "incentive:item", one row per order).
 *
 * Both work the same way: work out what the member should hold now and write only the difference from
 * the ledger, so repeating a sync never counts twice, and a refund or an edit writes a reversal.
 */
import { v4 as uuid } from "uuid";

import { withTransaction } from "@/lib/core/transaction.mjs";
import { indiaDate } from "@/lib/core/india-time.mjs";
import { orderPaidTotal } from "@/lib/payments/order-payments.js";
import { payableTotal } from "@/lib/payments/points-value.js";
import { lineProductId } from "@/lib/growth/membership-scope.js";
import { normalizeTeamSettings } from "./team-settings.js";
import { commissionAdjustments, commissionTargets, managerCommissionTarget, money } from "./staff-commission-math.js";
import {
  ITEM_INCENTIVE_NOTE,
  PERIOD_NOUN,
  addDays,
  bonusFor,
  incentiveNote,
  itemIncentiveTarget,
  lineCounts,
  periodBounds,
  periodDates,
  periodKey,
  previousKey,
  progressFor,
  splitBonus,
} from "./staff-incentive-math.js";

const ORDER_COLUMNS = `id, items, subtotal, total, status, "paymentStatus", "paymentAmount", "paymentSource",
  "walletApplied", "membershipWalletPaid", payments, "duesCollected", "manualDiscount", "membershipDiscount",
  discount, "pointsRedeemed", "assignedStaffId", "outletId", "createdAt"`;

/* Staff and managers each have their own rule. */
async function loadRules(db, tenantId) {
  const { rows } = await db.query(`SELECT "teamSettings" FROM tenants WHERE id = $1`, [tenantId]);

  return normalizeTeamSettings(rows[0]?.teamSettings).incentive;
}

const ruleFor = (rules, role) => (role === "manager" ? rules.manager : rules.staff);
const isOn = (rule) => rule.enabled && rule.slabs.length > 0;
const itemsOn = (rule) => rule.perItem.enabled && rule.perItem.items.length > 0;

/* The category of every product the month's orders mention, only when the rule names categories. */
async function categoriesOf(db, { tenantId, orders, wanted = true }) {
  if (!wanted) return new Map();

  const ids = [...new Set(orders.flatMap((order) => (Array.isArray(order.items) ? order.items : []).map(lineProductId)))].filter(Boolean);

  if (!ids.length) return new Map();

  const { rows } = await db.query(
    `SELECT id, "categoryId" FROM products WHERE "tenantId" = $1 AND id = ANY($2::text[])`,
    [tenantId, ids],
  );

  return new Map(rows.map((row) => [row.id, row.categoryId]));
}

/** What a member's period counts for the target bonus: the paid sales of the chosen items, and how much each order added. */
export async function memberPeriodSales(db, { tenantId, member, key, rule }) {
  const { start, end } = periodBounds(key);
  const staffTag = JSON.stringify([{ staffId: member.id }]);

  /* A manager covers their outlet (or the whole business with none); staff, the bills they are tagged on. */
  const { rows: orders } =
    member.role === "manager"
      ? await db.query(
          `SELECT ${ORDER_COLUMNS} FROM orders
            WHERE "tenantId" = $1 AND "createdAt" >= $2 AND "createdAt" < $3
              AND ($4::text IS NULL OR "outletId" = $4::text)`,
          [tenantId, start, end, member.outletId || null],
        )
      : await db.query(
          `SELECT ${ORDER_COLUMNS} FROM orders
            WHERE "tenantId" = $1 AND "createdAt" >= $2 AND "createdAt" < $3
              AND ("assignedStaffId" = $4 OR items @> $5::jsonb)`,
          [tenantId, start, end, member.id, staffTag],
        );

  const filter = lineCounts(rule, await categoriesOf(db, { tenantId, orders, wanted: rule.categoryIds.length > 0 }));
  const rates = new Map([[member.id, 100]]);
  const parts = [];

  for (const order of orders) {
    const payable = payableTotal(order);
    const paidFraction = payable > 0 ? orderPaidTotal(order) / payable : 0;
    const base =
      member.role === "manager"
        ? managerCommissionTarget(order, 100, paidFraction, filter)
        : commissionTargets(order, rates, paidFraction, filter).get(member.id) || 0;

    if (base > 0) parts.push({ orderId: order.id, base });
  }

  return { sales: money(parts.reduce((sum, part) => sum + part.base, 0)), parts };
}

async function loadMember(db, { tenantId, staffId }) {
  const { rows } = await db.query(
    `SELECT id, role, "outletId", COALESCE("isActive", true) AS "isActive"
       FROM users WHERE id = $1 AND "tenantId" = $2`,
    [staffId, tenantId],
  );

  return rows[0] || null;
}

/** Brings one member's target bonus for one period in line with their sales. `key` is the period, or `date` any India date inside it. */
export async function syncIncentive(db, { tenantId, staffId, date = null, key: given = null, userId = null }) {
  const member = await loadMember(db, { tenantId, staffId });

  if (!member || !["staff", "manager"].includes(member.role)) return { changes: 0 };

  const rule = ruleFor(await loadRules(db, tenantId), member.role);

  /* Switching incentives off stops new bonuses; what was already earned stays. */
  if (!isOn(rule)) return { changes: 0 };

  const month = given || periodKey(rule.period, date || indiaDate());

  return withTransaction(db, async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`incentive:${staffId}:${month}`]);

    const { sales, parts } = await memberPeriodSales(client, { tenantId, member, key: month, rule });
    const bonus = bonusFor(rule.slabs, sales);

    /* Each bonus row belongs to the order it came from: the period's bonus, split by what each order sold. */
    const targets = splitBonus(bonus, parts);

    const { rows } = await client.query(
      `SELECT "orderId", COALESCE(SUM(amount), 0) AS amount
         FROM staff_commission_entries
        WHERE "tenantId" = $1 AND "staffId" = $2 AND kind IN ('earned', 'reversal') AND note = $3
          AND "orderId" IS NOT NULL
        GROUP BY "orderId"`,
      [tenantId, staffId, incentiveNote(month)],
    );
    /* An order that is gone or no longer counts is held at its old share and is taken back to nothing. */
    const held = new Map(rows.map((row) => [row.orderId, money(row.amount)]));
    const orderIds = [...new Set([...targets.keys(), ...held.keys()])];
    let changes = 0;

    for (const { staffId: orderId, amount, kind } of commissionAdjustments(targets, held, orderIds)) {
      await client.query(
        `INSERT INTO staff_commission_entries
           (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [uuid(), tenantId, staffId, orderId, kind, amount, incentiveNote(month), userId, new Date().toISOString()],
      );
      changes += 1;
    }

    return { changes, sales, bonus };
  });
}

/** Brings one member's per-item incentive on one order in line with what the order sold. */
export async function syncItemIncentive(db, { tenantId, staffId, orderId, userId = null }) {
  const member = await loadMember(db, { tenantId, staffId });

  if (!member || !["staff", "manager"].includes(member.role)) return { changes: 0 };

  const rule = ruleFor(await loadRules(db, tenantId), member.role);

  if (!itemsOn(rule)) return { changes: 0 };

  return withTransaction(db, async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`incentive-item:${staffId}:${orderId}`]);

    /* A manager only earns on their own outlet's bills. */
    const { rows } = await client.query(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1 AND "tenantId" = $2`, [orderId, tenantId]);
    const order = rows[0];
    const inScope = order && (member.role !== "manager" || !member.outletId || order.outletId === member.outletId);
    let target = 0;

    if (inScope) {
      const payable = payableTotal(order);
      const categoryOf = await categoriesOf(client, {
        tenantId,
        orders: [order],
        wanted: rule.perItem.items.some((item) => item.kind === "category"),
      });

      target = itemIncentiveTarget(order, {
        items: rule.perItem.items,
        memberId: member.id,
        role: member.role,
        paidFraction: payable > 0 ? orderPaidTotal(order) / payable : 0,
        categoryOf,
      });
    }

    const { rows: held } = await client.query(
      `SELECT COALESCE(SUM(amount), 0) AS amount FROM staff_commission_entries
        WHERE "tenantId" = $1 AND "staffId" = $2 AND "orderId" = $3 AND kind IN ('earned', 'reversal') AND note = $4`,
      [tenantId, staffId, orderId, ITEM_INCENTIVE_NOTE],
    );
    const changes = commissionAdjustments(new Map([[orderId, target]]), new Map([[orderId, money(held[0]?.amount)]]), [orderId]);

    for (const { amount, kind } of changes) {
      await client.query(
        `INSERT INTO staff_commission_entries
           (id, "tenantId", "staffId", "orderId", kind, amount, note, "createdBy", "createdAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [uuid(), tenantId, staffId, orderId, kind, amount, ITEM_INCENTIVE_NOTE, userId, new Date().toISOString()],
      );
    }

    return { changes: changes.length };
  });
}

/* A sale must never fail because an incentive could not be written. */
export async function syncIncentiveSafe(db, args) {
  try {
    const target = await syncIncentive(db, args);
    const item = args.orderId ? await syncItemIncentive(db, args) : { changes: 0 };

    return { ...target, changes: (target.changes || 0) + (item.changes || 0) };
  } catch (error) {
    console.error("Incentive sync failed:", error);

    return { changes: 0, failed: true };
  }
}

/** Everyone tagged on an order's lines, plus the staff it is assigned to. */
export function taggedStaffIds(order) {
  return [
    ...new Set(
      [...(Array.isArray(order?.items) ? order.items : []).map((line) => line?.staffId), order?.assignedStaffId]
        .map((id) => String(id || "").trim())
        .filter(Boolean),
    ),
  ];
}

/*
 * After an order is saved, edited or deleted: update the incentive of everyone whose sales it moves.
 *
 * That is whoever is tagged on it now, whoever was tagged before the edit (`staffIds`), whoever the
 * ledger already holds earnings for on this order, and the outlet's managers. For a deleted order the
 * row is gone, so the caller passes the `order` it captured (items, assignedStaffId, outletId, createdAt).
 */
export async function syncOrderIncentives(db, { tenantId, orderId, userId = null, order: given = null, staffIds = [] }) {
  try {
    const rules = await loadRules(db, tenantId);

    const on = (rule) => isOn(rule) || itemsOn(rule);

    if (!on(rules.staff) && !on(rules.manager)) return { changes: 0 };

    const order =
      given ||
      (
        await db.query(
          `SELECT items, "assignedStaffId", "outletId", "createdAt" FROM orders WHERE id = $1 AND "tenantId" = $2`,
          [orderId, tenantId],
        )
      ).rows[0];

    if (!order) return { changes: 0 };

    const { rows: held } = await db.query(
      `SELECT DISTINCT "staffId" FROM staff_commission_entries WHERE "tenantId" = $1 AND "orderId" = $2`,
      [tenantId, orderId],
    );
    const { rows: managers } = await db.query(
      `SELECT id FROM users
        WHERE "tenantId" = $1 AND role = 'manager' AND COALESCE("isActive", true) = true
          AND ("outletId" IS NULL OR "outletId" = $2::text)`,
      [tenantId, order.outletId || null],
    );
    const date = indiaDate(new Date(order.createdAt));
    const everyone = new Set([
      ...taggedStaffIds(order),
      ...staffIds,
      ...held.map((row) => row.staffId),
      ...managers.map((row) => row.id),
    ]);
    let changes = 0;

    for (const staffId of everyone) {
      changes += (await syncIncentiveSafe(db, { tenantId, staffId, date, orderId, userId })).changes || 0;
    }

    return { changes };
  } catch (error) {
    console.error("Order incentive sync failed:", error);

    return { changes: 0, failed: true };
  }
}

/** Page-load catch-up for one member: this period and the last for the target bonus, and the recent bills for the per-item incentive. */
export async function syncMemberIncentives(db, { tenantId, staffId, userId = null }) {
  const member = await loadMember(db, { tenantId, staffId });

  if (!member || !["staff", "manager"].includes(member.role)) return;

  const rule = ruleFor(await loadRules(db, tenantId), member.role);

  if (isOn(rule)) {
    const key = periodKey(rule.period, indiaDate());

    for (const each of [key, previousKey(key)]) {
      await syncIncentiveSafe(db, { tenantId, staffId, key: each, userId });
    }
  }

  if (itemsOn(rule)) {
    const since = new Date(`${addDays(indiaDate(), -35)}T00:00:00+05:30`).toISOString();
    const staffTag = JSON.stringify([{ staffId }]);
    const { rows } = await db.query(
      `SELECT id FROM orders
        WHERE "tenantId" = $1 AND "createdAt" >= $2
          AND (($3 = 'manager' AND ($4::text IS NULL OR "outletId" = $4::text))
            OR ($3 <> 'manager' AND ("assignedStaffId" = $5 OR items @> $6::jsonb)))
        ORDER BY "createdAt" DESC LIMIT 300`,
      [tenantId, since, member.role, member.outletId || null, staffId, staffTag],
    );

    for (const order of rows) {
      try {
        await syncItemIncentive(db, { tenantId, staffId, orderId: order.id, userId });
      } catch (error) {
        console.error("Item incentive sync failed:", error);
      }
    }
  }
}

/** This period's sales and where they stand against the slabs, for the progress card. */
export async function incentiveProgress(db, { tenantId, staffId }) {
  const member = await loadMember(db, { tenantId, staffId });

  if (!member || !["staff", "manager"].includes(member.role)) return { enabled: false };

  const rule = ruleFor(await loadRules(db, tenantId), member.role);
  const perItem = itemsOn(rule);

  if (!isOn(rule)) return { enabled: false, role: member.role, perItem };

  const key = periodKey(rule.period, indiaDate());
  const { sales } = await memberPeriodSales(db, { tenantId, member, key, rule });

  return {
    enabled: true,
    role: member.role,
    perItem,
    period: rule.period,
    when: PERIOD_NOUN[rule.period],
    key,
    ...periodDates(key),
    scoped: Boolean(rule.productIds.length || rule.categoryIds.length),
    slabs: rule.slabs,
    ...progressFor(rule.slabs, sales),
  };
}

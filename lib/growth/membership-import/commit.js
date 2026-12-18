import { v4 as uuid } from "uuid";

import { getDb } from "@/lib/core/mongodb";
import { phoneLookupValues } from "@/lib/core/phone";
import { enrollCustomerInPlan } from "@/lib/growth/membership-enrollment";

import { enrollmentAmounts, planKey, rowPhone } from "./rows.mjs";

const text = (value) => String(value ?? "").trim();

/* The customer with this phone, added as a walk-in when the store has none and the row has a name. */
async function findOrAddCustomer(db, tenantId, row, phone) {
  const { rows } = await db.query(
    `SELECT id FROM customers WHERE "tenantId" = $1 AND phone = ANY($2::text[]) LIMIT 1`,
    [tenantId, phoneLookupValues(phone)],
  );

  if (rows[0]) return { id: rows[0].id };
  if (!text(row.name)) return { error: "No customer with this phone. Add a name to create one." };

  const id = uuid();
  await db.query(
    `INSERT INTO customers (id, "tenantId", phone, name, source, "createdAt") VALUES ($1, $2, $3, $4, 'walkin', $5)`,
    [id, tenantId, phone, text(row.name).slice(0, 200), new Date().toISOString()],
  );

  return { id, created: true };
}

/* Plans by name key. A plan the store does not have yet is created from the owner's reviewed numbers. */
function planResolver(db, tenantId, specs) {
  const byKey = new Map();
  const byId = new Map();
  const created = [];
  let loaded = false;

  const load = async () => {
    const { rows } = await db.query(`SELECT id, name, price, "isActive" FROM membership_plans WHERE "tenantId" = $1`, [tenantId]);
    for (const plan of rows) {
      byKey.set(planKey(plan.name), plan);
      byId.set(plan.id, plan);
    }
    loaded = true;
  };

  return {
    created,
    async resolve(name, planId = "") {
      if (!loaded) await load();

      if (planId) return byId.get(planId) || null;

      const key = planKey(name);
      if (byKey.has(key)) return byKey.get(key);

      const spec = specs.get(key) || {};
      const id = uuid();
      const plan = { id, name: text(name).slice(0, 200), price: Math.max(0, Number(spec.price) || 0), isActive: true };

      await db.query(
        `INSERT INTO membership_plans (
           id, "tenantId", name, price, "durationDays", "discountPercent", "createdAt",
           "walletCredit", benefits, "applicableProductIds", "applicableCategoryIds"
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)`,
        [
          id,
          tenantId,
          plan.name,
          Math.max(0, Number(spec.price) || 0),
          Math.max(0, Math.trunc(Number(spec.durationDays ?? 365) || 0)),
          Math.min(100, Math.max(0, Number(spec.discountPercent) || 0)),
          new Date().toISOString(),
        ],
      );

      byKey.set(key, plan);
      created.push(plan.name);
      return plan;
    },
  };
}

/**
 * Enrolls each row's customer in the plan named on the row as an individual member, paid by
 * hand. A plan the store lacks is created first. A customer already active on the plan is
 * skipped, not renewed. Every row has its own outcome, so one failure does not stop the
 * rest; idempotencyKey makes a retry safe.
 */
export async function importMemberships({ tenantId, rows, newPlans = [], idempotencyKey, createdBy }) {
  const db = getDb();
  const specs = new Map(newPlans.map((spec) => [planKey(spec.name), spec]));
  const plans = planResolver(db, tenantId, specs);
  const seen = new Set();
  const results = [];

  for (const row of rows) {
    const phone = rowPhone(row);
    const label = text(row.name) || phone;
    const rowKey = `${phone}|${row.planId || planKey(row.plan)}`;

    if (seen.has(rowKey)) {
      results.push({ label, status: "skipped", reason: "Repeated phone for this plan in the file" });
      continue;
    }
    seen.add(rowKey);

    try {
      const plan = await plans.resolve(row.plan, row.planId);
      if (!plan) {
        results.push({ label, status: "failed", reason: "The chosen plan no longer exists" });
        continue;
      }
      if (!plan.isActive) {
        results.push({ label, status: "failed", reason: `The plan "${plan.name}" is not active` });
        continue;
      }

      const customer = await findOrAddCustomer(db, tenantId, row, phone);
      if (customer.error) {
        results.push({ label, status: "failed", reason: customer.error });
        continue;
      }

      const { rows: active } = await db.query(
        `SELECT 1 FROM customer_memberships WHERE "tenantId" = $1 AND "customerId" = $2 AND "planId" = $3 AND status = 'active' LIMIT 1`,
        [tenantId, customer.id, plan.id],
      );
      if (active.length) {
        results.push({ label, status: "skipped", reason: `Already an active member of ${plan.name}` });
        continue;
      }

      const result = await enrollCustomerInPlan({
        tenantId,
        customerId: customer.id,
        planId: plan.id,
        paymentType: "manual",
        ...enrollmentAmounts(plan.price, row.amountPaid),
        createdBy,
        idempotencyKey: `${idempotencyKey}:${customer.id}:${plan.id}`,
      });

      results.push(
        result.ok
          ? { label, status: "enrolled" }
          : { label, status: "failed", reason: result.error },
      );
    } catch (error) {
      console.error("Membership import row error:", error);
      results.push({ label, status: "failed", reason: "Could not enroll this customer" });
    }
  }

  const count = (status) => results.filter((result) => result.status === status).length;

  return {
    enrolled: count("enrolled"),
    skipped: count("skipped"),
    failed: count("failed"),
    plansCreated: plans.created,
    results,
  };
}

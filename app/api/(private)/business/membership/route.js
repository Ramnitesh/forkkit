import { getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requireModule } from "@/api/_lib/auth";
import {
  getActiveCustomerMembership,
  coveredProducts,
  itemUsageCounts,
  enrollCustomerInPlan,
  cleanupDuplicateEnrollments,
  collectMembershipDue,
  cancelMembership,
  deleteMembership,
  createSharedRun,
  topUpShare,
} from "@/lib/growth/membership";
import { amountDueSql, creditLeft, creditLeftSql, groupDueSql, paidAmount } from "@/lib/growth/membership-balance";
import { cancelSharedRun, deleteSharedRun, withdrawShare } from "@/lib/growth/membership-shared-actions";
import {
  GROUP_NAME_TAKEN,
  groupBelongsToStore,
  groupNameTaken,
  isGroupNameConflict,
} from "@/lib/growth/membership-group-names";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { withDisplayName, withDisplayNames } from "@/lib/catalog/display-names";

/**
 * Normalize a plan's applicable-scope arrays from the request body:
 * accepts comma-separated strings or arrays of ids.
 */
function parseScope(value) {
  const raw = Array.isArray(value)
    ? value
    : String(value || "")
        .split(",")
        .map((part) => part.trim());

  return [...new Set(raw.map(String).filter(Boolean))];
}

/**
 * Normalize the benefits list (array of short strings).
 */
function parseBenefits(value) {
  const raw = Array.isArray(value)
    ? value
    : String(value || "")
        .split("\n")
        .map((part) => part.trim());

  return raw.map(String).filter(Boolean).slice(0, 20);
}

/**
 * GET /api/business/membership - plans + groups + enrolled customers.
 *
 * Membership module. The dashboard reads everything it needs for the
 * Membership page in one call.
 */
export async function GET(request) {
  /*
   * Any-of grants: the dashboard needs "membership", but the POS
   * counter only reads a customer's membership for the "Apply
   * membership discount" toggle - that's part of taking an order, so
   * "orders" staff pass too.
   */
  const { user, error } = await requireModule(request, "membership", [
    "membership",
    "orders",
  ]);

  if (error) return error;

  try {
    const db = getDb();

    await db.query(
      `
        UPDATE customer_memberships
        SET status = 'expired'
        WHERE "tenantId" = $1
          AND status = 'active'
          AND "expiresAt" IS NOT NULL
          AND "expiresAt" <= $2
      `,
      [user.tenantId, new Date().toISOString()],
    );

    await cleanupDuplicateEnrollments(user.tenantId);

    /*
     * Lightweight single-customer lookup (used by the POS counter to
     * show the "Apply membership discount" toggle for a linked member).
     */
    const { searchParams } = new URL(request.url);

    const quickCustomerId = searchParams.get("customerId");

    if (quickCustomerId) {
      const membership = await getActiveCustomerMembership(
        user.tenantId,
        quickCustomerId,
      );

      /* What the plan covers, so the counter can offer it only where it can pay. */
      const covered = membership ? await coveredProducts(user.tenantId, membership) : null;
      const maxUses = Math.max(0, Number(membership?.maxUsesPerMembership || 0));
      const maxUsesPerItem = Math.max(0, Number(membership?.maxUsesPerItem || 0));
      const itemUses = maxUsesPerItem ? await itemUsageCounts(db, membership.id) : {};

      return json({
        customerId: quickCustomerId,
        membership: membership
          ? {
              id: membership.id,
              planId: membership.planId,
              planName: membership.planName,
              discountPercent: Number(membership.discountPercent || 0),
              paid: paidAmount(membership),
              remaining: creditLeft(membership),
              sharedRunId: membership.sharedRunId || null,
              isShared: Boolean(membership.sharedRunId),
              contributed: Number(membership.pricePaid || 0),
              coveredProductIds: covered ? covered.map((item) => String(item.id)) : null,
              maxUsesPerItem,
              itemUses,
              usesRemaining: maxUses
                ? Math.max(0, maxUses - Number(membership.usesCount || 0))
                : null,
            }
          : null,
      });
    }

    const [plans, groups, memberships, walletRows, catalogRows] = await Promise.all([
      db.query(
        `
          SELECT
            p.id, p.name, p.description, p.price, p."durationDays",
            p."discountPercent", p."isActive", p."orderIndex",
            p."maxUsesPerMembership", p."maxUsesPerItem", p."walletCredit",
            p.benefits, p."applicableProductIds", p."applicableCategoryIds",
            (
              SELECT COUNT(*)::int
              FROM customer_memberships m
              WHERE m."planId" = p.id AND m.status = 'active'
            ) AS "activeMembers",
            (
              SELECT COUNT(*)::int
              FROM customer_memberships m
              WHERE m."planId" = p.id
            ) AS "totalMembers",
            (
              SELECT COALESCE(SUM(m."discountSaved"), 0)
              FROM customer_memberships m
              WHERE m."planId" = p.id
            ) AS "totalDiscountGiven",
            (
              SELECT COALESCE(SUM(m."amountPaid"), 0)
              FROM customer_memberships m
              WHERE m."planId" = p.id
            ) AS "totalRevenue"
          FROM membership_plans p
          WHERE p."tenantId" = $1
          ORDER BY p."orderIndex", p."createdAt"
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT
            g.id, g.name, g.description, g."planId", g."isShared",
            p.name AS "planName",
            p.price AS "planPrice",
            (
              SELECT COALESCE(SUM(m."pricePaid"), 0)
              FROM customer_memberships m
              WHERE m."groupId" = g.id
            ) AS "funded",
            (
              SELECT COUNT(*)::int
              FROM membership_group_members gm
              WHERE gm."groupId" = g.id
            ) AS "memberCount"
          FROM membership_groups g
          LEFT JOIN membership_plans p ON p.id = g."planId"
          WHERE g."tenantId" = $1
          ORDER BY g."createdAt" DESC
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT
            m.id, m."customerId", m."planId", m."groupId", m."sharedRunId",
            m.status, m."pricePaid",
            m."amountPaid", m."paymentType",
            m."startedAt", m."expiresAt", m."createdAt",
            m."usesCount", m."discountReceived", m."discountSaved",
            m."walletUsed",
            m."totalSpend",
            ${creditLeftSql("m")} AS "remaining",
            ${amountDueSql("m")} AS "due",
            ${groupDueSql("m", "p.price")} AS "groupDue",
            p.price AS "planPrice",
            (
              SELECT jsonb_build_object(
                'id', u.id,
                'orderId', u."orderId",
                'type', u.type,
                'createdAt', u."createdAt",
                'discountAmount', u."discountAmount",
                'balanceDraw', u."balanceDraw",
                'totalAmount', u."totalAmount"
              )
              FROM membership_usages u
              WHERE u."membershipId" = m.id
              ORDER BY u."createdAt" DESC
              LIMIT 1
            ) AS "lastUsage",
            c.name AS "customerName", c.phone AS "customerPhone",
            p.name AS "planName", p."discountPercent",
            p."maxUsesPerMembership"
          FROM customer_memberships m
          JOIN customers c ON c.id = m."customerId"
          JOIN membership_plans p ON p.id = m."planId"
          WHERE m."tenantId" = $1
          ORDER BY (m.status = 'active') DESC, m."createdAt" DESC
          LIMIT 300
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT id, name, phone, "walletBalance"
          FROM customers
          WHERE "tenantId" = $1 AND "isActive" = true
          ORDER BY name NULLS LAST
          LIMIT 500
        `,
        [user.tenantId],
      ),
      db.query(
        `
          SELECT
            pr.id,
            pr.name,
            pr.price,
            pr."categoryId",
            c.name AS "categoryName"
          FROM products pr
          LEFT JOIN categories c ON c.id = pr."categoryId"
          WHERE pr."tenantId" = $1
          ORDER BY c.name NULLS LAST, pr.name
        `,
        [user.tenantId],
      ),
    ]);

    return json({
      plans: plans.rows,
      groups: groups.rows,
      memberships: memberships.rows,
      customers: walletRows.rows,
      products: catalogRows.rows.map((row) => ({
        id: row.id,
        name: withDisplayName({ name: row.name }).name,
        price: row.price,
        categoryId: row.categoryId,
        categoryName: row.categoryName
          ? withDisplayName({ name: row.categoryName }).name
          : row.categoryName,
      })),
      categories: catalogRows.rows.reduce((acc, row) => {
        if (row.categoryId && !acc.some((c) => c.id === row.categoryId)) {
          acc.push({
            id: row.categoryId,
            name: withDisplayName({ name: row.categoryName }).name,
          });
        }

        return acc;
      }, []),
    });

  } catch (e) {
    console.error("Membership GET error:", e);
    return err("Failed to load membership data", 500);
  }
}

/**
 * POST /api/business/membership - mutations.
 *
 * Body: { action, ... }
 *   action = "create-plan"  { name, price, durationDays, discountPercent, description? }
 *   action = "update-plan"  { planId, ...fields }
 *   action = "delete-plan"  { planId }
 *   action = "enroll"       { customerId | customerIds[], planId, paymentType: 'wallet'|'manual', groupId?, amountPaid? (part payment; blank = full) }
 *   action = "cancel"       { membershipId }
 *   action = "create-group" { name, description?, planId?, customerIds?[] }
 *   action = "update-group" { groupId, name?, description?, planId? }
 *   action = "delete-group" { groupId }
 *   action = "group-add-customers"    { groupId, customerIds[] }
 *   action = "group-remove-customer"  { groupId, customerId }
 *   action = "create-shared"  { planId, contributions[], groupName | groupId, renewRunId? }
 *   action = "cancel-shared"  { runId }
 *   action = "delete-shared"  { runId }
 *   action = "withdraw"       { membershipId }  refunds the unused share to the wallet
 */
export async function POST(request) {
  const { user, error } = await requireModule(request, "membership", "membership");

  if (error) return error;

  try {
    const db = getDb();

    const tenantId = user.tenantId;

    const body = await request.json();
    const invalid = refuseBody(privateBodies.membershipAdmin, body);
    if (invalid) return invalid;

    const action = String(body.action || "");

    /* ---------------- PLANS ---------------- */

    if (action === "create-plan") {
      const name = String(body.name || "").trim();

      if (!name) return err("Plan name is required", 400);

      const price = Math.max(0, Number(body.price || 0));

      if (!Number.isFinite(price)) return err("Invalid price", 400);

      const durationDays = Math.max(
        0,
        Math.trunc(Number(body.durationDays || 365)),
      );

      const discountPercent = Math.min(
        100,
        Math.max(0, Number(body.discountPercent || 0)),
      );

      const maxUsesPerMembership = Math.max(
        0,
        Math.trunc(Number(body.maxUsesPerMembership || 0)),
      );

      const maxUsesPerItem = Math.max(
        0,
        Math.trunc(Number(body.maxUsesPerItem || 0)),
      );

      const walletCredit = Math.max(0, Number(body.walletCredit || 0));

      if (!Number.isFinite(walletCredit)) return err("Invalid wallet credit", 400);

      const benefits = parseBenefits(body.benefits);

      const applicableProductIds = parseScope(body.applicableProductIds);

      const applicableCategoryIds = parseScope(body.applicableCategoryIds);

      const id = (
        await db.query(
          `
            INSERT INTO membership_plans (
              id, "tenantId", name, description, price,
              "durationDays", "discountPercent", "createdAt",
              "maxUsesPerMembership", "maxUsesPerItem", "walletCredit",
              benefits, "applicableProductIds", "applicableCategoryIds"
            )
            VALUES (
              gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7,
              $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb
            )
            RETURNING id
          `,
          [
            tenantId,
            name,
            String(body.description || "").trim() || null,
            price,
            durationDays,
            discountPercent,
            new Date().toISOString(),
            maxUsesPerMembership || null,
            maxUsesPerItem || null,
            walletCredit,
            JSON.stringify(benefits),
            JSON.stringify(applicableProductIds),
            JSON.stringify(applicableCategoryIds),
          ],
        )
      ).rows[0].id;

      return json({ success: true, planId: id }, 201);
    }

    if (action === "update-plan") {
      const planId = String(body.planId || "");

      if (!planId) return err("planId is required", 400);

      const setParts = [];

      const values = [];

      let index = 1;

      if (body.name !== undefined) {
        const name = String(body.name || "").trim();

        if (!name) return err("Name cannot be empty", 400);

        setParts.push(`"name"=$${index++}`);
        values.push(name);
      }

      if (body.description !== undefined) {
        setParts.push(`"description"=$${index++}`);
        values.push(String(body.description || "").trim() || null);
      }

      if (body.price !== undefined) {
        const price = Math.max(0, Number(body.price || 0));

        if (!Number.isFinite(price)) return err("Invalid price", 400);

        setParts.push(`"price"=$${index++}`);
        values.push(price);
      }

      if (body.durationDays !== undefined) {
        setParts.push(`"durationDays"=$${index++}`);
        values.push(Math.max(0, Math.trunc(Number(body.durationDays || 0))));
      }

      if (body.discountPercent !== undefined) {
        setParts.push(`"discountPercent"=$${index++}`);
        values.push(
          Math.min(100, Math.max(0, Number(body.discountPercent || 0))),
        );
      }

      if (body.maxUsesPerMembership !== undefined) {
        setParts.push(`"maxUsesPerMembership"=$${index++}`);
        values.push(
          Math.max(0, Math.trunc(Number(body.maxUsesPerMembership || 0))) || null,
        );
      }

      if (body.maxUsesPerItem !== undefined) {
        setParts.push(`"maxUsesPerItem"=$${index++}`);
        values.push(
          Math.max(0, Math.trunc(Number(body.maxUsesPerItem || 0))) || null,
        );
      }

      if (body.walletCredit !== undefined) {
        const walletCredit = Math.max(0, Number(body.walletCredit || 0));

        if (!Number.isFinite(walletCredit)) return err("Invalid wallet credit", 400);

        setParts.push(`"walletCredit"=$${index++}`);
        values.push(walletCredit);
      }

      if (body.benefits !== undefined) {
        setParts.push(`benefits=$${index++}::jsonb`);
        values.push(JSON.stringify(parseBenefits(body.benefits)));
      }

      if (body.applicableProductIds !== undefined) {
        setParts.push(`"applicableProductIds"=$${index++}::jsonb`);
        values.push(JSON.stringify(parseScope(body.applicableProductIds)));
      }

      if (body.applicableCategoryIds !== undefined) {
        setParts.push(`"applicableCategoryIds"=$${index++}::jsonb`);
        values.push(JSON.stringify(parseScope(body.applicableCategoryIds)));
      }

      if (body.isActive !== undefined) {
        setParts.push(`"isActive"=$${index++}`);
        values.push(Boolean(body.isActive));
      }

      if (!setParts.length) return err("Nothing to update", 400);

      values.push(planId, tenantId);

      const { rows } = await db.query(
        `
          UPDATE membership_plans
          SET ${setParts.join(", ")}
          WHERE id = $${index++} AND "tenantId" = $${index}
          RETURNING id
        `,
        values,
      );

      if (!rows[0]) return err("Plan not found", 404);

      return json({ success: true });
    }

    if (action === "delete-plan") {
      const { rowCount } = await db.query(
        `
          DELETE FROM membership_plans
          WHERE id = $1 AND "tenantId" = $2
        `,
        [String(body.planId || ""), tenantId],
      );

      if (!rowCount) return err("Plan not found", 404);

      return json({ success: true });
    }

    /* ---------------- ENROLLMENT ---------------- */

    if (action === "enroll") {
      const planId = String(body.planId || "");

      if (!planId) return err("planId is required", 400);

      const ids = Array.isArray(body.customerIds)
        ? body.customerIds.map(String)
        : [String(body.customerId || "")];

      const customerIds = [...new Set(ids.filter(Boolean))];

      if (!customerIds.length) return err("Select at least one customer", 400);

      const idempotencyKey =
        String(
          body.idempotencyKey || request.headers.get("idempotency-key") || "",
        ).trim() || null;

      const paymentType = body.paymentType === "wallet" ? "wallet" : "manual";

      const groupId = body.groupId ? String(body.groupId) : null;

      /* Blank = paid in full. Otherwise a part payment per customer; the rest is due. */
      const hasPartial = body.amountPaid !== undefined && body.amountPaid !== null && body.amountPaid !== "";
      const amountPaid = hasPartial ? Number(body.amountPaid) : null;

      if (hasPartial && (!Number.isFinite(amountPaid) || amountPaid < 0)) {
        return err("Enter a valid amount paid", 400);
      }

      const results = [];

      for (const customerId of customerIds) {
        const result = await enrollCustomerInPlan({
          tenantId,
          customerId,
          planId,
          paymentType,
          amountPaid,
          createdBy: user.userId,
          groupId,
          idempotencyKey: idempotencyKey
            ? `${idempotencyKey}:${customerId}`
            : null,
        });

        results.push({ customerId, ...result });

        /*
         * Group enrollment: link the customer to the group too.
         */
        if (groupId && result.ok) {
          await db.query(
            `
              INSERT INTO membership_group_members ("groupId", "customerId", "createdAt")
              VALUES ($1, $2, $3)
              ON CONFLICT ("groupId", "customerId") DO NOTHING
            `,
            [groupId, customerId, new Date().toISOString()],
          );
        }
      }

      const failed = results.filter((r) => !r.ok);

      return json(
        {
          success: failed.length === 0,
          enrolled: results.filter((r) => r.ok).length,
          failures: failed.map((f) => ({
            customerId: f.customerId,
            error: f.error,
          })),
          results,
        },
        failed.length ? 207 : 201,
      );
    }

    if (action === "collect-due") {
      const result = await collectMembershipDue({
        tenantId,
        membershipId: String(body.membershipId || ""),
        amount: body.amount,
        paymentType: body.paymentType === "wallet" ? "wallet" : "manual",
      });

      if (!result.ok) return err(result.error, 400);

      return json({ success: true, ...result });
    }

    if (action === "cancel") {
      const ok = await cancelMembership(
        tenantId,
        String(body.membershipId || ""),
      );

      if (!ok) return err("Active membership not found", 404);

      return json({ success: true });
    }

    if (action === "delete-membership") {
      const result = await deleteMembership(
        tenantId,
        String(body.membershipId || ""),
      );

      if (!result.ok) {
        return err(result.error || "Unable to delete membership", 400);
      }

      return json({ success: true });
    }

    /* ---------------- GROUPS ---------------- */

    if (action === "create-group") {
      const name = String(body.name || "").trim();

      if (!name) return err("Group name is required", 400);

      if (await groupNameTaken(db, tenantId, name)) return err(GROUP_NAME_TAKEN, 409);

      const id = (
        await db.query(
          `
            INSERT INTO membership_groups (id, "tenantId", name, description, "planId", "createdAt")
            VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5)
            RETURNING id
          `,
          [
            tenantId,
            name,
            String(body.description || "").trim() || null,
            body.planId ? String(body.planId) : null,
            new Date().toISOString(),
          ],
        )
      ).rows[0].id;

      const customerIds = Array.isArray(body.customerIds)
        ? body.customerIds.map(String).filter(Boolean)
        : [];

      for (const customerId of customerIds) {
        await db.query(
          `
            INSERT INTO membership_group_members ("groupId", "customerId", "createdAt")
            VALUES ($1, $2, $3)
            ON CONFLICT ("groupId", "customerId") DO NOTHING
          `,
          [id, customerId, new Date().toISOString()],
        );
      }

      return json({ success: true, groupId: id }, 201);
    }

    if (action === "update-group") {
      const groupId = String(body.groupId || "");

      if (!groupId) return err("groupId is required", 400);

      const setParts = [];

      const values = [];

      let index = 1;

      if (body.name !== undefined) {
        const name = String(body.name || "").trim();

        if (!name) return err("Name cannot be empty", 400);

        if (await groupNameTaken(db, tenantId, name, groupId)) return err(GROUP_NAME_TAKEN, 409);

        setParts.push(`"name"=$${index++}`);
        values.push(name);
      }

      if (body.description !== undefined) {
        setParts.push(`"description"=$${index++}`);
        values.push(String(body.description || "").trim() || null);
      }

      if (body.planId !== undefined) {
        setParts.push(`"planId"=$${index++}`);
        values.push(body.planId ? String(body.planId) : null);
      }

      if (!setParts.length) return err("Nothing to update", 400);

      values.push(groupId, tenantId);

      const { rows } = await db.query(
        `
          UPDATE membership_groups
          SET ${setParts.join(", ")}
          WHERE id = $${index++} AND "tenantId" = $${index}
          RETURNING id
        `,
        values,
      );

      if (!rows[0]) return err("Group not found", 404);

      return json({ success: true });
    }

    if (action === "delete-group") {
      const { rowCount } = await db.query(
        `
          DELETE FROM membership_groups
          WHERE id = $1 AND "tenantId" = $2
        `,
        [String(body.groupId || ""), tenantId],
      );

      if (!rowCount) return err("Group not found", 404);

      return json({ success: true });
    }

    if (action === "group-add-customers") {
      const groupId = String(body.groupId || "");

      const customerIds = (Array.isArray(body.customerIds)
        ? body.customerIds
        : []
      ).map(String);

      if (!groupId || !customerIds.length) {
        return err("groupId and customerIds are required", 400);
      }

      if (!(await groupBelongsToStore(db, tenantId, groupId))) return err("Group not found", 404);

      for (const customerId of customerIds) {
        await db.query(
          `
            INSERT INTO membership_group_members ("groupId", "customerId", "createdAt")
            VALUES ($1, $2, $3)
            ON CONFLICT ("groupId", "customerId") DO NOTHING
          `,
          [groupId, customerId, new Date().toISOString()],
        );
      }

      return json({ success: true });
    }

    if (action === "group-remove-customer") {
      if (!(await groupBelongsToStore(db, tenantId, String(body.groupId || "")))) {
        return err("Group not found", 404);
      }

      const { rowCount } = await db.query(
        `
          DELETE FROM membership_group_members
          WHERE "groupId" = $1 AND "customerId" = $2
        `,
        [String(body.groupId || ""), String(body.customerId || "")],
      );

      if (!rowCount) return err("Customer not in group", 404);

      return json({ success: true });
    }

    /* ---------------- SHARED (GROUP-FUNDED) MEMBERSHIPS ---------------- */

    if (action === "create-shared") {
      const planId = String(body.planId || "");

      if (!planId) return err("planId is required", 400);

      const contributions = Array.isArray(body.contributions)
        ? body.contributions
            .map((c) => ({
              customerId: String(c?.customerId || "").trim(),
              amount: Math.max(0, Number(c?.amount || 0)),
              paymentType: c?.paymentType === "wallet" ? "wallet" : "manual",
            }))
            .filter((c) => c.customerId && c.amount > 0)
        : [];

      const result = await createSharedRun({
        tenantId,
        planId,
        contributions,
        createdBy: user.userId,
        groupId: body.groupId ? String(body.groupId) : null,
        groupName: body.groupName ? String(body.groupName) : null,
        groupDescription: body.groupDescription
          ? String(body.groupDescription)
          : null,
        renewRunId: body.renewRunId ? String(body.renewRunId) : null,
      });

      if (!result.ok) return err(result.error || "Unable to create shared membership", 400);

      return json(
        {
          success: true,
          runId: result.runId,
          groupId: result.groupId,
          memberIds: result.memberIds,
        },
        201,
      );
    }

    if (action === "cancel-shared" || action === "delete-shared") {
      const end = action === "cancel-shared" ? cancelSharedRun : deleteSharedRun;
      const result = await end(tenantId, String(body.runId || ""));

      if (!result.ok) return err(result.error, 400);

      return json({ success: true, ...result });
    }

    if (action === "withdraw") {
      const result = await withdrawShare({
        tenantId,
        membershipId: String(body.membershipId || ""),
        createdBy: user.userId,
      });

      if (!result.ok) return err(result.error, 400);

      return json({ success: true, ...result });
    }

    if (action === "add-contribution") {
      const result = await topUpShare({
        tenantId,
        membershipId: String(body.membershipId || ""),
        amount: Math.max(0, Number(body.amount || 0)),
        paymentType: body.paymentType === "wallet" ? "wallet" : "manual",
        createdBy: user.userId,
      });

      if (!result.ok) return err(result.error || "Unable to add contribution", 400);

      return json({ success: true, ...result });
    }

    return err("Unknown action", 400);
  } catch (e) {
    if (isGroupNameConflict(e)) return err(GROUP_NAME_TAKEN, 409);

    console.error("Membership POST error:", e);
    return err("Membership action failed", 500);
  }
}

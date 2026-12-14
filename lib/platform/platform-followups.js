import { v4 as uuid } from "uuid";
import { getDb, ensureSchema } from "../core/mongodb.js";
import { getCatalogEntitlement } from "../growth/plan-limits.js";

function cleanText(value, max = 2000) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
}

function safeJson(v) {
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

export async function addFollowupNote({
  tenantId,
  note,
  createdBy,
  createdByName,
  nextFollowUpAt = null,
  status = "open",
}) {
  await ensureSchema();
  const db = getDb();
  const cleanNote = cleanText(note, 4000);
  if (!tenantId) return { ok: false, error: "tenantId is required." };
  if (!cleanNote) return { ok: false, error: "Discussion note is required." };

  const { rows: tenantRows } = await db.query(
    `SELECT id, name, slug FROM tenants WHERE id = $1 LIMIT 1`,
    [tenantId]
  );
  if (!tenantRows[0]) return { ok: false, error: "Store not found." };

  const id = uuid();
  const now = new Date().toISOString();
  const safeStatus = ["open", "done"].includes(String(status)) ? String(status) : "open";
  const nextAt = nextFollowUpAt ? new Date(nextFollowUpAt).toISOString() : null;

  await db.query(
    `INSERT INTO platform_followups (id, "tenantId", note, status, "nextFollowUpAt", "createdBy", "createdByName", "createdAt", "updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      tenantId,
      cleanNote,
      safeStatus,
      nextAt,
      createdBy || null,
      cleanText(createdByName, 200),
      now,
      now,
    ]
  );

  return {
    ok: true,
    note: {
      id,
      tenantId,
      note: cleanNote,
      status: safeStatus,
      nextFollowUpAt: nextAt,
      createdBy,
      createdByName: cleanText(createdByName, 200),
      createdAt: now,
      tenantName: tenantRows[0].name,
      tenantSlug: tenantRows[0].slug,
    },
  };
}

export async function getTenantUsageSnapshot(tenantId) {
  const db = getDb();
  const [entitlement, counts] = await Promise.all([
    getCatalogEntitlement(tenantId),
    db.query(
      `SELECT
         (SELECT COUNT(*)::int FROM products WHERE "tenantId" = $1) AS "productCount",
         (SELECT COUNT(*)::int FROM categories WHERE "tenantId" = $1) AS "categoryCount"`,
      [tenantId]
    ),
  ]);
  const productCount = Number(counts.rows[0]?.productCount || 0);
  const categoryCount = Number(counts.rows[0]?.categoryCount || 0);
  const productLimit = entitlement?.productLimit ?? null;
  const categoryLimit = entitlement?.categoryLimit ?? null;
  const productsExhausted = productLimit !== null && productCount >= productLimit;
  const categoriesExhausted = categoryLimit !== null && categoryCount >= categoryLimit;
  return {
    productCount,
    categoryCount,
    productLimit,
    categoryLimit,
    productsExhausted,
    categoriesExhausted,
    limitExhausted: productsExhausted || categoriesExhausted,
    planTier: entitlement?.tier || "free",
  };
}

export async function getFollowupDetail({ tenantId, limit = 100 }) {
  await ensureSchema();
  const db = getDb();
  if (!tenantId) return { ok: false, error: "tenantId is required." };

  const { rows: tenantRows } = await db.query(
    `SELECT t.id, t.name, t.slug, t.phone, t."whatsappNumber", t.email, t.status, t."createdAt"
     FROM tenants t WHERE t.id = $1 LIMIT 1`,
    [tenantId]
  );
  if (!tenantRows[0]) return { ok: false, error: "Store not found." };
  const tenant = tenantRows[0];

  const [notesRes, interestRes, usage] = await Promise.all([
    db.query(
      `SELECT id, note, status, "nextFollowUpAt", "createdBy", "createdByName", "createdAt"
       FROM platform_followups WHERE "tenantId" = $1 ORDER BY "createdAt" DESC LIMIT $2`,
      [tenantId, Math.min(200, Math.max(1, Number(limit) || 100))]
    ),
    db.query(
      `SELECT id, "eventType", "pagePath", detail, "actorName", "createdAt"
       FROM tenant_activity_events
       WHERE "tenantId" = $1 AND "eventType" IN ('feature_interest','feature_manage_open','plan_chooser_open','feature_requested','payment_submitted','free_plan_activated')
       ORDER BY "createdAt" DESC LIMIT 50`,
      [tenantId]
    ),
    getTenantUsageSnapshot(tenantId),
  ]);

  return {
    ok: true,
    tenant: { ...tenant, ...usage },
    notes: notesRes.rows || [],
    interest: (interestRes.rows || []).map((r) => ({
      ...r,
      detail: typeof r.detail === "string" ? safeJson(r.detail) : r.detail,
    })),
  };
}

export async function getFollowupQueue({ q = "", filter = "all", limit = 200 } = {}) {
  await ensureSchema();
  const db = getDb();
  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
  const term = String(q || "").trim().toLowerCase();
  const params = [];
  let where = "WHERE 1=1";
  if (term) {
    params.push(`%${term}%`);
    where += ` AND (LOWER(t.name) LIKE $${params.length} OR LOWER(t.slug) LIKE $${params.length} OR LOWER(COALESCE(t.phone,'')) LIKE $${params.length} OR LOWER(COALESCE(t."whatsappNumber",'')) LIKE $${params.length})`;
  }

  const { rows } = await db.query(
    `SELECT
      t.id, t.name, t.slug, t.phone, t."whatsappNumber", t.email, t.status, t."createdAt",
      (SELECT COUNT(*)::int FROM products p WHERE p."tenantId" = t.id) AS "productCount",
      (SELECT COUNT(*)::int FROM categories c WHERE c."tenantId" = t.id) AS "categoryCount",
      (
        SELECT json_build_object('eventType', e."eventType", 'createdAt', e."createdAt", 'detail', e.detail)
        FROM tenant_activity_events e
        WHERE e."tenantId" = t.id
          AND e."eventType" IN ('feature_interest','feature_manage_open','plan_chooser_open','feature_requested','payment_submitted')
        ORDER BY e."createdAt" DESC LIMIT 1
      ) AS "lastInterest",
      (
        SELECT COUNT(*)::int FROM tenant_activity_events e
        WHERE e."tenantId" = t.id AND e."eventType" = 'feature_interest'
      ) AS "interestCount",
      (
        SELECT json_build_object('id', f.id, 'note', f.note, 'createdAt', f."createdAt", 'createdByName', f."createdByName", 'status', f.status, 'nextFollowUpAt', f."nextFollowUpAt")
        FROM platform_followups f
        WHERE f."tenantId" = t.id
        ORDER BY f."createdAt" DESC LIMIT 1
      ) AS "lastNote",
      (
        SELECT COUNT(*)::int FROM platform_followups f WHERE f."tenantId" = t.id
      ) AS "noteCount",
      (
        SELECT COUNT(*)::int FROM feature_payment_requests fr WHERE fr."tenantId" = t.id AND fr.status = 'pending'
      ) AS "pendingPaymentCount"
     FROM tenants t
     ${where}
     ORDER BY t."createdAt" DESC NULLS LAST
     LIMIT $${params.length + 1}`,
    [...params, safeLimit]
  );

  const items = [];
  for (const row of rows) {
    const entitlement = await getCatalogEntitlement(row.id);
    const productLimit = entitlement?.productLimit ?? null;
    const categoryLimit = entitlement?.categoryLimit ?? null;
    const productCount = Number(row.productCount || 0);
    const categoryCount = Number(row.categoryCount || 0);
    const productsExhausted = productLimit !== null && productCount >= productLimit;
    const categoriesExhausted = categoryLimit !== null && categoryCount >= categoryLimit;
    const lastInterest = row.lastInterest
      ? typeof row.lastInterest === "string"
        ? safeJson(row.lastInterest)
        : row.lastInterest
      : null;
    if (lastInterest && typeof lastInterest.detail === "string") {
      lastInterest.detail = safeJson(lastInterest.detail);
    }
    const lastNote = row.lastNote
      ? typeof row.lastNote === "string"
        ? safeJson(row.lastNote)
        : row.lastNote
      : null;
    items.push({
      id: row.id,
      name: row.name,
      slug: row.slug,
      phone: row.phone || "",
      whatsappNumber: row.whatsappNumber || "",
      email: row.email || "",
      status: row.status,
      createdAt: row.createdAt,
      productCount,
      categoryCount,
      productLimit,
      categoryLimit,
      productsExhausted,
      categoriesExhausted,
      limitExhausted: productsExhausted || categoriesExhausted,
      planTier: entitlement?.tier || "free",
      lastInterest,
      interestCount: Number(row.interestCount || 0),
      lastNote,
      noteCount: Number(row.noteCount || 0),
      pendingPaymentCount: Number(row.pendingPaymentCount || 0),
    });
  }

  let filtered = items;
  if (filter === "needs_purchase") {
    filtered = items.filter((i) => i.limitExhausted || i.pendingPaymentCount > 0);
  } else if (filter === "interested") {
    filtered = items.filter((i) => i.interestCount > 0 || i.lastInterest);
  } else if (filter === "exhausted") {
    filtered = items.filter((i) => i.limitExhausted);
  } else if (filter === "no_followup") {
    filtered = items.filter(
      (i) => i.noteCount === 0 && (i.limitExhausted || i.interestCount > 0 || i.pendingPaymentCount > 0)
    );
  } else if (filter === "open") {
    filtered = items.filter(
      (i) =>
        i.limitExhausted ||
        i.interestCount > 0 ||
        i.pendingPaymentCount > 0 ||
        (i.lastNote && i.lastNote.status === "open")
    );
  }

  filtered.sort((a, b) => {
    const score = (x) =>
      (x.limitExhausted ? 4 : 0) +
      (x.pendingPaymentCount > 0 ? 3 : 0) +
      (x.interestCount > 0 ? 2 : 0) +
      (x.noteCount === 0 ? 1 : 0);
    return (
      score(b) - score(a) ||
      String(b.lastInterest?.createdAt || b.createdAt || "").localeCompare(
        String(a.lastInterest?.createdAt || a.createdAt || "")
      )
    );
  });

  return { items: filtered, total: filtered.length };
}

import { v4 as uuid } from "uuid";

import { ensureSchema, getDb } from "@/lib/mongodb";

import { json, err, jsonValue } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { supportsDelivery } from "@/lib/business-capabilities";
import { BOOKINGS_KEY } from "@/lib/modules";
import { getCatalogEntitlement } from "@/lib/plan-limits";
import { validateOutletForWrite } from "@/lib/outlets";
import { ensureCustomerRecord } from "@/lib/customers";
import { normalizePhone } from "@/lib/phone";
import { logOrderEvent } from "@/lib/order-events";
import {
  applyMembershipDiscount,
} from "@/lib/membership";
import { getTenantEnabledModules } from "@/lib/wallet";
import { moveOrderWallet } from "@/lib/order-wallet";
import { getMembershipAllowance } from "@/lib/membership";
import {
  BOOKING_MODES,
  ORDER_MODES,
  getRecordAccess,
} from "@/lib/record-access";
import {
  applyResourcePricing,
  createBooking,
  normalizeBookingType,
} from "@/lib/bookings";
import { PAYMENT_SOURCES, normalizePaymentSource } from "@/lib/payment-source";
import { bindFulfillmentInstant } from "@/lib/order-window";
import { computeOrderPricing } from "@/lib/order-pricing";
import {
  normalizeOrderPayments,
  paymentsTotal,
} from "@/lib/order-payments";
import { nextOrderToken } from "@/lib/order-token";
import { deductProductStockForOrder } from "@/lib/inventory";

/*
 * An order gets exactly one invoice (unique index on invoices."orderId"),
 * created automatically when the order is completed. Joined in as a LATERAL
 * so the list can offer a direct link to it. The aliases deliberately avoid
 * colliding with the orders column names, which are selected unqualified.
 */
const INVOICE_JOIN = `
  LEFT JOIN LATERAL (
    SELECT i.id AS "invoiceId", i.number AS "invoiceNumber", i.status AS "invoiceStatus"
    FROM invoices i
    WHERE i."orderId" = orders.id
      AND i."tenantId" = orders."tenantId"
    LIMIT 1
  ) inv ON TRUE
`;

const ORDER_PROJECTION = `
  SELECT
    id,
    "tenantId",
    "tenantSlug",
    "outletId",
    "customerId",
    customer,
    mode,
    "scheduledAt",
    occasion,
    "cakeMessage",
    notes,
    items,
    subtotal,
    "deliveryFee",
    total,
    status,
    "paymentType",
    "paymentAmount",
    "paymentStatus",
    "paymentScreenshot",
    "paymentMethod",
    "assignedStaffId",
    "resourceId",
    "bookingId",
    "membershipDiscount",
    "membershipPlanId",
    "membershipId",
    "membershipApplied",
    "membershipItems",
    "membershipEligibleAmount",
    "manualDiscount",
    "taxRate",
    "taxAmount",
    "payments",
    "token",
    "tokenDate",
    "tokenNumber",
    "walletApplied",
    "membershipWalletPaid",
    "paymentSource",
    "checkOut",
    nights,
    "createdAt",
    COALESCE(
      (
        SELECT json_agg(
          br."resourceId"
          ORDER BY br."createdAt" ASC, br."resourceId" ASC
        )
        FROM booking_resources br
        WHERE br."bookingId" = orders."bookingId"
          AND br."tenantId" = orders."tenantId"
      ),
      CASE
        WHEN orders."resourceId" IS NOT NULL
          THEN json_build_array(orders."resourceId")
        ELSE NULL
      END
    ) AS "resourceIds"
  FROM orders
`;

import {
  ORDER_STAGE_STATUSES,
  normalizeOrderStatus,
} from "@/lib/order-status";
import {
  buildStageStatusMap,
  buildStages,
  kindForMode,
  kindForRecordType,
  resolveOrderStatusSettings,
  resolveTenantStatus,
  withOrphanStage,
} from "@/lib/order-status-config";
import { normalizeOrderItems } from "@/lib/order-items";
import { applyVariantCombinationPricing } from "@/lib/order-product-pricing";
import { resolveAssignedStaffId } from "@/lib/assign-staff";
import {
  getStaffRecordScope,
  isStaffRole,
} from "@/lib/staff-access";

/** GET /api/business/orders - tenant's orders & bookings. */
export async function GET(request) {
  const { user, error } = await requirePermission(request, "orders", "read");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();

    const { searchParams } = new URL(request.url);

    const outletFilter = searchParams.get("outletId") || null;

    /*
     * Staff visibility is part of the tenant scope, not a client-side
     * filter. When the paid `teams` feature is active, a staff-role user
     * only ever sees records assigned to their own id. Owners, managers and
     * every tenant without the teams feature keep the existing all-record
     * view. Adding this to the base WHERE is deliberate: the list rows,
     * the pager count and every stage/type/header badge are all built from
     * the same scope, so they cannot disagree.
     */
    const enabledModules = await getTenantEnabledModules(user.tenantId);

    const teamsEnabled = enabledModules.includes("teams");

    const staffScopeId =
      teamsEnabled && isStaffRole(user) ? user.userId : null;

    /* --- Filters ---------------------------------------------------
       Every filter value from the query string is bound as a parameter;
       none of it is concatenated into the SQL text. Mirrors the pattern
       in app/api/(private)/business/invoices/route.js.
    --------------------------------------------------------------- */

    const params = [user.tenantId, outletFilter];

    let baseWhere = `"tenantId" = $1 AND ($2::text IS NULL OR "outletId" = $2::text)`;

    let staffClause = "";

    if (staffScopeId) {
      params.push(staffScopeId);
      staffClause = ` AND "assignedStaffId" = $${params.length}`;
      baseWhere += staffClause;
    }

    /*
     * TYPE - order vs booking.
     *
     * Also previously client-side, which made the counts disagree with the
     * rows (and made "6 of 16" appear when the other 10 were bookings). The
     * SQL mirrors getRecordKind(): a recognised mode wins, and a record with
     * no recognised mode falls back to whether it carries a schedule.
     */
    const bookingModeSql = BOOKING_MODES.map((mode) => `'${mode}'`).join(", ");
    const orderModeSql = ORDER_MODES.map((mode) => `'${mode}'`).join(", ");

    const typeParam = String(searchParams.get("type") || "")
      .trim()
      .toLowerCase();

    // Only these two values narrow the list. Anything else (including the
    // page's pseudo-type "calendar") means "both record types".
    const recordTypeFilter =
      typeParam === "order" || typeParam === "booking" ? typeParam : "";

    let typeClause = "";

    if (recordTypeFilter === "booking") {
      typeClause = ` AND (
        LOWER(TRIM(COALESCE(mode, ''))) IN (${bookingModeSql})
        OR (
          LOWER(TRIM(COALESCE(mode, ''))) NOT IN (${orderModeSql})
          AND NULLIF("scheduledAt", '') IS NOT NULL
        )
      )`;
    } else if (recordTypeFilter === "order") {
      typeClause = ` AND (
        LOWER(TRIM(COALESCE(mode, ''))) IN (${orderModeSql})
        OR (
          LOWER(TRIM(COALESCE(mode, ''))) NOT IN (${bookingModeSql})
          AND NULLIF("scheduledAt", '') IS NULL
        )
      )`;
    }

    /*
     * The same classification as a SELECT expression. The badge query scans
     * every type once and groups by this value, so it can produce both the
     * type-scoped stage counts and the all-types header total.
     */
    const recordKindSql = `CASE
      WHEN LOWER(TRIM(COALESCE(mode, ''))) IN (${bookingModeSql}) THEN 'booking'
      WHEN LOWER(TRIM(COALESCE(mode, ''))) IN (${orderModeSql}) THEN 'order'
      WHEN NULLIF("scheduledAt", '') IS NOT NULL THEN 'booking'
      ELSE 'order'
    END`;

    /*
     * The tenant's workflow config decides which stage tabs exist. Read it
     * before the badge/filter queries so the tabs, their counts and the SQL
     * status filter all describe exactly the same workflow. The row is reused
     * below for the template (record access) and the response payload.
     */
    const { rows: tenantRows } = await db.query(
      `
        SELECT id, slug, name, template, "orderStatusSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const tenant = tenantRows[0] || null;
    const statusConfig = resolveOrderStatusSettings(tenant || {});
    const workflowStages = withOrphanStage(
      buildStages(statusConfig, kindForRecordType(recordTypeFilter)),
    );
    const stageStatusMap = buildStageStatusMap(workflowStages);
    const visibleStageStatuses = [
      ...new Set(
        workflowStages.flatMap((stage) =>
          stage.orphan ? [] : stage.statuses || [],
        ),
      ),
    ];

    /*
     * Fulfillment date, falling back to when the order was placed.
     *
     * Compared as parsed instants, NOT as text. `scheduledAt` is a `text`
     * column holding several different shapes - naive `2026-10-04T20:00`,
     * `2026-10-04T17:30:00`, `...+05:30`, `...000Z` - and a string comparison
     * against a UTC boundary reads the naive ones as UTC. An 8pm booking then
     * sorts past the end of its own IST day, which is `18:30Z`, and "Today"
     * drops it. See lib/order-window.js for the full account.
     *
     * The zone for offset-less values comes from the caller, because the naive
     * strings were typed on the clock of whoever entered them and read back on
     * the same clock. It falls back to the database session zone.
     */
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    /*
     * Date and search are built as separate clauses even though they always
     * ride together in the list WHERE: the badge/count query is allowed to
     * keep the search but must DROP the date window (see scopeWhere below),
     * so the two cannot stay glued into one string.
     *
     * Search is bound FIRST, so the badge/count query's parameter prefix ends
     * exactly at the value its WHERE references - the date params that follow
     * sit outside `scopeParamCount` instead of being bound to a query that
     * never uses them.
     */
    let dateClause = "";
    let searchClause = "";

    // Deep-link support: /business/orders?search= matches the order
    // reference, customer name, or customer phone.
    const search = String(searchParams.get("search") || "")
      .trim()
      .slice(0, 120);

    if (search) {
      params.push(`%${search}%`);
      searchClause += ` AND (id ILIKE $${params.length} OR customer->>'name' ILIKE $${params.length} OR customer->>'phone' ILIKE $${params.length} OR items::text ILIKE $${params.length})`;
    }

    /*
     * The scope query's parameter count. Date, payment and status/stage
     * params are appended below, so the stage-count query can take only the
     * prefix it uses (`params.slice(0, scopeParamCount)`) without Postgres
     * rejecting the extra bindings.
     */
    const scopeParamCount = params.length;

    if (from || to) {
      const { expression } = bindFulfillmentInstant(
        params,
        searchParams.get("tz"),
      );

      // `::timestamptz` on the bound value is not optional. Every value in
      // `params` arrives as text, and Postgres will not compare a `timestamp`
      // against a `text` - it only ever worked here because both sides used to
      // be text. Without the cast this throws "operator does not exist" on the
      // first filtered request rather than returning wrong rows, which at least
      // fails loudly.
      if (from) {
        params.push(from);
        dateClause += ` AND ${expression} >= $${params.length}::timestamptz`;
      }

      if (to) {
        params.push(to);
        dateClause += ` AND ${expression} < $${params.length}::timestamptz`;
      }
    }

    /*
     * SCOPE = tenant/outlet + search, but NOT type, NOT status, NOT the date
     * window and NOT the payment filter. It is the WHERE for the badge/count
     * query, so switching Orders/Bookings, opening a stage, picking a day or
     * filtering paid/unpaid does not move the stage cards or the header
     * total - those filters narrow the list below, and the list simply shows
     * fewer rows than the cards count. The query derives the record kind
     * itself and groups by it.
     */
    const scopeWhere = baseWhere + searchClause;

    /*
     * PAYMENT - paid vs unpaid. A client-side "paid/unpaid" pick fell back to
     * "everything" because `status=paid` is not a record status; this is the
     * real filter, applied to the list only (never to the badge counts).
     * "Unpaid" is anything that is not paid - pending wallets, cash owed,
     * refunded zero-balance records all remain findable.
     */
    let payParam = "";
    let payClause = "";

    const requestedPay = String(searchParams.get("pay") || "")
      .trim()
      .toLowerCase();

    if (requestedPay === "paid" || requestedPay === "unpaid") {
      payParam = requestedPay;
      // The bound value is always 'paid'; only the operator discriminates.
      // (Binding `payParam` here would turn "unpaid" into
      // `paymentStatus <> 'unpaid'` - which matches the PAID records.)
      params.push("paid");
      payClause = ` AND LOWER(TRIM(COALESCE("paymentStatus", 'unpaid'))) ${
        payParam === "paid" ? "=" : "<>"
      } $${params.length}`;
    }

    /*
     * STAGE / STATUS
     *
     * A stage tab is the status filter: it names the exact statuses that
     * belong to that tab. It overrides the older `status` parameter, which
     * stays supported for direct API callers that do not use the tabs.
     */
    const statusParam = searchParams.get("status");

    const stageParam = String(searchParams.get("stage") || "")
      .trim()
      .toLowerCase();

    /*
     * Resolve the requested stage against the tenant's visible workflow.
     *
     *   - A configured step key filters that step's statuses (plus legacy
     *     aliases such as `processing` for `preparing`).
     *   - The old stage1..stage4 keys still work for bookmarked URLs.
     *   - "orphan" owns every status no visible step claims, including the
     *     statuses of steps the owner has hidden.
     *   - An unknown key falls back to the first visible workflow step, so a
     *     stale link never silently widens to every status.
     */
    const dynamicStage = workflowStages.find(
      (stage) => stage.key === stageParam,
    );
    const legacyStageStatuses = ORDER_STAGE_STATUSES[stageParam] || null;

    let stageStatuses = null;
    let orphanStage = false;
    let effectiveStage = "";

    if (dynamicStage) {
      effectiveStage = dynamicStage.key;

      if (dynamicStage.orphan) {
        orphanStage = true;
      } else {
        stageStatuses = dynamicStage.statuses;
      }
    } else if (legacyStageStatuses) {
      effectiveStage = stageParam;
      stageStatuses = legacyStageStatuses;
    } else if (stageParam) {
      const firstStage =
        workflowStages.find((stage) => !stage.terminal && !stage.orphan) ||
        workflowStages[0];

      if (firstStage) {
        effectiveStage = firstStage.key;

        if (firstStage.orphan) {
          orphanStage = true;
        } else {
          stageStatuses = firstStage.statuses;
        }
      }
    }

    let statusClause = "";
    let isAttentionMode = false;

    if (orphanStage) {
      const placeholders = visibleStageStatuses
        .map((_, i) => `$${params.length + i + 1}`)
        .join(", ");

      params.push(...visibleStageStatuses);
      statusClause = ` AND LOWER(TRIM(COALESCE(status, ''))) NOT IN (${placeholders})`;
    } else if (stageStatuses) {
      const placeholders = stageStatuses
        .map((_, i) => `$${params.length + i + 1}`)
        .join(", ");

      params.push(...stageStatuses);
      statusClause = ` AND LOWER(TRIM(COALESCE(status, ''))) IN (${placeholders})`;
    } else if (statusParam) {
      const statuses = String(statusParam)
        .split(",")
        .map((st) => normalizeOrderStatus(st))
        .filter(Boolean);

      isAttentionMode = statuses.length > 1;

      if (statuses.length > 1) {
        const placeholders = statuses
          .map((_, i) => `$${params.length + i + 1}`)
          .join(", ");

        params.push(...statuses);
        statusClause = ` AND status IN (${placeholders})`;
      } else if (statuses.length === 1) {
        params.push(statuses[0]);
        statusClause = ` AND status = $${params.length}`;
      }
    }

    let where = baseWhere + statusClause;

    // Prioritize future appointments/bookings that need attention.
    if (isAttentionMode) {
      where = `(${where} OR (
        "tenantId" = $1 AND ($2::text IS NULL OR "outletId" = $2::text)${staffClause}
        AND (LOWER(COALESCE(mode,'')) IN ('booking','appointment','reservation') OR "scheduledAt" IS NOT NULL)
        AND LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled')
        AND "scheduledAt" IS NOT NULL
        AND "scheduledAt"::timestamptz >= (NOW() - interval '2 hours')
        AND LOWER(COALESCE(status,'')) IN ('pending','confirmed','preparing','ready','in_transit','delivered')
      ))`;
    }

    // Type, date/search and payment narrow both sides of the attention OR.
    // The stage clauses above are the status side, and stage tabs always
    // disable the OR, so this is the only place those clauses need to be
    // added to the list.
    where += typeClause + dateClause + searchClause + payClause;

    // Clamped to a numeric range here, so interpolating the resulting
    // limit/offset as literals is safe. Postgres cannot infer the type of a
    // bare `LIMIT $n`; bound params fail with "could not determine data
    // type of parameter".
    const limit = Math.min(
      Math.max(Number(searchParams.get("limit")) || 25, 1),
      100,
    );

    const page = Math.max(Number(searchParams.get("page")) || 1, 1);

    const offset = (page - 1) * limit;

    const { rows: orders } = await db.query(
      `
        SELECT
          id,
          "tenantId",
          "tenantSlug",
          "outletId",
          "customerId",
          customer,
          mode,
          "scheduledAt",
          occasion,
          "cakeMessage",
          "trackingNote",
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "paymentType",
          "paymentAmount",
          "paymentStatus",
          "paymentMethod",
          "assignedStaffId",
          "resourceId",
          "bookingId",
          "membershipDiscount",
          "membershipPlanId",
          "membershipId",
          "membershipApplied",
          "membershipItems",
          "membershipEligibleAmount",
          "manualDiscount",
          "taxRate",
          "taxAmount",
          "payments",
          "token",
          "tokenDate",
          "tokenNumber",
          "walletApplied",
          "membershipWalletPaid",
          "pointsRedeemed",
          "discount",
          "checkOut",
          nights,
          "createdAt",
          "paymentSource",
          COALESCE(
            (
              SELECT json_agg(
                br."resourceId"
                ORDER BY br."createdAt" ASC, br."resourceId" ASC
              )
              FROM booking_resources br
              WHERE br."bookingId" = orders."bookingId"
                AND br."tenantId" = orders."tenantId"
            ),
            CASE
              WHEN orders."resourceId" IS NOT NULL
                THEN json_build_array(orders."resourceId")
              ELSE NULL
            END
          ) AS "resourceIds",
          COALESCE(
            (
              SELECT json_object_agg(
                br."resourceId",
                COALESCE(br.quantity, 1)
              )
              FROM booking_resources br
              WHERE br."bookingId" = orders."bookingId"
                AND br."tenantId" = orders."tenantId"
            ),
            CASE
              WHEN orders."resourceId" IS NOT NULL
                THEN json_build_object(
                  orders."resourceId",
                  COALESCE(
                    (orders.customer->'resourceQuantities'->>orders."resourceId")::int,
                    1
                  )
                )
              ELSE NULL
            END
          ) AS "resourceQuantities",
          inv."invoiceId",
          inv."invoiceNumber",
          inv."invoiceStatus"
        FROM orders
        ${INVOICE_JOIN}
        WHERE ${where}
        ORDER BY "createdAt" DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
      params,
    );

    // Shares the same WHERE, so the count can never disagree with the rows.
    const { rows: countRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM orders
        WHERE ${where}
      `,
      params,
    );

    const total = Number(countRows[0]?.count || 0);

    /*
     * Per-stage totals for the workflow tabs, plus the header's all-records
     * total, from one scan.
     *
     * Grouping by (status, kind) lets the loop answer two questions with the
     * same rows:
     *
     *   stageCounts  only the active Orders/Bookings tab, every stage
     *                (including cancelled and orphan). This is what the
     *                stage cards render.
     *
     *   scopeTotal   every type and every stage in the current date/search/
     *                outlet window. This is the header badge, so it does not
     *                shrink when a tab or stage is opened.
     *
     * Deliberately excludes the stage/status clauses so a badge stays put
     * when its tab is opened.
     */
    const { rows: stageCountRows } = await db.query(
      `
        SELECT
          LOWER(TRIM(COALESCE(status, ''))) AS status,
          ${recordKindSql} AS kind,
          COUNT(*)::int AS count
        FROM orders
        WHERE ${scopeWhere}
        GROUP BY 1, 2
      `,
      params.slice(0, scopeParamCount),
    );

    const stageCounts = Object.fromEntries(
      workflowStages.map((stage) => [stage.key, 0]),
    );

    let scopeTotal = 0;
    const typeCounts = { order: 0, booking: 0 };

    for (const row of stageCountRows) {
      const count = Number(row.count || 0);

      // The header and the type tabs count both kinds, so add before the
      // type check that narrows the stage cards.
      scopeTotal += count;

      if (typeCounts[row.kind] !== undefined) {
        typeCounts[row.kind] += count;
      }

      if (recordTypeFilter && row.kind !== recordTypeFilter) continue;

      // A hidden/unknown status is not a reason to lose the row; it lands
      // in the orphan bucket, which is always rendered when non-empty.
      const stageKey = stageStatusMap[row.status] || "orphan";

      if (stageCounts[stageKey] !== undefined) {
        stageCounts[stageKey] += count;
      }
    }

    /*
     * The tabs the client renders: order, labels, counts and the raw status
     * bucket each one owns. `buildStages` has already omitted hidden steps;
     * the orphan bucket catches those and any unknown status, so changing
     * the workflow never makes an old record disappear.
     */
    const stages = workflowStages.map((stage) => ({
      key: stage.key,
      label: stage.label,
      statuses: stage.statuses || [],
      terminal: Boolean(stage.terminal),
      cancelled: Boolean(stage.cancelled),
      orphan: Boolean(stage.orphan),
      count: stageCounts[stage.key] || 0,
    }));

    /*
     * "Free" means the tenant has no paid catalog tier. Uses the
     * feature-level catalog entitlement rather than a plan.
     */
    const catalogEntitlement = await getCatalogEntitlement(user.tenantId);
    const isFreePlan = catalogEntitlement.tier === "free";

    const bookingsEntitled = enabledModules.includes(BOOKINGS_KEY);

    /*
     * Booking entitlement for the Orders & Appointments page.
     *
     * Counts the tenant's booking records across ALL time and outside the
     * active filter on purpose: this is a grandfather check, not a list
     * count. A tenant who took a booking last year must keep seeing it
     * even while their view is narrowed to today, otherwise the page
     * would lock them out of their own history.
     *
     * The predicate mirrors getRecordKind() in lib/record-access.js:
     * mode decides, and a scheduledAt fallback only applies to records
     * whose mode is not a recognised order mode.
     */
    const { rows: bookingCountRows } = await db.query(
      `
        SELECT COUNT(*)::int AS count
        FROM orders
        WHERE "tenantId" = $1
          AND (
            LOWER(COALESCE(mode, '')) IN ('booking', 'appointment', 'reservation')
            OR (
              LOWER(COALESCE(mode, '')) NOT IN ('pickup', 'delivery', 'dine-in')
              AND "scheduledAt" IS NOT NULL
            )
          )
      `,
      [user.tenantId],
    );

    const access = getRecordAccess({
      template: tenant?.template,
      bookingsEntitled,
      bookingCount: Number(bookingCountRows[0]?.count || 0),
    });

    /*
     * isFreePlan is now only informational. Whether bookings are visible
     * is decided by access.bookingLocked, which also grandfather-credits
     * a tenant that already holds booking records.
     */

    const statusFilterOut = statusParam || null;

    return json({
      /*
       * Items are normalized on the way out, not at the write alone.
       * Rows written by older builds - bookings, chiefly - carry
       * `{ name, price }` with no `qty`/`unitPrice`, and this list is
       * what the order drawer seeds its bill from: read raw, one of
       * those rows prices at ₹0, reads as settled and completes itself
       * the moment it is opened. Normalizing here also means an edit
       * saves a canonical line back, so the row heals as it is used.
       */
      orders: orders.map((order) => ({
        ...order,
        items: normalizeOrderItems(order.items),
      })),
      // Lets the client show an accurate result count and pager. Without it
      // the UI cannot tell "3 results" from "3 of thousands".
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      // The visible workflow steps for the active Orders/Bookings/All tab.
      // The client renders these instead of a fixed Stage 1..4 vocabulary.
      stages,
      stageCounts,
      // All records in the current date/search/outlet scope, regardless of
      // record type or stage. Used by the page header ("N Records").
      scopeTotal,
      // Per-type totals over ALL stages (including orphan/cancelled), so the
      // All / Orders / Bookings tabs can each show their own count even while
      // another tab is active.
      typeCounts,
      // Echoed back so the client can render the active filter chips
      // without re-deriving the server's normalization.
      filters: {
        status: statusFilterOut,
        stage: effectiveStage || null,
        type: typeParam || null,
        from: from || null,
        to: to || null,
        search: search || null,
        pay: payParam || null,
      },
      tenant,
      // Server-resolved so the page renders the same view the API decided
      // on. Orders are always visible; bookings are gated on the
      // `bookings` feature, grandfathered by the count above.
      access,
      // Whether the Team & Staff feature is active. The client uses this
      // to show assignment controls only when a roster actually exists;
      // the server has already used it to decide staff record scoping.
      teamsEnabled,
      bookingCount: Number(bookingCountRows[0]?.count || 0),
      entitlements: {
        bookings: bookingsEntitled,
        catalogTier: catalogEntitlement.tier,
        isFreePlan,
      },
    });
  } catch (error) {
    console.error("Business orders error:", error);
    return json({ error: "Failed to load orders" }, 500);
  }
}

/**
 * POST /api/business/orders - tenant records an offline order / appointment.
 */
export async function POST(request) {
  const { user, error } = await requirePermission(request, "orders", "create");

  if (error) return error;

  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();

    /* -------------------------------------------------------
       CUSTOMER
    ------------------------------------------------------- */

    const customerName = String(body.customer?.name || "").trim();

    if (!customerName) {
      return err("Customer name is required", 400);
    }

    /*
     * Canonical phone, same as the storefront. This used to be a plain
     * `.trim()`, so anything an operator pasted with a country code or
     * spacing went into `orders.customer->>'phone'` verbatim while
     * `ensureCustomerRecord` below resolved the account from the
     * digits-only form. The order's own snapshot and the account it was
     * linked to could then describe two different people, and the customer
     * could never load that order from their own history.
     */
    const customer = {
      name: customerName,
      phone: normalizePhone(body.customer?.phone),
      address: String(body.customer?.address || "").trim(),
      tableNumber: String(body.customer?.tableNumber || "").trim(),
      googleMapsUrl: String(body.customer?.googleMapsUrl || "").trim(),
    };

    /*
     * Link the record to a customer account:
     *  - explicit customerId must belong to this tenant, or
     *  - a phone number auto-links to the existing directory customer
     *    (or creates one so the customer shows up in the directory).
     */
    let customerId = null;

    if (String(body.customerId || "").trim()) {
      const { rows: customerRows } = await db.query(
        `
          SELECT id FROM customers
          WHERE id = $1 AND "tenantId" = $2
          LIMIT 1
        `,
        [String(body.customerId).trim(), user.tenantId],
      );

      if (!customerRows.length) {
        return err("Customer not found", 400);
      }

      customerId = customerRows[0].id;
    } else if (customer.phone) {
      customerId = await ensureCustomerRecord({
        tenantId: user.tenantId,
        phone: customer.phone,
        name: customerName,
        source: "walkin",
      });
    }

    /* -------------------------------------------------------
       ASSIGNED STAFF (owner / manager only)
    ------------------------------------------------------- */

    /*
     * Who served the customer, resolved by the shared helper (see
     * lib/assign-staff.js): the person asked for while they are still an
     * active user of this tenant (the owner counts - the public booking
     * route has always accepted them), the OWNER when that id no longer
     * resolves, and the OWNER by default while the tenant has no active
     * staff yet - the first record a new business creates should belong
     * to the person actually doing the work, not to nobody.
     *
     * This used to 400 with "Staff member not found" whenever the id was
     * not an active staff/manager, which is exactly what a business with
     * no staff hit: it had nobody to pick from the dropdown and nobody
     * to correct the record with.
     *
     * Only an EXPLICIT assignment is permission-gated, as before. The
     * fallbacks are not a staff choice - they are the record defaulting
     * to the owner - and a staff-role user's own record must not 403 on
     * its way in.
     *
     * When staff record scoping is active (teams feature + staff role), a
     * new record is assigned to its creator. Otherwise a staff-created
     * record would default to unassigned, immediately disappear from their
     * own list, and look like the save failed.
     */
    const staffScopeId = await getStaffRecordScope(user);

    let requestedStaffId = String(body.assignedStaffId || "").trim();

    if (staffScopeId) {
      if (requestedStaffId && requestedStaffId !== staffScopeId) {
        return err("Staff can only assign records to themselves", 403);
      }

      requestedStaffId = staffScopeId;
    } else if (requestedStaffId) {
      if (!["owner", "manager", "super_admin"].includes(user.role)) {
        return err("Only the owner or a manager can assign staff", 403);
      }
    }

    const assignedStaffId = await resolveAssignedStaffId({
      tenantId: user.tenantId,
      requestedId: requestedStaffId,
    });

    /* -------------------------------------------------------
       ITEMS + TOTALS
    ------------------------------------------------------- */

    /*
     * The shared normalizer (lib/order-items.js) is used rather than a
     * third local copy: same trimmed name, whole qty >= 1, non-negative
     * unit price - plus the `price` fallback, so an order line submitted
     * in the shape the booking route used to store cannot be written
     * back at ₹0.
     */
    let items = normalizeOrderItems(body.items).filter(
      (item) => item.name,
    );

    /*
     * A POS resource line is billable, but its cart price and quantity are
     * display values: re-derive both from the tenant's resource row so a
     * stale cart cannot under-charge or claim more units than `stockQty`.
     */
    const resourcePricing = await applyResourcePricing(db, {
      tenantId: user.tenantId,
      items,
      resourceQuantities: body.resourceQuantities,
      resourceIds: [
        body.resourceId,
        ...(Array.isArray(body.resourceIds) ? body.resourceIds : []),
      ],
      scheduledAt: body.scheduledAt,
      checkOut: body.checkOut,
      nights: body.nights,
      outletId: body.outletId,
    });

    if (!resourcePricing.ok) {
      return err(resourcePricing.error, 400);
    }

    items = resourcePricing.items;

    const combinationPricing = await applyVariantCombinationPricing(
      db,
      user.tenantId,
      items,
    );

    if (!combinationPricing.ok) {
      return err(combinationPricing.error, 400);
    }

    items = combinationPricing.items;

    const resourceIds = resourcePricing.resourceIds;
    const resourceId = resourcePricing.resourceId;
    const validatedResourceQuantities = resourcePricing.resourceQuantities;

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
      0,
    );

    const mode = String(body.mode || "pickup").trim();

    const { rows: tenantRows } = await db.query(
      `
        SELECT id, slug, template, "deliveryFee", "orderStatusSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const tenant = tenantRows[0];

    if (!tenant) {
      return err("Business not found", 404);
    }

    const deliveryFee =
      mode === "delivery" && supportsDelivery(tenant.template)
        ? Number(tenant.deliveryFee || 0)
        : 0;

    let total = subtotal + deliveryFee;

    /* -------------------------------------------------------
       MEMBERSHIP DISCOUNT
       A directory customer with an active membership gets their
       plan discount applied to eligible items (scope + remaining
       share balance respected for shared runs). The usage is
       recorded against their membership run below.
    ------------------------------------------------------- */

    let membershipApplied = null;

    let membershipDiscount = 0;

    let membershipPlanId = null;

    let membershipRunId = null;

    let membershipItems = [];

    let membershipEligibleAmount = 0;

    if (customerId && total > 0) {
      const modules = await getTenantEnabledModules(user.tenantId);

      if (modules.includes("membership")) {
        /*
         * The counter toggle decides whether to deduct from the
         * member's balance (applyMembership). Scope + shared-run
         * cap respected; declined memberships are still tagged so
         * the payment details can show "Membership not applied".
         */
        const result = await applyMembershipDiscount({
          tenantId: user.tenantId,
          customerId,
          items: items.map((item) => ({
            productId: String(item.productId || ""),
            name: item.name,
            qty: item.qty,
            unitPrice: Number(item.unitPrice || 0),
          })),
          applyMembership: body.applyMembership === true,
        });

        membershipApplied = result.membershipApplied;

        membershipDiscount = result.membershipDiscount;

        membershipPlanId = result.membershipPlanId;

        membershipRunId = result.membershipId;

        membershipItems = result.membershipItems;

        membershipEligibleAmount = result.membershipEligibleAmount;

        total = Math.max(0, total - membershipDiscount);
      }
    }

    const pricing = computeOrderPricing({
      subtotal,
      deliveryFee,
      membershipDiscount,
      manualDiscount: body.manualDiscount,
      taxRate: body.taxRate,
    });

    total = pricing.total;

    const parsedPayments = normalizeOrderPayments(body.payments);

    if (!parsedPayments.ok) {
      return err(parsedPayments.error, 400);
    }

    const payments = parsedPayments.payments;

    if (payments.length) {
      const allocated = paymentsTotal(payments);

      if (Math.abs(allocated - total) > 0.01) {
        return err("Payment rows must add up to the order total", 400);
      }

      if (
        payments.some((payment) => payment.method === "membership") &&
        !membershipRunId
      ) {
        return err("This customer has no membership to charge", 400);
      }
    }

    const scheduledAt =
      body.scheduledAt === null || String(body.scheduledAt || "").trim() === ""
        ? null
        : String(body.scheduledAt).trim();

    if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime())) {
      return err("Invalid scheduled time", 400);
    }

    const statusConfig = resolveOrderStatusSettings(tenant);
    const statusKind = kindForMode(mode);
    const requestedStatus = String(body.status || "pending")
      .trim()
      .toLowerCase();
    const status =
      resolveTenantStatus(statusConfig, statusKind, requestedStatus) ||
      (requestedStatus === "pending" ? "pending" : null);

    if (!status) {
      return err("Invalid status", 400);
    }

    if (body.paymentSource !== undefined) {
      const source = String(body.paymentSource || "").trim().toLowerCase();

      if (!PAYMENT_SOURCES.includes(source)) {
        return err("Invalid payment source", 400);
      }
    }

    /* -------------------------------------------------------
       OUTLET (optional)
    ------------------------------------------------------- */

    const outletCheck = await validateOutletForWrite(user.tenantId, body.outletId);

    if (!outletCheck.ok) {
      return err(outletCheck.error, 400);
    }

    const outletId = outletCheck.outlet ? outletCheck.outlet.id : null;

    /* -------------------------------------------------------
       RESOURCE (optional, bookings only)
    ------------------------------------------------------- */

    /*
     * `applyResourcePricing` above already validated every id, active flag,
     * quantity and price. The first selection remains the legacy
     * `orders.resourceId` / `bookings.resourceId`; the complete list and
     * per-unit counts are written below.
     */

    /* -------------------------------------------------------
       POS TOKEN
    ------------------------------------------------------- */

    let tokenInfo = {
      token: null,
      tokenDate: null,
      tokenNumber: null,
    };

    if (body.tokenize === true) {
      tokenInfo = await nextOrderToken(
        db,
        user.tenantId,
        body.businessDate,
      );
    }

    /* -------------------------------------------------------
       INSERT
    ------------------------------------------------------- */

    const orderId = uuid();
    const createdAt = new Date().toISOString();
    const normalizedMode = String(mode || "").trim().toLowerCase();
    const bookingMode = BOOKING_MODES.includes(normalizedMode);

    /*
     * The customer snapshot is what account, business and POS surfaces read
     * for stay/resource details, so carry the same per-resource counts the
     * booking layer receives.
     */
    if (Object.keys(validatedResourceQuantities).length) {
      customer.resourceQuantities = validatedResourceQuantities;
    }

    /*
     * Keep the reservation layer in step with the order. A booking-like
     * record gets a `bookings` row before the order is written, so the
     * complete resource list is persisted even if a later read happens
     * before the startup backfill. The deterministic id keeps retries
     * safe and mirrors the legacy backfill convention.
     */
    let bookingId = null;

    if (bookingMode) {
      bookingId = `booking_${orderId}`;

      await createBooking(db, {
        id: bookingId,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        outletId,
        customerId,
        customer,
        resourceId,
        resourceIds,
        resourceQuantities: validatedResourceQuantities,
        assignedStaffId,
        scheduledAt,
        checkOut: String(body.checkOut || "").trim() || null,
        nights: body.nights,
        guests: body.guests,
        status,
        source: "manual",
        bookingType:
          normalizeBookingType(body.bookingType) ||
          (normalizedMode === "appointment"
            ? "appointment"
            : normalizedMode === "reservation"
              ? "reservation"
              : "booking"),
        notes: body.notes,
        occasion: body.occasion,
        createdBy: user.userId,
        createdAt,
      });
    }

    await db.query(
      `
        INSERT INTO orders (
          id,
          "tenantId",
          "tenantSlug",
          "outletId",
          "customerId",
          customer,
          mode,
          "scheduledAt",
          occasion,
          "cakeMessage",
          notes,
          items,
          subtotal,
          "deliveryFee",
          total,
          status,
          "assignedStaffId",
          "resourceId",
          "membershipDiscount",
          "membershipPlanId",
          "membershipId",
          "membershipApplied",
          "membershipItems",
          "membershipEligibleAmount",
          "manualDiscount",
          "taxRate",
          "taxAmount",
          "payments",
          "token",
          "tokenDate",
          "tokenNumber",
          "paymentSource",
          "createdAt",
          "bookingId"
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34)
      `,
      [
        orderId,
        tenant.id,
        tenant.slug,
        outletId,
        customerId,
        jsonValue(customer),
        mode,
        scheduledAt,
        String(body.occasion || "").trim() || null,
        String(body.cakeMessage || "").trim() || null,
        String(body.notes || "").trim() || null,
        jsonValue(items),
        subtotal,
        deliveryFee,
        total,
        status,
        assignedStaffId,
        resourceId,
        membershipDiscount,
        membershipPlanId,
        membershipRunId,
        membershipApplied,
        jsonValue(membershipItems),
        membershipEligibleAmount,
        pricing.manualDiscount,
        pricing.taxRate,
        pricing.taxAmount,
        jsonValue(payments),
        tokenInfo.token,
        tokenInfo.tokenDate,
        tokenInfo.tokenNumber,
        normalizePaymentSource(body.paymentSource),
        createdAt,
        bookingId,
      ],
    );

    const { rows: orderRows } = await db.query(
      `
        ${ORDER_PROJECTION}
        WHERE id=$1 AND "tenantId"=$2
      `,
      [orderId, user.tenantId],
    );

    if (String(status).toLowerCase() === "completed") {
      try {
        await deductProductStockForOrder(user.tenantId, orderId);
      } catch (stockError) {
        console.error("Product stock deduction failed:", stockError);
      }
    }

    /*
     * Membership usage is NOT recorded here - the discounted amount is
     * consumed from the member's balance only when the order is marked
     * completed (see business/orders/[id] PATCH).
     */

    /* -------------------------------------------------------
       WALLET PAYMENT (optional, staff-initiated)

       Settles part or all of a walk-in bill from the customer's
       stored balance at the counter. Runs after the row exists so
       the movement is recorded against a real order id.

       The order is kept even if the draw fails: it is a legitimate
       sale, the money simply did not move. Reporting the failure
       alongside the created order lets the UI say so plainly
       instead of pretending the whole thing rolled back.
     ------------------------------------------------------- */

    let walletResult = null;
    let walletError = null;

    if (body.walletDraw !== undefined) {
      /*
       * A fresh record has drawn from neither pot. The membership
       * allowance is reserved so an upfront wallet draw cannot consume
       * the credit that is still going to be drawn at completion.
       */
      const fresh = {
        total,
        walletApplied: 0,
        membershipWalletPaid: 0,
        paymentSource: normalizePaymentSource(body.paymentSource),
        membershipAllowance: membershipRunId
          ? await getMembershipAllowance(membershipRunId)
          : 0,
      };

      walletResult = await moveOrderWallet({
        db,
        orderId,
        tenantId: user.tenantId,
        customerId,
        userId: user.userId,
        before: fresh,
        type: "debit",
        amount: body.walletDraw,
      });

      if (!walletResult.ok) {
        walletError = walletResult.error;
        walletResult = null;
      }
    }

    // Record the create event (best-effort, never blocks the response).
    await logOrderEvent({
      tenantId: user.tenantId,
      orderId,
      eventType: "created",
      summary: `Record created (${mode})${
        assignedStaffId
          ? assignedStaffId === requestedStaffId
            ? " - staff assigned"
            : requestedStaffId
              ? " - owner assigned (requested staff not found)"
              : " - owner assigned (no staff yet)"
          : ""
      }${membershipDiscount > 0 ? ` - membership discount ₹${membershipDiscount}` : ""}`,
      detail: {
        mode,
        items: items.length,
        total,
        scheduledAt: scheduledAt || null,
        customerId: customerId || null,
        assignedStaffId: assignedStaffId || null,
        membershipDiscount: membershipDiscount || null,
        membershipApplied: membershipApplied ?? null,
        membershipPlanId: membershipPlanId || null,
      },
      user,
    });

    /*
     * Re-read after a draw: orderRows was fetched before the money
     * moved, so its walletApplied is stale and would render a bill
     * that does not match the ledger.
     */
    let createdOrder = orderRows[0] || null;

    if (walletResult) {
      const { rows: freshRows } = await db.query(
        `
          ${ORDER_PROJECTION}
          WHERE id=$1 AND "tenantId"=$2
        `,
        [orderId, user.tenantId],
      );

      createdOrder = freshRows[0] || createdOrder;
    }

    return json(
      {
        success: true,
        order: createdOrder,
        wallet: walletResult
          ? {
              type: walletResult.type,
              moved: walletResult.moved,
              clamped: walletResult.clamped,
              balanceAfter: walletResult.balanceAfter,
              walletApplied: walletResult.walletApplied,
            }
          : null,
        // The order was still created; only the payment failed.
        walletError: walletError || null,
      },
      201,
    );
  } catch (error) {
    console.error("Business order creation error:", error);
    return json({ error: "Failed to create record" }, 500);
  }
}

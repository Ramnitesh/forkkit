/*
 * The business orders list: filters, the page of rows, stage and type counts
 * and what the page may show.
 */
import { BOOKINGS_KEY } from "@/lib/business/modules";
import { getCatalogEntitlement } from "@/lib/growth/plan-limits";
import { getTenantEnabledModules } from "@/lib/growth/wallet";
import { BOOKING_MODES, ORDER_MODES, getRecordAccess } from "@/lib/auth/record-access";
import { bindFulfillmentInstant } from "@/lib/orders/order-window";
import { storeOffset } from "@/lib/core/store-time.mjs";
import { ORDER_STAGE_STATUSES, normalizeOrderStatus } from "@/lib/orders/order-status";
import {
  buildStageStatusMap,
  buildStages,
  kindForRecordType,
  resolveOrderStatusSettings,
  withOrphanStage,
} from "@/lib/orders/order-status-config";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { isStaffRole } from "@/lib/auth/staff-access";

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
      AND i."docType" <> 'credit_note'
    ORDER BY (i.status = 'issued') DESC, i."issuedAt" DESC
    LIMIT 1
  ) inv ON TRUE
`;

/* The page of records GET /api/business/orders answers with. */
export async function listOrders({ db, user, searchParams }) {
  const outletFilter = searchParams.get("outletId") || null;

  /*
   * `lite=1`: the register only needs the rows, the tenant and the record
   * access. It skips the pager total, the stage/type badge counts and the
   * plan lookup, which only the Orders page reads.
   */
  const lite = searchParams.get("lite") === "1";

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
    staffClause = ` AND ("assignedStaffId" = $${params.length} OR items @> jsonb_build_array(jsonb_build_object('staffId', $${params.length}::text)))`;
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
   * drops it. See lib/orders/order-window.js for the full account.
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
    const { expression } = bindFulfillmentInstant(params, storeOffset());

    where = `(${where} OR (
        "tenantId" = $1 AND ($2::text IS NULL OR "outletId" = $2::text)${staffClause}
        AND (LOWER(COALESCE(mode,'')) IN ('booking','appointment','reservation') OR "scheduledAt" IS NOT NULL)
        AND LOWER(COALESCE(status,'')) NOT IN ('completed','cancelled')
        AND "scheduledAt" IS NOT NULL
        AND ${expression} >= (NOW() - interval '2 hours')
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
          "duesCollected",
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
  const { rows: countRows } = lite
    ? { rows: [{ count: orders.length }] }
    : await db.query(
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
  const { rows: stageCountRows } = lite
    ? { rows: [] }
    : await db.query(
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
  const catalogEntitlement = lite
    ? { tier: null }
    : await getCatalogEntitlement(user.tenantId);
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
   * The predicate mirrors getRecordKind() in lib/auth/record-access.js:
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

  return {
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
  };
}

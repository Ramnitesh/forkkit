"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useOutletStore } from "@/lib/business/outlet-context";
import { normalizeOrderStatus } from "@/lib/orders/order-status";
import {
  resolveOrderStatusSettings,
  withOrphanStage,
  buildStages,
  kindForRecordType,
  buildStageStatusMap,
} from "@/lib/orders/order-status-config";
import { getRecordKind } from "@/lib/auth/record-access";
import { formatUtcOffset, browserUtcOffsetMinutes } from "@/lib/orders/order-window";
import { stageForLegacyKey } from "./stage-theme";
import { matchDatePreset } from "./date-range";

/* What the URL asks for: filters, stages and the list request. */
export function useOrderQuery({ searchParams, tenantInfo, serverStages, orders }) {
  // ============================================================
  // FILTERS (URL IS THE SOURCE OF TRUTH)
  // ============================================================

  // Declared up here rather than beside loadOrders: the filter block below
  // builds its query string from it, so it has to exist first.
  const outletId = useOutletStore((s) => s.outletId);

  /*
   * Every filter below is read straight off the query string so that a
   * refresh keeps the view, back/forward works, and a filtered view can be
   * bookmarked or shared. With no params the view is all time and opens on
   * the first workflow stage.
   */

  /*
   * "No filter" has to be representable in the URL, and a *missing* param
   * has to mean "use the default". Those are different things, so the
   * explicit `all` sentinel carries "no filter" and an absent param keeps
   * meaning the default (attention items).
   *
   * Prioritize orders/appointments needing attention across a wider window.
   */
  const isAllTime = searchParams.get("range") === "all";

  const dateFrom = isAllTime ? null : (searchParams.get("from") ?? null);

  const dateTo = isAllTime ? null : (searchParams.get("to") ?? null);

  const statusParam = searchParams.get("status");

  // Absent → the default. Present as "all" (or anything unrecognised) →
  // no status narrowing at all. Prioritize orders that need attention.
  const statusFilter =
    statusParam === null
      ? "pending,confirmed,preparing,ready,in_transit,delivered"
      : statusParam === "all"
        ? null
        : normalizeOrderStatus(statusParam);

  /*
   * Paid/unpaid pick for the toolbar select. Independent of `statusFilter`,
   * which is a record-STATUS filter (pending/confirmed/...); "paid" is a
   * payment state, not a status, so it gets its own URL param. Absent → all.
   */
  const payParam = searchParams.get("pay");

  const paymentFilter =
    payParam === "paid" || payParam === "unpaid" ? payParam : null;

  const searchTerm = searchParams.get("search") || "";

  const [searchInput, setSearchInput] = useState(searchTerm);

  const debounceTimer = useRef(null);

  const applyFiltersRef = useRef(null);

  // Keep the input synchronized with URL changes (back/forward navigation).
  useEffect(() => {
    setSearchInput(searchTerm);
  }, [searchTerm]);

  // Clean up the pending search when the component unmounts.
  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  const page = Math.max(Number(searchParams.get("page")) || 1, 1);

  const pageSize = Math.min(
    Math.max(Number(searchParams.get("limit")) || 10, 1),
    100,
  );

  const typeFilter = ["all", "order", "booking", "resource"].includes(
    searchParams.get("type"),
  )
    ? searchParams.get("type")
    : "all";

  /*
   * The open resource panel is URL-backed so a refresh lands on the same
   * resource's booking history instead of the full directory. The POS also
   * carries it through so its back button can return to this panel.
   */
  const returnResourceId = searchParams.get("resource") || "";

  /*
   * The stage tab is a real filter, not just a highlight - it is sent to the
   * API with the page number. Keeping it in the URL means pagination and
   * deep links describe the same view, and switching tabs resets to page 1
   * instead of landing on a page that does not exist for the new stage.
   *
   * The stage list comes from the tenant's workflow settings (via the API).
   * Until the first response arrives, resolve the same config locally so the
   * page has a sensible first-stage default instead of the old fixed Stage 1.
   */
  const resolvedStatusConfig = useMemo(
    () => resolveOrderStatusSettings(tenantInfo || {}),
    [tenantInfo],
  );

  const stages = useMemo(() => {
    if (serverStages?.length) return serverStages;

    const defs = withOrphanStage(
      buildStages(resolvedStatusConfig, kindForRecordType(typeFilter)),
    );
    const counts = Object.fromEntries(defs.map((stage) => [stage.key, 0]));
    const statusToStage = buildStageStatusMap(defs);

    for (const order of orders) {
      if (typeFilter !== "all" && getRecordKind(order) !== typeFilter) {
        continue;
      }

      const status = String(order.status || "")
        .trim()
        .toLowerCase();
      const key = statusToStage[status] || "orphan";

      counts[key] = (counts[key] || 0) + 1;
    }

    return defs.map((stage) => ({
      ...stage,
      count: counts[stage.key] || 0,
    }));
  }, [serverStages, resolvedStatusConfig, typeFilter, orders]);

  const stageParam = searchParams.get("stage");

  const stageKeys = useMemo(
    () => new Set(stages.map((stage) => stage.key)),
    [stages],
  );

  const defaultStage = stages[0]?.key || "pending";

  /*
   * A deep link to a step the tenant has since hidden/removed falls back to
   * the first visible step rather than showing an empty list. Legacy
   * stage1..stage4 links map onto the first matching modern step; the URL is
   * rewritten by the effect below once the server confirms the workflow.
   */
  const requestedStage = stageParam
    ? stageKeys.has(stageParam)
      ? stageParam
      : serverStages
        ? stageForLegacyKey(stageParam, stages)
        : stageParam
    : null;

  const activeStage = requestedStage || defaultStage;

  const activePreset = matchDatePreset(dateFrom, dateTo);

  const hasActiveFilters =
    Boolean(dateFrom || dateTo) ||
    Boolean(paymentFilter) ||
    (statusFilter &&
      statusFilter !==
        "pending,confirmed,preparing,ready,in_transit,delivered") ||
    Boolean(searchTerm);

  const listParams = useMemo(() => {
    const params = new URLSearchParams();

    if (outletId && outletId !== "all") {
      params.set("outletId", outletId);
    }

    /*
     * The zone to read offset-less timestamps in. Resolved inside the memo so
     * it is sampled the same way as the date window it belongs to - the two
     * have to describe one clock, and a memo that captured the offset hours
     * ago would quietly disagree with a freshly resolved "today".
     */
    const utcOffset = formatUtcOffset(browserUtcOffsetMinutes());

    if (utcOffset) params.set("tz", utcOffset);

    if (searchTerm) params.set("search", searchTerm);

    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    /*
     * The stage is the status filter now. `status` is still sent for
     * compatibility with direct API callers, but the server gives the
     * stage precedence - paginating a stage must not be narrowed again by
     * the attention-status default.
     *
     * When searching, drop the stage and the default attention-status
     * narrowing so results can be found across the whole list (like the
     * product search). Explicit user-picked status/payment/date filters are
     * still honored.
     */
    if (!searchTerm) {
      params.set("stage", activeStage);
      if (statusFilter) params.set("status", statusFilter);
    } else if (statusParam && statusParam !== "all") {
      // Preserve an explicit status choice during search; skip the default.
      params.set("status", statusParam);
    }
    if (paymentFilter) params.set("pay", paymentFilter);
    if (typeFilter === "order" || typeFilter === "booking") {
      params.set("type", typeFilter);
    }
    params.set("page", String(page));
    params.set("limit", String(pageSize));

    return params.toString();
  }, [
    outletId,
    searchTerm,
    dateFrom,
    dateTo,
    statusFilter,
    paymentFilter,
    activeStage,
    typeFilter,
    page,
    pageSize,
  ]);

  return {
    dateFrom,
    dateTo,
    paymentFilter,
    searchTerm,
    searchInput,
    setSearchInput,
    debounceTimer,
    applyFiltersRef,
    page,
    pageSize,
    typeFilter,
    returnResourceId,
    resolvedStatusConfig,
    stages,
    defaultStage,
    activeStage,
    activePreset,
    hasActiveFilters,
    listParams,
  };
}

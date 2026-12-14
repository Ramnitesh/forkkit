"use client";

import { useState, useRef } from "react";

/* The list, the signed-in store and the filter sheet. */
export function useOrdersState() {
  const [orders, setOrders] = useState([]);

  const [tenantTemplate, setTenantTemplate] = useState(null);

  /*
   * The tenant row as the list API returned it, kept whole so the status
   * workflow resolver can read the tenant's stored `orderStatusSettings`
   * (lib/orders/order-status-config.js). `tenantTemplate` above already serves the
   * capability checks; this serves label resolution.
   */
  const [tenantInfo, setTenantInfo] = useState(null);

  /*
   * Server-resolved booking entitlement (lib/auth/record-access.js). Preferred
   * over re-deriving it here because the server's verdict includes the
   * all-time grandfather count, which the client cannot see from a single
   * filtered page of results, and because only the server knows the
   * effective plan after expiry is resolved. Null until the first load
   * resolves; it arrives in the same render batch as tenantTemplate, so
   * the fallback below is never observable.
   */
  const [serverAccess, setServerAccess] = useState(null);

  // Needed to build the public invoice link, which is tenant-scoped.
  const [tenantSlug, setTenantSlug] = useState(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  /*
   * Opening a stage or switching type can start a second list request while
   * the first is still in flight. Only the newest response may write state;
   * otherwise a slow response for the previous tab can restore its stages
   * and counts after the user has already moved on.
   */
  const loadSequence = useRef(0);

  const hasLoadedOnce = useRef(false);

  // Server-side pagination metadata.
  const [total, setTotal] = useState(0);

  const [totalPages, setTotalPages] = useState(1);

  // Header count: every record in the current date/search/outlet scope,
  // across both record types and every stage - not just the active tab.
  const [scopeTotal, setScopeTotal] = useState(0);

  // Per-type totals over every stage. The tab badges must not be derived
  // from the current page: the API only returns the active type, so the
  // inactive tab would always read zero.
  const [typeCounts, setTypeCounts] = useState({ order: 0, booking: 0 });

  // Per-stage totals from the API, so a tab badge is the whole stage rather
  // than however many of its records happened to land on this page. The
  // visible workflow steps (and their counts) arrive together in `serverStages`.
  const [serverStages, setServerStages] = useState(null);

  // Filter sheet and custom range picker. Consuming the sheet's controls one
  // at a time keeps mobile from stacking a box per filter.
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [dateCustomMode, setDateCustomMode] = useState(false);

  const [rangeDraft, setRangeDraft] = useState({
    from: undefined,
    to: undefined,
  });

  return {
    orders,
    setOrders,
    tenantTemplate,
    setTenantTemplate,
    tenantInfo,
    setTenantInfo,
    serverAccess,
    setServerAccess,
    tenantSlug,
    setTenantSlug,
    loading,
    setLoading,
    refreshing,
    setRefreshing,
    loadSequence,
    hasLoadedOnce,
    total,
    setTotal,
    totalPages,
    setTotalPages,
    scopeTotal,
    setScopeTotal,
    typeCounts,
    setTypeCounts,
    serverStages,
    setServerStages,
    filtersOpen,
    setFiltersOpen,
    dateCustomMode,
    setDateCustomMode,
    rangeDraft,
    setRangeDraft,
  };
}

"use client";

import { toast } from "sonner";
import { useEffect, useCallback } from "react";
import { buildInvoiceShareUrl, withInvoiceReturnTo } from "@/lib/orders/invoice-share";
import { resolveDatePreset } from "./date-range";

/* One resource's bookings, and opening an order or invoice. */
export function useResourceRecords({
  searchParams,
  router,
  tenantSlug,
  setSelectedResource,
  setResourceBookingsOpen,
  setResourceBookings,
  setResourceBookingView,
  setResourceStageFilter,
  setResourceSearch,
  setResourcePay,
  setResourceDateRange,
  setResourcePage,
  setResourceDetailTab,
  setResourceBookingsLoading,
  returnResourceId,
  selectedResource,
  typeFilter,
  resourceBookingsOpen,
  resourceList,
  setResourceDateCustomMode,
}) {
  // ============================================================
  // CALENDAR RECORDS
  // ============================================================

  // ============================================================
  // OPEN RECORD
  // ============================================================

  const openOrder = (order, options = {}) => {
    const params = new URLSearchParams(searchParams.toString());

    params.delete("id");
    params.delete("orderId");
    params.set("view", "pos");

    if (options?.resourceId) {
      params.set("resource", String(options.resourceId));
    } else {
      params.delete("resource");
    }

    if (order?.id) {
      params.set("orderId", order.id);
    }

    router.push(`/business/orders?${params.toString()}`, { scroll: false });
  };

  /*
   * Invoices are issued by the completion transition, so completed records
   * are read-only in the editor but still need a way to reach the document.
   * Older completed records may not have one yet - ask for an idempotent
   * backfill before giving up. The public page is the same one the customer
   * account links to.
   */
  const openInvoice = async (order) => {
    let url = buildInvoiceShareUrl(
      tenantSlug,
      order?.invoiceId,
      order?.invoiceNumber,
    );

    if (!url && String(order?.status || "").toLowerCase() === "completed") {
      try {
        const res = await fetch(
          `/api/business/orders/${encodeURIComponent(order.id)}/invoice`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}`,
            },
          },
        );

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          url =
            data.shareUrl ||
            buildInvoiceShareUrl(
              tenantSlug || data.tenant?.slug,
              data.invoice?.id,
              data.invoice?.number,
            );
        }
      } catch {
        // Toast below covers both a failed request and a missing invoice.
      }
    }

    if (!url) {
      toast.error("Invoice is not available for this record.");
      return;
    }

    window.location.assign(withInvoiceReturnTo(url));
  };

  // ============================================================
  // RESOURCE BOOKINGS
  // ============================================================

  /**
   * Open one resource's complete booking history inline. The endpoint
   * already applies staff assignment scoping, so the panel shows exactly
   * the records the signed-in user is allowed to read.
   */
  const openResourceBookings = async (resource, { syncUrl = true } = {}) => {
    setSelectedResource(resource);
    setResourceBookingsOpen(true);
    setResourceBookings([]);
    setResourceBookingView("all");
    setResourceStageFilter(null);
    setResourceSearch("");
    setResourcePay("all");
    setResourceDateRange(null);
    setResourcePage(1);
    setResourceDetailTab("bookings");
    setResourceBookingsLoading(true);

    if (syncUrl && resource?.id) {
      const params = new URLSearchParams(searchParams.toString());

      params.delete("view");
      params.delete("orderId");
      params.delete("id");
      params.set("type", "resource");
      params.set("resource", String(resource.id));

      router.replace(`/business/orders?${params.toString()}`, {
        scroll: false,
      });
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/resources/${encodeURIComponent(resource.id)}/bookings`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Unable to load resource bookings");
      }

      setResourceBookings(Array.isArray(data.bookings) ? data.bookings : []);
      setSelectedResource((current) =>
        current?.id === resource.id
          ? { ...current, ...data.resource }
          : current,
      );
      /*
       * Per-stage counts are derived at render time inside the detail
       * panel from the tenant's bookings workflow - no fetch-time state
       * needed, so a stale response can never dress old counts up as new.
       */
    } catch (error) {
      toast.error(error.message || "Unable to load resource bookings");
    } finally {
      setResourceBookingsLoading(false);
    }
  };

  const closeResourceBookings = ({ clearUrl = true } = {}) => {
    setResourceBookingsOpen(false);
    setSelectedResource(null);
    setResourceBookings([]);
    setResourceBookingsLoading(false);
    setResourceStageFilter(null);

    if (clearUrl && returnResourceId) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("resource");

      const query = params.toString();

      router.replace(query ? `/business/orders?${query}` : "/business/orders", {
        scroll: false,
      });
    }
  };

  const openResourceBookingOrder = (booking) => {
    if (!booking?.orderId) return;

    const resourceId = selectedResource?.id;

    closeResourceBookings({ clearUrl: false });
    openOrder({ id: booking.orderId }, { resourceId });
  };

  /*
   * Reopen the URL-backed resource panel after a refresh or when the POS
   * sends the user back here. The resources list loads asynchronously, so
   * this waits until the matching resource is available.
   */
  useEffect(() => {
    if (!returnResourceId || typeFilter !== "resource") return;

    if (
      resourceBookingsOpen &&
      String(selectedResource?.id) === String(returnResourceId)
    ) {
      return;
    }

    const resource = resourceList.find(
      (item) => String(item.id) === String(returnResourceId),
    );

    if (resource) {
      openResourceBookings(resource, { syncUrl: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    returnResourceId,
    typeFilter,
    resourceList,
    resourceBookingsOpen,
    selectedResource?.id,
  ]);

  /*
   * Resource-panel filter handlers. The shape mirrors the main listing's
   * setters (same presets, same ISO instant pairs from lib order-window
   * helpers) so the two toolbars behave identically; only the target
   * state differs — these write component state, not the URL, because
   * the panel's dataset is fetched per resource, not by the list API.
   */
  const setResourceDatePreset = useCallback((key) => {
    const range = resolveDatePreset(key);

    if (!range) return;

    setResourceDateRange({
      from: range.from,
      to: range.to,
      key: !range.from && !range.to ? "all" : key,
    });
    setResourcePage(1);
  }, []);

  const setResourceCustomRange = useCallback((from, to) => {
    setResourceDateRange({ from, to, key: "custom" });
    setResourcePage(1);
  }, []);

  const setResourcePayFilter = useCallback((value) => {
    setResourcePay(value === "all" ? "all" : value);
    setResourcePage(1);
  }, []);

  const clearResourceFilters = useCallback(() => {
    setResourceSearch("");
    setResourcePay("all");
    setResourceDateRange(null);
    setResourceDateCustomMode(false);
    setResourceStageFilter(null);
    setResourcePage(1);
  }, []);

  // Relative time ONLY for record creation.
  const getTimeAgo = (date) => {
    if (!date) return "-";

    const timestamp = new Date(date).getTime();
    if (!Number.isFinite(timestamp)) return "-";

    const diff = Math.max(0, Date.now() - timestamp);
    const seconds = Math.floor(diff / 1000);

    if (seconds < 60) return "Just now";

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} day${days > 1 ? "s" : ""} ago`;

    const months = Math.floor(days / 30);
    if (months < 12) return `${months} month${months > 1 ? "s" : ""} ago`;

    const years = Math.floor(days / 365);
    return `${years} yr${years > 1 ? "s" : ""} ago`;
  };

  return {
    openOrder,
    openInvoice,
    openResourceBookings,
    closeResourceBookings,
    openResourceBookingOrder,
    setResourceDatePreset,
    setResourceCustomRange,
    setResourcePayFilter,
    clearResourceFilters,
    getTimeAgo,
  };
}

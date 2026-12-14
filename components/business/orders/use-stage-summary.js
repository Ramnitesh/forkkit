"use client";

import { useMemo, useEffect } from "react";
import { getRecordKind, getRecordAccess } from "@/lib/auth/record-access";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { getRecordCapabilities } from "@/lib/business/business-capabilities";

/* Stage counts, the business type and what it can do. */
export function useStageSummary({
  stages,
  tenantTemplate,
  canCreateOrders,
  resourcesEnabled,
  serverAccess,
  searchParams,
  typeFilter,
  setTypeFilter,
  resourceList,
}) {
  // ============================================================
  // TYPE DETECTION
  // ============================================================

  /**
   * Classify a record as "order" or "booking".
   *
   * The rule itself now lives in getRecordKind() (lib/auth/record-access.js)
   * because the API's grandfather count and this filter have to classify
   * identically - a divergence would let the server grandfather a tenant
   * on records this filter does not recognise as bookings.
   *
   * `mode` is authoritative:
   *   - "booking"     → reservation/appointment created via /api/booking
   *                     (table, spot, appointment or scheduled-delivery booking)
   *   - "appointment" → salon/spa appointment (cart checkout or manual entry)
   *   - "pickup" / "delivery" / "dine-in"
   *                   → customer order from checkout. These may carry a
   *                     scheduledAt (their pickup/delivery slot) but are still
   *                     ORDERS, so they must appear in the Orders list and NOT
   *                     pollute Bookings / the calendar.
   * Records without a known mode fall back to scheduledAt presence.
   */
  const getRecordType = (order) => getRecordKind(order);

  // ============================================================
  // STAGE MAPPING
  // ============================================================

  /*
   * Counts for the stage cards. The API's `stages` array carries one count
   * per visible step for the active type, already scoped to the outlet,
   * search and (deliberately) not the drill-down date/payment filters. The
   * fallback in `stages` above covers the first render before that response.
   */
  const stageCounts = useMemo(
    () =>
      Object.fromEntries(
        stages.map((stage) => [stage.key, Number(stage.count || 0)]),
      ),
    [stages],
  );

  // The non-terminal steps that make up a record's progress rail. Completed,
  // cancelled and orphan are outcomes, not steps, so they are excluded.
  const workflowStages = useMemo(
    () => stages.filter((stage) => !stage.terminal && !stage.orphan),
    [stages],
  );

  // ============================================================
  // COUNTS
  // ============================================================

  /*
   * Only the server knows the true per-type totals now that the list is
   * filtered and paginated - deriving them from the loaded page would report
   * "Orders 25" for a page of 25. The type buttons therefore use the API's
   * `typeCounts`, and the header uses `scopeTotal`; both cover every stage
   * and ignore the stage/date/payment drill-down.
   */
  const isSalon = isServiceTemplate(tenantTemplate);

  const recordCaps = getRecordCapabilities(tenantTemplate);

  /*
   * A resource booking only makes sense where the tenant supports bookings.
   * Services always book; every other template opts in through the
   * bookings/resource feature, which is what the create dialog checks too.
   */
  const canCreateResourceBookings =
    canCreateOrders &&
    (recordCaps.isService || recordCaps.hasBookings || resourcesEnabled);

  /*
   * What the page is allowed to show. The server already resolved this
   * (template capability + `bookings` activation + grandfather count), so
   * consume its verdict rather than re-deriving it from the loaded page,
   * which would call a grandfathered tenant "locked" whenever their
   * bookings fell outside the current filter.
   */
  const access = serverAccess ?? getRecordAccess({ template: tenantTemplate });

  const orderLabel = isSalon ? "Service Orders" : "Orders";

  /* Clear any subtitle a previous page published so it doesn't leak here. */
  useEffect(
    () => () => {
      window.__forkkitSubtitle = null;

      window.dispatchEvent(
        new CustomEvent("forkkit:subtitle", { detail: null }),
      );
    },
    [],
  );

  /*
   * Land the owner on the segment that has content.
   *
   * A locked tenant defaults to Orders, never Bookings: their orders are
   * fully available and the booking segment would open on an upsell,
   * which reads as an error state on arrival. Appointment-only businesses
   * have no orders to fall back to, so they still default to bookings -
   * and for those the lock is the whole page, so the upsell is honest.
   */
  useEffect(() => {
    if (!tenantTemplate) return;

    /*
     * Only choose a default segment when the URL has not named one. An
     * explicit `type=all` must survive - otherwise clicking All is undone
     * on the next render, which also means "all orders + bookings" can
     * never be viewed at once.
     */
    if (searchParams.get("type") === typeFilter) return;

    if (!access.hasOrders && access.bookingAvailable) {
      setTypeFilter("all");
    } else if (!access.bookingAvailable || access.hasOrders) {
      setTypeFilter("order");
    }
  }, [
    searchParams,
    tenantTemplate,
    typeFilter,
    access.hasOrders,
    access.supportsBookings,
    access.bookingAvailable,
    setTypeFilter,
  ]);

  // ============================================================
  // CREATE NEW ORDER / APPOINTMENT
  // ============================================================

  /*
   * Modes that produce a BOOKING record (reservation/appointment) rather
   * than an order. Shared by the create form's gating and the submit
   * validation so they can never disagree about what needs a schedule.
   */
  const bookingModes = ["booking", "appointment", "reservation"];

  /*
   * Modes that produce an ORDER record rather than a booking: the location
   * fields in the customer section (address + table / spot) are offered for
   * these, while bookings only get the table / spot picker.
   */
  const orderModes = ["pickup", "delivery", "dine-in"];

  const resourceNamesForIds = (ids) =>
    (Array.isArray(ids) ? ids : [])
      .map((id) => resourceList.find((resource) => resource.id === id)?.name)
      .filter(Boolean)
      .join(", ");

  return {
    getRecordType,
    stageCounts,
    workflowStages,
    isSalon,
    recordCaps,
    canCreateResourceBookings,
    access,
    orderLabel,
    bookingModes,
    orderModes,
    resourceNamesForIds,
  };
}

/*
 * Schedule, status, tracking note, staff, outlet and resources. Each adds its
 * columns and timeline events to the draft, or returns { error, status }.
 */
import { resolveAssignedStaffId, resolveOwnerId } from "@/lib/bookings/assign-staff";
import {
  createBooking,
  normalizeBookingType,
  normalizeResourceIds,
  setBookingResources,
} from "@/lib/bookings/bookings";
import { isBookingMode } from "@/lib/auth/record-access";
import { DELIVERY_ONLY_STATUSES, getOrderStatusLabel } from "@/lib/orders/order-status";
import {
  canonicalStatusKey,
  getStatusLabel,
  kindForMode,
  resolveOrderStatusSettings,
  resolveTenantStatus,
} from "@/lib/orders/order-status-config";

export async function applySchedule({ body, beforeSnapshot, draft }) {
  const { setParts, values, events, bookingSync } = draft;

  /* -------------------------------------------------------
     SCHEDULED TIME
  ------------------------------------------------------- */

  if (body.scheduledAt !== undefined) {
    const scheduledAt =
      body.scheduledAt === null || String(body.scheduledAt).trim() === ""
        ? null
        : String(body.scheduledAt).trim();

    if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime())) {
      return { error: "Invalid scheduled time", status: 400 };
    }

    bookingSync.scheduledAt = scheduledAt;

    setParts.push(`"scheduledAt"=$${draft.index++}`);
    values.push(scheduledAt);

    if (scheduledAt !== beforeSnapshot.scheduledAt) {
      events.push({
        eventType: "rescheduled",
        summary: scheduledAt
          ? `Rescheduled to ${String(scheduledAt).replace("T", " ").slice(0, 16)}`
          : "Schedule removed",
        detail: {
          before: beforeSnapshot.scheduledAt || null,
          after: scheduledAt,
        },
      });
    }
  }

  return {};
}

export async function applyStatus({ db, user, body, beforeSnapshot, nextMode, hardResetRequested, draft }) {
  const { setParts, values, events, bookingSync } = draft;

  /* -------------------------------------------------------
     STATUS
  ------------------------------------------------------- */

  if (body.status !== undefined) {
    const requestedStatus = String(body.status || "")
      .trim()
      .toLowerCase();

    const { rows: statusTenantRows } = await db.query(
      `
        SELECT template, "orderStatusSettings"
        FROM tenants
        WHERE id = $1
        LIMIT 1
      `,
      [user.tenantId],
    );

    const statusConfig = resolveOrderStatusSettings(statusTenantRows[0] || {});
    const statusKind = kindForMode(nextMode || beforeSnapshot.mode);
    const status =
      resolveTenantStatus(statusConfig, statusKind, requestedStatus) || null;

    if (!status) {
      return { error: "Invalid status", status: 400 };
    }

    /*
     * Delivery statuses belong to delivery records. The edit screen only
     * offers them there, but the server is the authority: a stale client
     * or a hand-crafted request must not put a dine-in bill "in transit".
     */
    if (
      DELIVERY_ONLY_STATUSES.includes(canonicalStatusKey(status)) &&
      String(nextMode || beforeSnapshot.mode || "")
        .trim()
        .toLowerCase() !== "delivery"
    ) {
      return { error: "Delivery statuses only apply to delivery orders", status: 400 };
    }

    /*
     * The settled rules above cover everything a terminal record can be
     * asked to do:
     *
     *   terminal → open        promoted to a full reset (implicitReset),
     *                          owner/manager only, audited as record_reset.
     *   terminal → terminal    completed ⇄ cancelled is an ordinary,
     *                          audited status change; the transition
     *                          machinery below cancels/re-issues the
     *                          invoice, restocks, refunds and claws back
     *                          exactly once per move.
     *   terminal → same        nothing moves.
     *
     * So apart from the explicit hardReset block, no extra gate is needed
     * here - a status edit on a settled record is no longer a silent
     * money-mover, it is either an honest transition or a promoted reset.
     */

    bookingSync.status = status;

    setParts.push(`"status"=$${draft.index++}`);
    values.push(status);

    if (hardResetRequested) {
      /*
       * Its own event type, and not a `status_changed`.
       *
       * A reset is the only action in this route that hands money back,
       * rewinds a membership run, voids an invoice and puts stock back on
       * the shelf. Filing it as an ordinary status change is what made the
       * old dropdown-driven path invisible in the activity timeline - the
       * record's history said "status changed" while four other systems
       * moved.
       */
      events.push({
        eventType: "record_reset",
        summary: `Record reset to ${getStatusLabel(statusConfig, statusKind, status) || getOrderStatusLabel(status)} by ${user.role}`,
        detail: {
          before: beforeSnapshot.status || null,
          after: status,
          role: user.role || null,
          generalWalletRefunded: Math.max(
            0,
            Number(beforeSnapshot.walletApplied || 0) -
              Math.max(0, Number(beforeSnapshot.membershipWalletPaid || 0)),
          ),
          membershipCreditReturned: Math.max(
            0,
            Number(beforeSnapshot.membershipWalletPaid || 0),
          ),
        },
      });
    } else if (status !== String(beforeSnapshot.status || "").toLowerCase()) {
      events.push({
        eventType: "status_changed",
        summary: `Status changed to ${getStatusLabel(statusConfig, statusKind, status) || getOrderStatusLabel(status)}`,
        detail: {
          before: beforeSnapshot.status || null,
          after: status,
        },
      });
    }
  }

  return {};
}

export async function applyTrackingNote({ body, beforeSnapshot, draft }) {
  const { setParts, values, events } = draft;

  /* -------------------------------------------------------
     DELIVERY TRACKING NOTE

     Free text the business attaches to a delivery so the customer can
     follow it - typically a courier tracking link. Held on the record so
     it is readable from the customer's order page long after any message
     about it has scrolled away. Capped so a pasted essay cannot bloat the
     row; trimmed to null so clearing the field actually clears it.
  ------------------------------------------------------- */

  if (body.trackingNote !== undefined) {
    const trackingNote =
      body.trackingNote === null
        ? null
        : String(body.trackingNote).trim().slice(0, 500) || null;

    setParts.push(`"trackingNote"=$${draft.index++}`);
    values.push(trackingNote);

    if (trackingNote !== (beforeSnapshot.trackingNote || null)) {
      events.push({
        eventType: "note_changed",
        summary: trackingNote
          ? "Delivery tracking details updated"
          : "Delivery tracking details cleared",
        detail: {
          before: beforeSnapshot.trackingNote || null,
          after: trackingNote,
        },
      });
    }
  }

  return {};
}

export async function applyStaff({ user, body, beforeSnapshot, draft }) {
  const { setParts, values, events, bookingSync } = draft;

  /* -------------------------------------------------------
     ASSIGNED STAFF
  ------------------------------------------------------- */

  if (body.assignedStaffId !== undefined) {
    const requestedStaffId = body.assignedStaffId
      ? String(body.assignedStaffId)
      : "";

    /*
     * Resolved by the shared helper (see lib/bookings/assign-staff.js): the
     * person asked for while they are still an active user of this
     * tenant, the OWNER if that id no longer resolves (deleted or
     * deactivated staff), and the OWNER by default while the tenant has
     * no staff yet.
     *
     * It used to validate against `role IN ('staff', 'manager')` and
     * fail the entire save with "Staff member not found" - which is what
     * a booking made by a business with no staff always hit, because
     * that booking carries the OWNER and the owner is not in that list.
     * The save was refused with an error the tenant could not act on:
     * there was no staff member to pick instead.
     */
    const staffId = await resolveAssignedStaffId({
      tenantId: user.tenantId,
      requestedId: requestedStaffId,
    });

    bookingSync.assignedStaffId = staffId;

    setParts.push(`"assignedStaffId"=$${draft.index++}`);
    values.push(staffId);

    /*
     * Lines with no tag of their own stay with the staff member who had the
     * bill, rather than following it to the new person (saveDraft writes the
     * tags). The owner has no commission, so lines are left to follow the bill
     * when it comes from the owner.
     */
    const priorStaffId = beforeSnapshot.assignedStaffId || null;

    if (priorStaffId && staffId !== priorStaffId && priorStaffId !== (await resolveOwnerId(user.tenantId))) {
      draft.handoverFrom = priorStaffId;
    }

    if (staffId !== (beforeSnapshot.assignedStaffId || null)) {
      const assignedSummary = !staffId
        ? "Staff assignment removed"
        : staffId === requestedStaffId
          ? "Staff member assigned"
          : requestedStaffId
            ? "Owner assigned (requested staff not found)"
            : "Owner assigned (no staff yet)";

      events.push({
        eventType: "staff_changed",
        summary: assignedSummary,
        detail: {
          before: beforeSnapshot.assignedStaffId || null,
          after: staffId,
        },
      });
    }
  }

  return {};
}

/*
 * A bill that is completed or cancelled moves to the owner, who then holds the
 * finished record. The staff member it was with is remembered in
 * `draft.handoverFrom`, so saveDraft can tag the bill's untagged lines to them
 * and they keep their commission and their view of the bill.
 */
export async function applyHandover({ user, beforeSnapshot, draft }) {
  const { setParts, values, events, bookingSync } = draft;
  const nextStatus = canonicalStatusKey(bookingSync.status);
  const closing =
    ["completed", "cancelled"].includes(nextStatus) &&
    nextStatus !== canonicalStatusKey(beforeSnapshot.status);

  if (!closing) return {};

  const ownerId = await resolveOwnerId(user.tenantId);

  if (!ownerId) return {};

  const at = setParts.findIndex((part) => part.startsWith('"assignedStaffId"='));
  let priorStaffId = beforeSnapshot.assignedStaffId || null;

  if (at >= 0) {
    const slot = Number(setParts[at].match(/\$(\d+)/)[1]) - 1;

    priorStaffId = values[slot] || priorStaffId;
    values[slot] = ownerId;
  } else {
    setParts.push(`"assignedStaffId"=$${draft.index++}`);
    values.push(ownerId);
  }

  bookingSync.assignedStaffId = ownerId;
  draft.closedToOwner = true;

  if (priorStaffId && priorStaffId !== ownerId) {
    draft.handoverFrom = priorStaffId;
    events.push({
      eventType: "staff_changed",
      summary: `Moved to the owner when the record was ${nextStatus}`,
      detail: { before: priorStaffId, after: ownerId },
    });
  }

  return {};
}

export async function applyOutlet({ body, beforeSnapshot, outletCheck, draft }) {
  const { setParts, values, events } = draft;

  /* -------------------------------------------------------
     OUTLET re-assignment (optional)
  ------------------------------------------------------- */

  if (body.outletId !== undefined) {
    const nextOutletId = outletCheck.outlet ? outletCheck.outlet.id : null;

    setParts.push(`"outletId"=$${draft.index++}`);
    values.push(nextOutletId);

    if (nextOutletId !== beforeSnapshot.outletId) {
      events.push({
        eventType: "outlet_changed",
        summary: nextOutletId
          ? "Assigned to a different outlet"
          : "Outlet removed",
        detail: {
          before: beforeSnapshot.outletId || null,
          after: nextOutletId,
        },
      });
    }
  }

  return {};
}

export async function applyResources({ db, user, body, orderId, beforeSnapshot, resourcePricing, draft }) {
  const { setParts, values, events } = draft;

  /* -------------------------------------------------------
     RESOURCES (optional, bookings; one booking may use many)
  ------------------------------------------------------- */

  if (
    body.resourceIds !== undefined ||
    body.resourceId !== undefined ||
    body.resourceQuantities !== undefined
  ) {
    /*
     * Already validated and capped by `applyResourcePricing` above; using
     * its selections here keeps the register's per-resource counts in sync
     * with the bill and the booking_resources rows.
     */
    const nextResourceIds = resourcePricing.resourceIds || [];
    const nextResourceQuantities = resourcePricing.resourceQuantities || {};
    const nextResourceId = nextResourceIds[0] || null;

    setParts.push(`"resourceId"=$${draft.index++}`);
    values.push(nextResourceId);

    /*
     * Keep the reservation layer in sync. Legacy booking-like orders may
     * not have a booking row yet; create one now so extra resources are
     * not lost on the next startup backfill.
     */
    let nextBookingId = draft.bookingRecordId;

    if (nextBookingId) {
      await setBookingResources(db, {
        tenantId: user.tenantId,
        bookingId: nextBookingId,
        resourceIds: nextResourceIds,
        resourceQuantities: nextResourceQuantities,
      });

      await db.query(
        `
          UPDATE bookings
          SET "resourceId" = $1, "updatedAt" = $2
          WHERE id = $3 AND "tenantId" = $4
        `,
        [
          nextResourceId,
          new Date().toISOString(),
          nextBookingId,
          user.tenantId,
        ],
      );
    } else if (isBookingMode(beforeSnapshot.mode)) {
      nextBookingId = `booking_${orderId}`;

      await createBooking(db, {
        id: nextBookingId,
        tenantId: user.tenantId,
        customerId: beforeSnapshot.customerId,
        customer: beforeSnapshot.customer,
        resourceId: nextResourceId,
        resourceIds: nextResourceIds,
        resourceQuantities: nextResourceQuantities,
        assignedStaffId: beforeSnapshot.assignedStaffId,
        scheduledAt: beforeSnapshot.scheduledAt,
        status: beforeSnapshot.status,
        source: "manual",
        bookingType: normalizeBookingType(beforeSnapshot.mode) || "booking",
        notes: beforeSnapshot.notes,
        createdBy: user.userId,
      });

      setParts.push(`"bookingId"=$${draft.index++}`);
      values.push(nextBookingId);
    }

    draft.bookingRecordId = nextBookingId;

    const beforeResourceIds = normalizeResourceIds([beforeSnapshot.resourceId]);

    if (nextResourceIds.join(",") !== beforeResourceIds.join(",")) {
      events.push({
        eventType: "resource_changed",
        summary: nextResourceIds.length
          ? nextResourceIds.length > 1
            ? `Booking assigned to ${nextResourceIds.length} resources`
            : "Booking assigned to a table / spot"
          : "Resources removed from booking",
        detail: {
          before: beforeResourceIds,
          after: nextResourceIds,
        },
      });
    }
  }

  return {};
}

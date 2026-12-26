/*
 * Writes the draft to the order, then mirrors it onto the order's booking.
 */

import { withTransaction } from "@/lib/core/transaction.mjs";
import { syncOrderCommissionSafe } from "@/lib/business/staff-commission";
import { syncManagerCommissionSafe } from "@/lib/business/manager-commission";
import { syncOrderIncentives, taggedStaffIds } from "@/lib/business/staff-incentive";
import { tagUntaggedLines } from "@/lib/business/staff-commission-math";
import {
  applyOrderOutstandingChange,
  carriesOutstanding,
} from "@/lib/payments/customer-outstanding";

export async function saveDraft({ db, user, orderId, draft, body, beforeSnapshot }) {
  const { setParts, values, bookingSync } = draft;

  if (setParts.length) {
    const sql = `
        UPDATE orders
        SET ${setParts.join(", ")}
        WHERE id=$${draft.index}
        AND "tenantId"=$${draft.index + 1}
        RETURNING id, status, payments, "duesCollected", "customerId"
      `;
    const params = [...values, orderId, user.tenantId];

    /*
     * An order that is, or becomes, partly on the customer's account moves the
     * customer's outstanding. The order and the customer change together or
     * not at all.
     */
    const touchesOutstanding =
      carriesOutstanding(beforeSnapshot) ||
      carriesOutstanding({ payments: body?.payments, duesCollected: body?.duesCollected });

    if (touchesOutstanding) {
      try {
        const found = await withTransaction(db, async (client) => {
          const { rows } = await client.query(sql, params);
          if (!rows[0]) return false;

          await applyOrderOutstandingChange(client, {
            tenantId: user.tenantId,
            orderId,
            before: beforeSnapshot,
            after: rows[0],
            userId: user.userId,
          });

          return true;
        });

        if (!found) return { error: "Order not found", status: 404 };
      } catch (error) {
        if (error.status) return { error: error.message, status: error.status };
        throw error;
      }
    } else {
      const { rows: updated } = await db.query(sql, params);

      if (!updated[0]) {
        return { error: "Order not found", status: 404 };
      }
    }
  }

  /*
   * The bill just closed and moved to the owner: its untagged service lines go
   * to the staff member it was with, so they keep the commission.
   */
  if (setParts.length && draft.handoverFrom) {
    const { rows } = await db.query(
      `SELECT items FROM orders WHERE id=$1 AND "tenantId"=$2`,
      [orderId, user.tenantId],
    );
    const { items, changed } = tagUntaggedLines(rows[0]?.items, draft.handoverFrom);

    if (changed) {
      await db.query(`UPDATE orders SET items=$1::jsonb WHERE id=$2 AND "tenantId"=$3`, [
        JSON.stringify(items),
        orderId,
        user.tenantId,
      ]);
    }
  }

  /*
   * Staff tagged on the lines earn commission on what is paid. Writes only the
   * change since the last sync, and never fails the save.
   */
  const hasStaffTag = (items) =>
    Array.isArray(items) && items.some((item) => item?.staffId);

  if (
    setParts.length &&
    (hasStaffTag(body?.items) ||
      hasStaffTag(beforeSnapshot?.items) ||
      draft.handoverFrom ||
      body?.assignedStaffId ||
      beforeSnapshot?.assignedStaffId)
  ) {
    await syncOrderCommissionSafe(db, {
      tenantId: user.tenantId,
      orderId,
      userId: user.userId,
    });
  }

  /* A manager earns on the outlet's paid revenue whether or not any staff is tagged on the bill. */
  if (setParts.length) {
    await syncManagerCommissionSafe(db, { tenantId: user.tenantId, orderId, userId: user.userId });
    /* Staff untagged by this edit lose these sales too, so they are recalculated with everyone else. */
    await syncOrderIncentives(db, {
      tenantId: user.tenantId,
      orderId,
      userId: user.userId,
      staffIds: taggedStaffIds(beforeSnapshot),
    });
  }

  /*
   * Mirror the order's schedule, assignment and status onto its booking.
   * The resource cards and the resource booking panel read the booking
   * layer, so a cancelled or rescheduled order must free/move the resource
   * immediately - not on the next process restart.
   */
  if (draft.bookingRecordId && Object.keys(bookingSync).length > 0) {
    const bookingFields = [];
    const bookingValues = [];

    for (const [column, value] of Object.entries(bookingSync)) {
      bookingFields.push(`"${column}"=$${bookingValues.length + 1}`);
      bookingValues.push(value);
    }

    bookingFields.push(`"updatedAt"=$${bookingValues.length + 1}`);
    bookingValues.push(new Date().toISOString());

    await db.query(
      `
        UPDATE bookings
        SET ${bookingFields.join(", ")}
        WHERE id=$${bookingValues.length + 1}
          AND "tenantId"=$${bookingValues.length + 2}
      `,
      [...bookingValues, draft.bookingRecordId, user.tenantId],
    );
  }

  return {};
}

/*
 * Writes the draft to the order, then mirrors it onto the order's booking.
 */

export async function saveDraft({ db, user, orderId, draft }) {
  const { setParts, values, bookingSync } = draft;

  

  if (setParts.length) {
    const { rows: updated } = await db.query(
      `
        UPDATE orders
        SET ${setParts.join(", ")}
        WHERE id=$${draft.index}
        AND "tenantId"=$${draft.index + 1}
        RETURNING id
      `,
      [...values, orderId, user.tenantId],
    );

    if (!updated[0]) {
      return { error: "Order not found", status: 404 };
    }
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

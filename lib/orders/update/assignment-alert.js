/*
 * Who, if anyone, is alerted when a saved edit changes a bill's assigned staff.
 * The new assignee, unless they did it themselves, or the owner took the bill
 * automatically when it closed.
 */
export function assignmentRecipient({ before, updatedOrder, actorUserId, closedToOwner = false }) {
  const next = updatedOrder?.assignedStaffId || null;

  if (!next) return null;
  if (next === (before?.assignedStaffId || null)) return null;
  if (actorUserId && next === actorUserId) return null;
  if (closedToOwner) return null;

  return next;
}

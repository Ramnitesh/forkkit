/*
 * A notification records who caused it (`meta.actorUserId`), so the person who
 * did the thing is not alerted about their own action. It still shows in the
 * bell and the list; only the push, the ring and the pop-up skip them.
 */
export function isOwnAction(notification, currentUserId) {
  const actor = notification?.meta?.actorUserId;

  return Boolean(currentUserId && actor && String(actor) === String(currentUserId));
}

/*
 * A bill handed to someone carries `meta.assignedTo`. The pop-up, ring and push
 * are for that person alone; everyone else sees it quietly in the list.
 */
export function isForAnotherUser(notification, currentUserId) {
  const assignedTo = notification?.meta?.assignedTo;

  return Boolean(assignedTo && String(assignedTo) !== String(currentUserId || ""));
}

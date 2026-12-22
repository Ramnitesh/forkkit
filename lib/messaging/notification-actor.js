/*
 * A notification records who caused it (`meta.actorUserId`), so the person who
 * did the thing is not alerted about their own action. It still shows in the
 * bell and the list; only the push, the ring and the pop-up skip them.
 */
export function isOwnAction(notification, currentUserId) {
  const actor = notification?.meta?.actorUserId;

  return Boolean(currentUserId && actor && String(actor) === String(currentUserId));
}

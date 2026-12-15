/*
 * An in-process signal that a tenant has a new notification, so open dashboards
 * can fetch the feed the moment it happens instead of polling. It carries no
 * data: the stream says "something changed" and the page asks for the feed.
 *
 * It works within one server process (Render runs a single long-lived Node
 * server). With several instances, a signal only reaches pages connected to the
 * instance that created the notification; web push and the feed's own loads
 * still cover the rest.
 */
import { EventEmitter } from "node:events";

const bus = (globalThis.__indociaNotificationBus ||= (() => {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(0);
  return emitter;
})());

export function publishNotification(tenantId) {
  bus.emit(`tenant:${tenantId}`);
}

/** Returns the function that stops listening. */
export function subscribeNotifications(tenantId, listener) {
  const event = `tenant:${tenantId}`;
  bus.on(event, listener);
  return () => bus.off(event, listener);
}

/* The same signal for one customer's inbox on a storefront. */
const customerKey = (tenantId, customerId) => `customer:${tenantId}:${customerId}`;

export function publishCustomerNotification(tenantId, customerId) {
  bus.emit(customerKey(tenantId, customerId));
}

export function subscribeCustomerNotifications(tenantId, customerId, listener) {
  const event = customerKey(tenantId, customerId);
  bus.on(event, listener);
  return () => bus.off(event, listener);
}

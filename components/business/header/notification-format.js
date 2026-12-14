import { formatNotificationDetails } from "@/lib/messaging/notification-message";

export function timeAgo(iso) {
  const then = new Date(iso).getTime();

  if (Number.isNaN(then)) return "";

  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));

  if (secs < 60) return "just now";

  const mins = Math.floor(secs / 60);

  if (mins < 60) return `${mins}m ago`;

  const hours = Math.floor(mins / 60);

  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days}d ago`;

  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function notificationBody(notification) {
  if (notification.type !== "booking") return notification.body || "";

  return (notification.body || "")
    .split(" · ")
    .filter((detail) => !detail.trim().toLowerCase().startsWith("phone:"))
    .join(" · ");
}

export function compactNotificationSummary(notification) {
  const meta = notification.meta || {};
  const details = [];

  if (meta.mode && meta.mode !== "booking") {
    details.push(String(meta.mode).replace("-", " "));
  }
  if (meta.bookingType) details.push(meta.bookingType);
  const ref = meta.orderRef || meta.bookingRef;
  if (ref) details.push(`#${ref}`);
  if (meta.total !== undefined) details.push(inr(meta.total));
  if (meta.amount !== undefined) details.push(`${inr(meta.amount)} received`);

  return details.join(" · ") || notificationBody(notification);
}

export function detailedNotificationSummary(notification) {
  return formatNotificationDetails(
    notification.meta || {},
    notificationBody(notification),
  );
}

export function initialsOf(name) {
  return String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export const inr = (value) =>
  `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;

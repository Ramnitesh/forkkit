/* Money, dates and status colours on the customer page. */

export const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

export const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "-";

export const statusOf = (membership) =>
  membership.effectiveStatus || membership.status || "active";

export const orderStatusTone = (status) => {
  const value = String(status || "").toLowerCase();

  if (["completed", "delivered", "paid"].includes(value))
    return "bg-success-surface text-success-foreground";
  if (["cancelled", "canceled", "refunded", "failed"].includes(value))
    return "bg-danger-surface text-danger-foreground";
  if (["pending", "confirmed", "preparing", "out-for-delivery"].includes(value))
    return "bg-warning-surface text-warning-foreground";
  return "bg-muted text-muted-foreground";
};

// Relative time ONLY for record creation.
export const getTimeAgo = (date) => {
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

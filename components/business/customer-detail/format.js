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
    return "success";
  if (["cancelled", "canceled", "refunded", "failed"].includes(value))
    return "danger";
  if (["pending", "confirmed", "preparing", "out-for-delivery"].includes(value))
    return "warning";
  return "neutral";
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

/*
 * Where a paid order's money came from: the wallet, the membership allowance,
 * or an outside method (UPI, Cash, Card...). A wallet part plus an outside
 * remainder reads "Wallet + UPI". Empty when the order is not paid.
 */
/*
 * Is any of the bill on the customer's account? "part" when some of it was also
 * paid (cash, wallet...), "full" when none was; null when none is on account.
 */
export const onAccountKind = (order) => {
  const rows = Array.isArray(order.payments) ? order.payments : [];
  const onAccount = rows.some((row) => row?.method === "outstanding" && Number(row.amount) > 0);

  if (!onAccount || String(order.paymentStatus || "").toLowerCase() !== "paid") return null;

  /* Cash taken for the customer's earlier dues is not part of this bill. */
  const paidNow =
    Math.max(0, Number(order.paymentAmount || 0) - Number(order.duesCollected || 0)) +
    Math.max(0, Number(order.walletApplied || 0));

  return paidNow > 0.009 ? "part" : "full";
};

export const paymentSourceLabel = (order) => {
  if (String(order.paymentStatus || "").toLowerCase() !== "paid") return "";

  const source = String(order.paymentSource || "").toLowerCase();
  const method = String(order.paymentType || "").trim();
  const wallet = Number(order.walletApplied) > 0;

  /* Part of the bill left on the customer's account reads like any other source. */
  if (onAccountKind(order)) return "Outstanding";

  if (source === "membership") return "Membership";
  if (source === "wallet") return method && !wallet ? `Wallet · ${method}` : "Wallet";
  if (wallet) return method ? `Wallet + ${method}` : "Wallet";

  return method;
};

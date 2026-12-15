/* Money and dates on the wallet screens. */

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const shortDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "-";

/* A balance at or under this counts as low in the customer list. */
export const LOW_BALANCE = 100;

/* The same token the rest of the dashboard sends. */
export const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
});

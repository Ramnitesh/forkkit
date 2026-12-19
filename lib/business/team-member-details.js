import { getRecordCapabilities } from "@/lib/business/business-capabilities";

/*
 * Words the team member's details use, by business type: a salon's staff do
 * "services" for "clients", a restaurant's handle "orders", a hotel's handle
 * "bookings". Shared by the details API (what to count) and the dialog (what
 * to call it).
 */
export function teamWorkLabels(template) {
  const t = String(template || "").toLowerCase();
  const caps = getRecordCapabilities(t);
  if (caps.isService) return { kind: "service", records: "Services", record: "service", client: "Client" };
  if (["hotel", "guest_house"].includes(t))
    return { kind: "stay", records: "Bookings & orders", record: "booking", client: "Guest" };
  if (["gym", "coworking"].includes(t))
    return { kind: "booking", records: "Bookings", record: "booking", client: "Member" };
  if (caps.hasBookings && !caps.hasOrders)
    return { kind: "booking", records: "Bookings", record: "booking", client: "Customer" };
  if (caps.hasBookings) return { kind: "mixed", records: "Orders & bookings", record: "order", client: "Customer" };
  return { kind: "order", records: "Orders", record: "order", client: "Customer" };
}

/* What was paid on one record: the payment status decides, `paymentAmount` is only a part-payment. */
export function collectedOn(order) {
  const total = Number(order.total) || 0;
  const status = String(order.paymentStatus || "unpaid").toLowerCase().trim();
  if (status === "unpaid") return Math.min(Number(order.paymentAmount) || 0, total);
  return total;
}

export function summariseWork(orders, commissionRate) {
  const live = orders.filter((o) => o.status !== "cancelled");
  const revenue = live.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const collected = live.reduce((sum, o) => sum + collectedOn(o), 0);
  const rate = commissionRate === null || commissionRate === undefined ? null : Number(commissionRate);
  return {
    count: live.length,
    completed: live.filter((o) => o.status === "completed").length,
    revenue,
    collected,
    pending: Math.max(0, revenue - collected),
    commissionRate: rate,
    commissionEarned: rate === null ? null : Math.round(collected * rate) / 100,
  };
}

export function summariseAttendance(rows) {
  const out = { present: 0, absent: 0, late: 0, leave: 0, hours: 0 };
  for (const row of rows) {
    const status = String(row.status || "").toLowerCase();
    if (status in out) out[status] += 1;
    if (row.checkIn && row.checkOut) {
      const [a, b] = [row.checkIn, row.checkOut].map((t) => {
        const [h, m] = String(t).split(":").map(Number);
        return h * 60 + (m || 0);
      });
      if (b > a) out.hours += (b - a) / 60;
    }
  }
  out.hours = Math.round(out.hours * 10) / 10;
  return out;
}

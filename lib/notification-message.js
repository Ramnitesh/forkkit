const inr = (value) =>
  `₹${Math.round(Number(value) || 0).toLocaleString("en-IN")}`;

export function formatNotificationDetails(meta = {}, fallback = "") {
  const items = Array.isArray(meta.items) ? meta.items : [];
  const lines = [];
  const customer = [meta.customer, meta.phone].filter(Boolean).join(" · ");

  if (customer) lines.push(customer);

  if (meta.mode) {
    lines.push(
      `${String(meta.mode).replace("-", " ")}${meta.total !== undefined ? ` · ${inr(meta.total)}` : ""}`,
    );
  } else if (meta.total !== undefined) {
    lines.push(`Total ${inr(meta.total)}`);
  }

  const itemSummary = items
    .slice(0, 5)
    .map((item) => {
      const quantity = Number(item.qty) || 1;
      const addons = Array.isArray(item.addons)
        ? item.addons.map((addon) => addon.name).filter(Boolean).join(", ")
        : "";
      return [
        `${quantity}× ${item.name || "Item"}`,
        item.variantLabel,
        addons ? `Add-ons: ${addons}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    })
    .join("; ");

  if (itemSummary) lines.push(`Items: ${itemSummary}`);

  const itemCount = Number(meta.itemsCount) || items.length;
  if (itemCount > items.length) {
    lines.push(
      `+${itemCount - items.length} more item${itemCount - items.length === 1 ? "" : "s"}`,
    );
  }

  if (meta.bookingRef) lines.push(`Booking #${meta.bookingRef}`);
  if (meta.when) lines.push(`When: ${meta.when}`);
  if (meta.space) lines.push(`Space: ${meta.space}`);
  if (meta.teamMember) lines.push(`Team: ${meta.teamMember}`);
  if (meta.tableNumber) lines.push(`Table: ${meta.tableNumber}`);
  if (meta.guests) lines.push(`Guests: ${meta.guests}`);
  if (meta.checkOut) lines.push(`Check-out: ${meta.checkOut}`);
  if (meta.nights) lines.push(`${meta.nights} nights`);
  if (meta.address) lines.push(`Address: ${meta.address}`);
  if (meta.status) lines.push(`Status: ${meta.status}`);
  if (meta.amount !== undefined) {
    lines.push(`Payment: ${inr(meta.amount)} received`);
  }

  return lines.length ? lines : [fallback].filter(Boolean);
}

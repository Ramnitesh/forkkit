/*
 * The collapsed schedule chip reads "Today 6:30 pm" rather than the raw
 * datetime-local value - a chip is a reminder, not a form.
 */
export const formatSchedule = (value) => {
  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return value;

  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();

  const time = d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return sameDay
    ? `Today ${time}`
    : `${d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })} ${time}`;
};

export function buildCashSuggestions(total) {
  if (total <= 0) return [];

  const exact = Math.round(total * 100) / 100;
  const values = new Set([exact]);

  for (const step of [50, 100, 500, 1000]) {
    const value = Math.ceil(total / step) * step;
    if (value > 0 && value !== exact) values.add(value);
  }

  return [...values].sort((a, b) => a - b).slice(0, 4);
}

export function modeLabel(mode) {
  if (mode === "dine-in") return "Dine in";
  if (mode === "delivery") return "Delivery";
  return "Pickup";
}

export function shortDate(value) {
  try {
    return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return value;
  }
}

export function dateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function defaultDateRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 13);
  return { from: dateInputValue(start), to: dateInputValue(end) };
}

export function dayCount(from, to) {
  if (!from || !to || from > to) return 0;
  return (
    Math.floor(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
}

export function formatLastActivity(value) {
  if (!value) return "Never";

  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return String(value).slice(0, 10);
  }
}

export function shortVisitorId(id) {
  if (!id) return "-";

  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function maskIp(ip) {
  if (!ip) return null;

  const dots = String(ip).split(".");

  if (dots.length === 4) return `${dots[0]}.${dots[1]}.${dots[2]}.x`;

  return ip.length > 12 ? `${ip.slice(0, 12)}…` : ip;
}

export function referrerHost(referrer) {
  try {
    return new URL(referrer).hostname.replace(/^www\./, "");
  } catch {
    return referrer;
  }
}

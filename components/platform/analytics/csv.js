"use client";

export function downloadTrafficCsv(traffic, from, to) {
  if (!traffic) return;

  const rows = [
    ["Indocia Market Intelligence"],
    ["Date range", `${from} to ${to}`],
    [],
    ["Daily activity"],
    [
      "Date",
      "Page views",
      "Unique visitors",
      "Signup attempts",
      "Active tenants",
      "Tenant events",
      "Tenant logins",
    ],
    ...(traffic.daily || []).map((day) => [
      day.date,
      day.views,
      day.visitors,
      day.signupAttempts,
      day.activeTenants,
      day.tenantEvents,
      day.tenantLogins,
    ]),
    [],
    ["Traffic sources"],
    ["Source", "Medium", "Campaign", "Views", "Visitors"],
    ...(traffic.sources || []).map((item) => [
      item.source,
      item.medium,
      item.campaign,
      item.views,
      item.visitors,
    ]),
    [],
    ["Catalog searches"],
    ["Search query", "Searches", "Visitors"],
    ...(traffic.searches || []).map((item) => [
      item.query,
      item.searches,
      item.visitors,
    ]),
    [],
    ["Top pages"],
    ["Page", "Views"],
    ...(traffic.topPages || []).map((item) => [item.path, item.views]),
    [],
    ["Top stores"],
    ["Store", "Slug", "Views", "Visitors"],
    ...(traffic.topStores || []).map((item) => [
      item.name,
      item.slug,
      item.views,
      item.visitors,
    ]),
    [],
    ["Countries"],
    ["Country", "Views", "Visitors"],
    ...(traffic.topCountries || []).map((item) => [
      item.country,
      item.views,
      item.visitors,
    ]),
  ];

  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value ?? "");
          const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
          return `"${safeText.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `indocia-market-intelligence-${from}-to-${to}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export function saveCsv(filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

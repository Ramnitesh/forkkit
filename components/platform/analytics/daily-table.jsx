"use client";

import DataList from "@/components/common/data-list";
import { shortDate } from "@/components/platform/analytics/format";

const count = (key, header) => ({ key, header, className: "text-right", cell: (day) => day[key] });

const COLUMNS = [
  { key: "date", header: "Date", className: "font-medium text-foreground", cell: (day) => shortDate(day.date) },
  count("views", "Views"),
  count("visitors", "Visitors"),
  count("signupAttempts", "Signups"),
  count("activeTenants", "Active tenants"),
  count("tenantEvents", "Tenant events"),
  count("tenantLogins", "Logins"),
];

export default function DailyTable({ traffic }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="border-b border-border px-5 py-4">
        <h3 className="font-bold text-foreground">Daily activity</h3>
        <p className="text-xs text-muted-foreground">
          Traffic and tenant activity by day
        </p>
      </div>
      <div className="p-3 md:p-0">
        <DataList
          bare
          columns={COLUMNS}
          rows={(traffic?.daily || []).slice().reverse()}
          rowKey="date"
          empty={{ title: "No activity in this period" }}
        />
      </div>
    </div>
  );
}

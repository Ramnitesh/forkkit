"use client";

import { shortDate } from "@/components/platform/analytics/format";

export default function DailyTable({ traffic }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h3 className="font-bold text-slate-900">Daily activity</h3>
        <p className="text-xs text-slate-400">
          Traffic and tenant activity by day
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 text-right font-medium">
                Views
              </th>
              <th className="px-4 py-3 text-right font-medium">
                Visitors
              </th>
              <th className="px-4 py-3 text-right font-medium">
                Signups
              </th>
              <th className="px-4 py-3 text-right font-medium">
                Active tenants
              </th>
              <th className="px-4 py-3 text-right font-medium">
                Tenant events
              </th>
              <th className="px-4 py-3 text-right font-medium">
                Logins
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(traffic?.daily || [])
              .slice()
              .reverse()
              .map((day) => (
                <tr key={day.date}>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {shortDate(day.date)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {day.views}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {day.visitors}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {day.signupAttempts}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {day.activeTenants}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {day.tenantEvents}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {day.tenantLogins}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

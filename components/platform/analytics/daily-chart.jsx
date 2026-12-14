"use client";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

export default function DailyChart({ chartData, loading, maxViews }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-bold text-foreground">Daily page views</h3>

      <p className="mb-4 text-xs text-muted-foreground">
        Page views vs unique visitors across storefronts and the
        platform site
      </p>

      {chartData.length === 0 || loading ? (
        <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
          {loading
            ? "Loading…"
            : "No traffic recorded in this window yet."}
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart
            data={chartData}
            margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />

            <XAxis
              dataKey="label"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
            />

            <YAxis
              fontSize={11}
              tickLine={false}
              axisLine={false}
              domain={[0, maxViews]}
              allowDecimals={false}
            />

            <Tooltip
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />

            <Line
              type="monotone"
              dataKey="views"
              name="Views"
              stroke="#f97316"
              strokeWidth={2}
              dot={false}
            />

            <Line
              type="monotone"
              dataKey="visitors"
              name="Unique visitors"
              stroke="#6366f1"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="signupAttempts"
              name="Signup attempts"
              stroke="#0f766e"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="tenantEvents"
              name="Tenant events"
              stroke="#e11d48"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

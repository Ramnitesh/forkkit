"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/card";

const inr = (value) => `₹${Number(value).toLocaleString("en-IN")}`;

export default function DashboardCharts({
  analytics,
  hasOrders,
  isSalon = false,
  type,
}) {
  const days = analytics?.days || [];
  const top = analytics?.top || [];

  if (type === "top") {
    return (
      <Card className="rounded-xl p-4 shadow-sm">
        <h3 className="mb-1 text-sm font-bold">
          Top {isSalon ? "services" : "products"}
        </h3>
        <p className="mb-2 text-[11px] text-muted-foreground">
          {isSalon ? "Most booked services" : "Most sold items"}
        </p>
        {top.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No {isSalon ? "bookings" : "sales"} yet.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
              <defs>
                <linearGradient id="brandPrimaryBar" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="hsl(var(--brand-1, 346.8 77.2% 49.8%))" />
                  <stop offset="60%" stopColor="hsl(var(--brand-1, 346.8 77.2% 49.8%))" />
                  <stop offset="100%" stopColor="hsl(var(--brand-2, 24.6 95% 53.1%))" />
                </linearGradient>
              </defs>
              <XAxis type="number" fontSize={11} allowDecimals={false} />
              <YAxis dataKey="name" type="category" fontSize={11} width={100} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              <Bar dataKey="qty" fill="url(#brandPrimaryBar)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
    );
  }

  return (
    <Card className="rounded-xl p-4 shadow-sm lg:col-span-2">
      <h3 className="mb-1 text-sm font-bold">Last 7 days</h3>
      <p className="mb-2 text-[11px] text-muted-foreground">
        {isSalon ? "Bookings" : "Orders"} &amp; revenue trend
      </p>
      {days.length === 0 || !hasOrders ? (
        <div className="flex h-44 items-center justify-center text-center text-xs text-muted-foreground">
          No {isSalon ? "bookings" : "orders"} yet. Share your storefront link
          to start receiving {isSalon ? "bookings" : "orders"}.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <LineChart
            data={days}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="date" fontSize={11} />
            <YAxis
              yAxisId="orders"
              fontSize={11}
              allowDecimals={false}
              width={36}
            />
            <YAxis
              yAxisId="revenue"
              orientation="right"
              fontSize={10}
              width={52}
              tickFormatter={(value) =>
                value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`
              }
            />
            <Tooltip
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
              formatter={(value, name) =>
                name === "revenue" ? inr(value) : value
              }
            />
            <Legend
              formatter={(value) =>
                value === "orders" && isSalon
                  ? "Bookings"
                  : value === "orders"
                    ? "Orders"
                    : "Revenue"
              }
            />
            <Line
              type="monotone"
              dataKey="orders"
              name="orders"
              yAxisId="orders"
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              name="revenue"
              yAxisId="revenue"
              stroke="#059669"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

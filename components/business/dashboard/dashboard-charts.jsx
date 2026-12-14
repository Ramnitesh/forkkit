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
  isService = false,
  type,
}) {
  const days = analytics?.days || [];
  const top = analytics?.top || [];

  /* Empty cards are noise on a new store - render nothing until there is data. */
  if (type === "top") {
    if (top.length === 0) return null;

    return (
      <Card className="rounded-xl p-4 shadow-none">
        <h3 className="mb-1 text-sm font-bold">
          Top {isService ? "services" : "products"}
        </h3>
        <p className="mb-2 text-[11px] text-muted-foreground">
          {isService ? "Most booked services" : "Most sold items"}
        </p>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
            <XAxis type="number" fontSize={11} allowDecimals={false} />
            <YAxis dataKey="name" type="category" fontSize={11} width={100} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Bar dataKey="qty" fill="hsl(var(--chart-1))" radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    );
  }

  if (days.length === 0 || !hasOrders) return null;

  return (
    <Card className="rounded-xl p-4 shadow-none lg:col-span-2">
      <h3 className="mb-1 text-sm font-bold">Last 7 days</h3>
      <p className="mb-2 text-[11px] text-muted-foreground">
        {isService ? "Bookings" : "Orders"} &amp; revenue trend
      </p>
      <ResponsiveContainer width="100%" height={180}>
          <LineChart
            data={days}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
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
                value === "orders" && isService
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
              stroke="hsl(var(--chart-1))"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              name="revenue"
              yAxisId="revenue"
              stroke="hsl(var(--chart-2))"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
          </LineChart>
      </ResponsiveContainer>
    </Card>
  );
}

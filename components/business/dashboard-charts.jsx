"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/card";

const inr = (value) => `₹${Number(value).toLocaleString("en-IN")}`;

export default function DashboardCharts({ analytics, hasOrders, type }) {
  const days = analytics?.days || [];
  const top = analytics?.top || [];

  if (type === "top") {
    return (
      <Card className="p-5">
        <h3 className="font-bold mb-4">Top products</h3>
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sales yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" fontSize={11} />
              <YAxis dataKey="name" type="category" fontSize={11} width={100} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              <Bar dataKey="qty" fill="#f97316" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
    );
  }

  return (
    <Card className="p-5 lg:col-span-2">
      <h3 className="font-bold mb-1">Last 7 days</h3>
      <p className="text-xs text-muted-foreground mb-4">
        Orders &amp; revenue trend
      </p>
      {days.length === 0 || !hasOrders ? (
        <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">
          No orders yet. Share your storefront link to start receiving orders.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={days}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="date" fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
              formatter={(value, name) =>
                name === "revenue" ? inr(value) : value
              }
            />
            <Line
              type="monotone"
              dataKey="orders"
              stroke="#f97316"
              strokeWidth={2}
              dot={{ r: 4 }}
            />
            <Line
              type="monotone"
              dataKey="revenue"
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

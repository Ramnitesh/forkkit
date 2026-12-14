"use client";

import {
  Store,
  Users,
  IndianRupee,
  AlertTriangle,
  Gift,
  Crown,
  Sparkles,
  ShieldOff,
  TrendingUp,
} from "lucide-react";
import StatCard from "@/components/common/stat-card";

function ProgressRow({ label, value, total }) {
  const percentage =
    total > 0
      ? Math.min(100, Math.round((Number(value || 0) / total) * 100))
      : 0;

  return (
    <div>
      <div className="flex justify-between text-sm mb-2">
        <span className="text-muted-foreground">{label}</span>

        <span className="font-medium text-foreground">{value || 0}</span>
      </div>

      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500"
          style={{
            width: `${percentage}%`,
          }}
        />
      </div>
    </div>
  );
}

export default function DashboardView({ dashboard }) {
  const totalTenants = Number(dashboard?.tenants || 0);

  const suspendedTenants = Number(dashboard?.suspendedTenants || 0);
  const payingTenants = Number(dashboard?.payingTenants || 0);
  const freeTenants = Math.max(0, totalTenants - payingTenants);

  const cards = [
    {
      label: "Total Stores",
      value: totalTenants,
      icon: Store,
    },
    {
      label: "Total Users",
      value: dashboard?.users || 0,
      icon: Users,
    },
    {
      label: "Paying Stores",
      value: payingTenants,
      icon: Sparkles,
    },
    {
      label: "Stores Without Paid Features",
      value: freeTenants,
      icon: Gift,
    },
    {
      label: "Expired Features",
      value: dashboard?.expiredFeatures || 0,
      icon: AlertTriangle,
    },
    {
      label: "Feature Revenue",
      value: `₹${Number(dashboard?.featureRevenue || 0).toLocaleString("en-IN")}`,
      icon: IndianRupee,
    },
    {
      label: "Feature Run-Rate",
      value: `₹${Number(dashboard?.featureMrr || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`,
      icon: TrendingUp,
    },
    {
      label: "Suspended",
      value: suspendedTenants,
      icon: ShieldOff,
      alert: suspendedTenants > 0,
    },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-4">
        {cards.map((card) => (
          <StatCard
            key={card.label}
            large
            icon={card.icon}
            label={card.label}
            value={card.value}
            /* Only shout when something is actually suspended. */
            className={card.alert ? "border-danger/40 bg-danger-surface" : ""}
          />
        ))}
      </div>

      <div className="mt-8 grid lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl p-6">
          <h2 className="font-semibold text-foreground">Platform Overview</h2>

          <div className="mt-5 space-y-4">
            <ProgressRow
              label="Stores with paid features"
              value={payingTenants}
              total={Math.max(totalTenants, 1)}
            />

            <ProgressRow
              label="Stores without paid features"
              value={freeTenants}
              total={Math.max(totalTenants, 1)}
            />

            <ProgressRow
              label="Expired features"
              value={dashboard?.expiredFeatures || 0}
              total={Math.max(totalTenants, 1)}
            />
          </div>
        </div>

        <div className="bg-foreground text-background rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-yellow-400" />

            <div>
              <h2 className="font-semibold">Indocia Platform</h2>

              <p className="text-sm text-background/70">
                Your business, online in <span className="font-semibold text-primary">60 seconds</span>
              </p>
            </div>
          </div>

          <div className="mt-8 text-sm text-background/60">
            Manage stores, users and feature access from one place.
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import {
  Store,
  Users,
  CreditCard,
  IndianRupee,
  AlertTriangle,
  Gift,
  Crown,
} from "lucide-react";
import { motion } from "framer-motion";

function ProgressRow({ label, value, total }) {
  const percentage =
    total > 0
      ? Math.min(100, Math.round((Number(value || 0) / total) * 100))
      : 0;

  return (
    <div>
      <div className="flex justify-between text-sm mb-2">
        <span className="text-slate-600">{label}</span>

        <span className="font-medium text-slate-900">{value || 0}</span>
      </div>

      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full bg-indigo-600 rounded-full transition-all duration-500"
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
      label: "Active Subscriptions",
      value: dashboard?.activeSubscriptions || 0,
      icon: CreditCard,
    },
    {
      label: "Free Stores",
      value:
        dashboard?.freeTenants ||
        totalTenants -
          dashboard?.activeSubscriptions -
          dashboard?.expiredSubscriptions ||
        0,
      icon: Gift,
    },
    {
      label: "Expired",
      value: dashboard?.expiredSubscriptions || 0,
      icon: AlertTriangle,
    },
    {
      label: "Revenue",
      value: `₹${Number(dashboard?.revenue || 0).toLocaleString("en-IN")}`,
      icon: IndianRupee,
    },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {cards.map((card, index) => {
          const Icon = card.icon;

          return (
            <motion.div
              key={card.label}
              initial={{
                opacity: 0,
                y: 15,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                delay: index * 0.05,
              }}
              className="bg-white rounded-2xl border border-slate-200 p-5"
            >
              <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <Icon className="h-5 w-5" />
              </div>

              <div className="text-2xl font-bold text-slate-900">
                {card.value}
              </div>

              <div className="text-xs text-slate-500 mt-1">{card.label}</div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-8 grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-semibold text-slate-900">Platform Overview</h2>

          <div className="mt-5 space-y-4">
            <ProgressRow
              label="Active subscriptions"
              value={dashboard?.activeSubscriptions || 0}
              total={Math.max(totalTenants, 1)}
            />

            <ProgressRow
              label="Free stores"
              value={
                dashboard?.freeTenants ||
                totalTenants -
                  dashboard?.activeSubscriptions -
                  dashboard?.expiredSubscriptions ||
                0
              }
              total={Math.max(totalTenants, 1)}
            />

            <ProgressRow
              label="Expired subscriptions"
              value={dashboard?.expiredSubscriptions || 0}
              total={Math.max(totalTenants, 1)}
            />
          </div>
        </div>

        <div className="bg-slate-950 text-white rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-yellow-400" />

            <div>
              <h2 className="font-semibold">Indocia Platform</h2>

              <p className="text-sm text-slate-400">
                Your shop, online in 60 seconds
              </p>
            </div>
          </div>

          <div className="mt-8 text-sm text-slate-300">
            Manage stores, users, subscriptions and plans from one place.
          </div>
        </div>
      </div>
    </div>
  );
}

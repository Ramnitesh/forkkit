"use client";

import { Eye, Users, Store, LogIn, UserPlus } from "lucide-react";
import StatCard from "@/components/common/stat-card";

export default function OverviewKpis({
  kpis,
  days,
  signupCompleted,
  signupDropOffs,
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <StatCard large icon={Eye} label="Views in period" value={Number(kpis.views || 0).toLocaleString("en-IN")} />
      <StatCard large
        icon={Users}
        label="Unique visitors"
        value={Number(kpis.visitors || 0).toLocaleString("en-IN")}
      />
      <StatCard large
        icon={Store}
        label={`Active stores · ${days}d`}
        value={Number(kpis.activeStores || 0).toLocaleString("en-IN")}
      />
      <StatCard large
        icon={LogIn}
        label="Login attempts"
        value={Number(kpis.loginAttempts || 0).toLocaleString("en-IN")}
      />
      <StatCard large
        icon={UserPlus}
        label="Signup starts"
        value={Number(kpis.signupAttempts || 0).toLocaleString("en-IN")}
      />
      <StatCard large
        icon={UserPlus}
        label="Signup completed"
        value={Number(signupCompleted || 0).toLocaleString("en-IN")}
      />
      <StatCard large
        icon={UserPlus}
        label="Signup drop-offs"
        value={Number(signupDropOffs || 0).toLocaleString("en-IN")}
      />
    </div>
  );
}

"use client";

import { Eye, Users, Store, LogIn, UserPlus } from "lucide-react";
import Kpi from "@/components/platform/analytics/kpi";

export default function OverviewKpis({
  kpis,
  days,
  signupCompleted,
  signupDropOffs,
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
      <Kpi icon={Eye} label="Views in period" value={kpis.views} />
      <Kpi
        icon={Users}
        label="Unique visitors"
        value={kpis.visitors}
        accent="text-indigo-500"
      />
      <Kpi
        icon={Store}
        label={`Active stores · ${days}d`}
        value={kpis.activeStores}
        accent="text-primary"
      />
      <Kpi
        icon={LogIn}
        label="Login attempts"
        value={kpis.loginAttempts}
        accent="text-emerald-500"
      />
      <Kpi
        icon={UserPlus}
        label="Signup starts"
        value={kpis.signupAttempts}
        accent="text-fuchsia-500"
      />
      <Kpi
        icon={UserPlus}
        label="Signup completed"
        value={signupCompleted}
        accent="text-emerald-500"
      />
      <Kpi
        icon={UserPlus}
        label="Signup drop-offs"
        value={signupDropOffs}
        accent="text-rose-500"
      />
    </div>
  );
}

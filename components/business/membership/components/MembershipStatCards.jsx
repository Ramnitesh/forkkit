"use client";

import { Crown, FolderOpen, Users } from "lucide-react";

import StatCard from "@/components/business/shared/stat-card";

export default function MembershipStatCards({ memberships = [], plans = [] }) {
  return (
    <div className="mb-4 grid grid-cols-3 gap-2 sm:mb-5 sm:gap-3">
      <StatCard
        icon={Users}
        label="Active"
        value={
          memberships.filter((membership) => membership.status === "active")
            .length
        }
      />
      <StatCard
        icon={FolderOpen}
        label="Shared"
        value={
          memberships.filter((membership) => membership.sharedRunId).length
        }
      />
      <StatCard
        icon={Crown}
        label="Plans"
        value={plans.filter((plan) => plan.isActive).length}
      />
    </div>
  );
}

"use client";

/* The totals shown above the tabs. */

import StatCard from "@/components/common/stat-card";
import { inr } from "./pills";

export function PartnerOverviewCards({ overview }) {
  const accounts = overview.accounts || {};
  const commissions = overview.commissions || {};

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard large label="Partners" value={accounts.partners || 0} hint={`${accounts.agents || 0} agents · ${accounts.managers || 0} managers`} />
      <StatCard large label="Pending approval" value={accounts.pendingApproval || 0} />
      <StatCard large label="Commission owed" value={inr(Number(commissions.pending || 0) + Number(commissions.available || 0))} />
      <StatCard large label="Paid to date" value={inr(commissions.paid)} />
    </div>
  );
}

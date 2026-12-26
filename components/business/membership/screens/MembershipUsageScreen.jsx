"use client";

import { BackBar } from "@/components/common/back-link";
import {
  BadgeCheck,
  CalendarDays,
  
  Crown,
  IndianRupee,
  LayoutGrid,
  Percent,
  ShoppingBag,
  CreditCard,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import RowActions from "@/components/common/row-actions";
import { memberActions } from "../member-actions";
import UsageTabs from "./usage-tabs";

import { formatMembershipDate, inr } from "../utils";
import StatCard from "@/components/common/stat-card";
import DetailHeaderCard from "@/components/common/detail-header-card";
import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

function UsageActions({ onClose, onAllPlans, onRefresh }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <BackBar onClick={onClose} onRefresh={onRefresh} className="mb-0">Back</BackBar>
      <Button
        size="sm"
        variant="outline"
        onClick={onAllPlans}
        className="h-8 justify-center rounded-lg border-rose-200 bg-rose-50 px-2 text-xs text-rose-700 shadow-sm hover:bg-rose-100 sm:h-9 sm:px-3 sm:text-sm"
      >
        <LayoutGrid className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
        All plans
      </Button>
    </div>
  );
}

export default function MembershipUsageScreen({
  usage,
  loading,
  onClose,
  onAllPlans,
  orderDetailsHref,
  onAction,
  onTopup,
  onRefresh,
}) {
  const walletEnabled = useWalletEnabled();

  if (loading || !usage) {
    return (
      <div className="w-full min-w-0">
        <div className="mb-4">
          <UsageActions onClose={onClose} onAllPlans={onAllPlans} onRefresh={onRefresh} />
        </div>
        <ListSkeleton />
      </div>
    );
  }

  const membership = usage.membership;
  const active = membership.status === "active";
  const due = Number((usage.isShared ? membership.groupDue : membership.due) || 0);
  const actions = memberActions({
    membership,
    shared: usage.isShared,
    onAction,
    onTopup,
    groupDue: Number(membership.groupDue || 0),
    planPrice: Number(membership.planPrice || 0),
  }).filter(Boolean);
  const stats = [
    {
      label: "Paid",
      value: inr(membership.contributed),
      icon: IndianRupee,
    },
    { label: "Credit used", value: inr(membership.used), icon: CreditCard },
    {
      label: "Discount saved",
      value: inr(membership.discountSaved),
      icon: Percent,
    },
    { label: "Credit left", value: inr(membership.remaining), icon: CreditCard },
    ...(Number(membership.overdrawn) > 0 ? [{ label: "Overdrawn", value: inr(membership.overdrawn), icon: CreditCard }] : []),
    ...(due > 0 ? [{ label: usage.isShared ? "Group due" : "Due", value: inr(due), icon: IndianRupee }] : []),
    ...(walletEnabled && Number(membership.walletUsed) > 0 ? [{ label: "Wallet used", value: inr(membership.walletUsed), icon: Wallet }] : []),
    {
      label: "Total spend",
      value: inr(membership.totalSpend),
      icon: IndianRupee,
    },
    {
      label: "Uses",
      value: `${membership.usesCount || 0}`,
      icon: ShoppingBag,
    },
    {
      label: "Paid via",
      value: membership.paymentType || "-",
      icon: BadgeCheck,
    },
  ];

  return (
    <div className="w-full min-w-0">
      <div className="mb-4">
        <UsageActions onClose={onClose} onAllPlans={onAllPlans} onRefresh={onRefresh} />
      </div>
      <DetailHeaderCard
        label="Membership details"
        title={membership.customerName || membership.customerPhone}
        lines={[
          { icon: Crown, text: `${membership.planName}${usage.isShared ? " · shared" : ""}` },
          {
            icon: CalendarDays,
            text: `${formatMembershipDate(membership.startedAt)} → ${formatMembershipDate(membership.expiresAt)} · ${membership.usesCount || 0} uses`,
          },
        ]}
        status={
          <StatusBadge tone={active ? "success" : "neutral"} className="capitalize">
            {membership.status}
          </StatusBadge>
        }
        actions={<RowActions actions={actions} showLabel desktopAll />}
      />

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {stats.map(({ label, value, icon }) => (
          <StatCard
            key={label}
            icon={icon}
            label={label}
            value={value}
            valueClassName={label === "Discount saved" ? "text-green-700" : label === "Overdrawn" ? "text-danger" : undefined}
          />
        ))}
      </div>

      <UsageTabs usage={usage} orderDetailsHref={orderDetailsHref} />
    </div>
  );
}

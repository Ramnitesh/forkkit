"use client";

import { BackLink } from "@/components/common/back-link";
import {
  BadgeCheck,
  CalendarDays,
  
  Crown,
  IndianRupee,
  LayoutGrid,
  Percent,
  ShoppingBag,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import RowActions from "@/components/common/row-actions";
import { memberActions } from "../member-actions";
import UsageTabs from "./usage-tabs";

import { formatMembershipDate, inr } from "../utils";
import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";

function UsageActions({ onClose, onAllPlans }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <BackLink onClick={onClose} className="mb-0">Back</BackLink>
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
}) {

  if (loading || !usage) {
    return (
      <div className="w-full min-w-0">
        <div className="mb-4">
          <UsageActions onClose={onClose} onAllPlans={onAllPlans} />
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
    { label: "Credit used", value: inr(membership.used), icon: Wallet },
    {
      label: "Discount saved",
      value: inr(membership.discountSaved),
      icon: Percent,
    },
    { label: "Credit left", value: inr(membership.remaining), icon: Wallet },
    ...(Number(membership.overdrawn) > 0 ? [{ label: "Overdrawn", value: inr(membership.overdrawn), icon: Wallet }] : []),
    ...(due > 0 ? [{ label: usage.isShared ? "Group due" : "Due", value: inr(due), icon: IndianRupee }] : []),
    ...(Number(membership.walletUsed) > 0 ? [{ label: "Wallet used", value: inr(membership.walletUsed), icon: Wallet }] : []),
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
        <UsageActions onClose={onClose} onAllPlans={onAllPlans} />
      </div>
      <Card className="overflow-hidden rounded-xl border border-neutral-200 shadow-none">
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Membership details
              </p>
              <h1 className="mt-1 break-words text-xl font-bold text-foreground sm:text-2xl">
                {membership.customerName || membership.customerPhone}
              </h1>
              <p className="mt-1 break-words text-sm font-semibold text-rose-600">
                <Crown className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                {membership.planName}
                {usage.isShared ? " · shared" : ""}
              </p>
              <p className="mt-0.5 break-words text-xs text-muted-foreground">
                <CalendarDays className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" />
                {formatMembershipDate(membership.startedAt)} →{" "}
                {formatMembershipDate(membership.expiresAt)} · {membership.usesCount || 0}{" "}
                uses
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StatusBadge tone={active ? "success" : "neutral"} className="capitalize">
                {membership.status}
              </StatusBadge>
              <RowActions actions={actions} showLabel />
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-3 shadow-none sm:p-4">
            <div className="flex min-w-0 items-center gap-1.5">
              <Icon className="h-3.5 w-3.5 shrink-0 text-rose-600 sm:h-4 sm:w-4" />
              <p className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[11px]">
                {label}
              </p>
            </div>
            <p
              className={`mt-1.5 min-w-0 break-words text-base font-bold sm:mt-2 sm:text-lg ${label === "Discount saved" ? "text-green-700" : label === "Overdrawn" ? "text-danger" : "text-foreground"}`}
              title={value}
            >
              {value}
            </p>
          </Card>
        ))}
      </div>

      <UsageTabs usage={usage} orderDetailsHref={orderDetailsHref} />
    </div>
  );
}

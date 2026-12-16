"use client";

import Link from "next/link";
import {
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Crown,
  IndianRupee,
  LayoutGrid,
  Percent,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import AppPagination from "@/components/ui/app-pagination";
import { useClientPagination } from "@/components/common/use-client-pagination";

import { formatMembershipDate, inr } from "../utils";
import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";

function UsageActions({ onClose, onAllPlans }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={onClose}
        className="h-8 justify-center rounded-lg border-neutral-200 bg-white px-2 text-xs text-foreground shadow-sm hover:bg-neutral-50 sm:h-9 sm:px-3 sm:text-sm"
      >
        <ChevronLeft className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
        Back
      </Button>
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
}) {
  const usagePages = useClientPagination(usage?.usages || [], "", 5);
  const paymentPages = useClientPagination(usage?.payments || [], "", 5);
  const sharePages = useClientPagination(usage?.shares || [], "", 5);

  if (loading || !usage) {
    return (
      <div className="w-full min-w-0 py-3">
        <div className="mb-3">
          <UsageActions onClose={onClose} onAllPlans={onAllPlans} />
        </div>
        <ListSkeleton />
      </div>
    );
  }

  const membership = usage.membership;
  const active = membership.status === "active";
  const due = Number((usage.isShared ? membership.groupDue : membership.due) || 0);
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
    ...(due > 0 ? [{ label: usage.isShared ? "Group due" : "Due", value: inr(due), icon: IndianRupee }] : []),
    { label: "Wallet used", value: inr(membership.walletUsed), icon: Wallet },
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

  function renderUsageEntry(entry) {
    const content = (
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                {entry.type === "booking" ? (
                  <CalendarDays className="h-4 w-4" />
                ) : (
                  <ShoppingBag className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {usage.isShared && entry.customerName
                    ? `${entry.customerName} · `
                    : ""}
                  {entry.type === "booking" ? "Booking" : "Order"}
                </p>
                <p className="mt-0.5 text-sm font-bold text-blue-600">
                  #
                  {String(entry.orderId || "—")
                    .slice(-8)
                    .toUpperCase()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {formatMembershipDate(entry.createdAt)}
              </span>
            </div>
          </div>
          {Array.isArray(entry.itemsUsed) && entry.itemsUsed.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              {entry.itemsUsed
                .map((item) =>
                  item.qty > 1
                    ? `${item.qty}× ${item.name || "item"}`
                    : item.name || "item",
                )
                .join(", ")}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="text-muted-foreground">
              {inr(entry.balanceDraw)} deducted
            </span>
            <span className="font-semibold text-green-700">
              {inr(entry.discountAmount)} discount
            </span>
            {Number(entry.walletUsed) > 0 && (
              <span className="text-muted-foreground">
                {inr(entry.walletUsed)} wallet
              </span>
            )}
            <span className="text-muted-foreground">
              {inr(entry.totalAmount)} bill
            </span>
          </div>
        </div>
        {entry.orderId && <ChevronRight className="h-4 w-4 shrink-0 text-rose-600" />}
      </div>
    );

    const className =
      "block rounded-xl border p-3.5 transition hover:border-rose-300 hover:bg-rose-50/40";

    if (!entry.orderId) {
      return (
        <div key={entry.id} className={className}>
          {content}
        </div>
      );
    }

    return (
      <Link
        key={entry.id}
        href={orderDetailsHref(entry.orderId)}
        className={className}
        title="Open order details"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="w-full min-w-0 py-3">
      <div className="mb-3">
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
            <StatusBadge tone={active ? "success" : "neutral"} className="capitalize">
            {membership.status}
          </StatusBadge>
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
              className={`mt-1.5 min-w-0 break-words text-base font-bold sm:mt-2 sm:text-lg ${label === "Discount saved" ? "text-green-700" : "text-foreground"}`}
              title={value}
            >
              {value}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="min-w-0 p-4 shadow-none sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold">Usage history</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Orders and bookings where this membership was applied.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
              {usage.usages.length} entries
            </span>
          </div>
          {!usage.usages.length ? (
            <p className="mt-4 rounded-xl bg-neutral-50 p-4 text-sm text-muted-foreground">
              No benefits used yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {usagePages.pageRows.map((entry) => renderUsageEntry(entry))}
            </div>
          )}
          <AppPagination {...usagePages.pagination} onPageSizeChange={undefined} itemLabel="entries" className="mt-3 border-t-0 px-0 py-0" />
        </Card>

        <Card className="min-w-0 p-4 shadow-none sm:p-5">
          <div className="flex items-start gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold">Linked payments</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Wallet debits and credits recorded for this membership.
              </p>
            </div>
          </div>
          {!usage.payments.length ? (
            <p className="mt-4 rounded-xl bg-neutral-50 p-4 text-sm text-muted-foreground">
              No wallet payments recorded.
            </p>
          ) : (
            <div className="mt-4 divide-y rounded-xl border">
              {paymentPages.pageRows.map((payment, index) => (
                <div key={index} className="p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-words text-sm font-medium">{payment.reason}</p>
                    <p
                      className={`shrink-0 text-sm font-bold ${payment.type === "credit" ? "text-green-700" : "text-red-600"}`}
                    >
                      {payment.type === "credit" ? "+" : "−"}
                      {inr(payment.amount)}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatMembershipDate(payment.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
          <AppPagination {...paymentPages.pagination} onPageSizeChange={undefined} itemLabel="payments" className="mt-3 border-t-0 px-0 py-0" />
        </Card>
      </div>

      {usage.isShared && (
        <Card className="mt-5 p-4 shadow-none sm:p-5">
          <div className="flex items-start gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
              <Users className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold">Shares</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Contribution and usage per member in this shared plan.
              </p>
            </div>
          </div>
          <div className="mt-4 divide-y rounded-xl border">
            {sharePages.pageRows.map((share) => (
              <div key={share.membershipId} className="p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 break-words font-medium">
                    {share.customerName || share.customerPhone}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {share.status}
                  </p>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  contributed {inr(share.contributed)} · used {inr(share.used)}{" "}
                  · discount {inr(share.saved)} · remaining{" "}
                  {inr(share.remaining)}
                </p>
              </div>
            ))}
          </div>
          <AppPagination {...sharePages.pagination} onPageSizeChange={undefined} itemLabel="members" className="mt-3 border-t-0 px-0 py-0" />
        </Card>
      )}
    </div>
  );
}

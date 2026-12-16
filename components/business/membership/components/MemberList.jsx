"use client";

import Link from "next/link";
import { Plus, RefreshCw, Trash2, Wallet, XCircle } from "lucide-react";

import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";

import { formatMembershipDate, inr } from "../utils";

/* Members of one plan, on their own or inside a shared group. A row opens the member's usage. */

const usesOf = (m) =>
  m.maxUsesPerMembership ? `${m.usesCount || 0}/${m.maxUsesPerMembership} uses` : `${m.usesCount || 0} uses`;

const expiryOf = (m) => (m.expiresAt ? formatMembershipDate(m.expiresAt) : "No expiry");

/* What the member paid; in a shared group, what is left of it. */
const moneyOf = (m, shared) => {
  if (shared) return `${inr(m.remaining)} left`;
  if (Number(m.due) > 0) {
    return (
      <span>
        {inr(m.amountPaid)}
        <span className="block text-[11px] font-semibold text-danger">{inr(m.due)} due</span>
      </span>
    );
  }
  return inr(m.amountPaid);
};

function Person({ membership }) {
  return (
    <div className="flex items-center gap-2.5">
      <ProfileCircle name={membership.customerName} phone={membership.customerPhone} className="h-8 w-8 shrink-0 text-[10px]" />
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-foreground">{membership.customerName || "Unnamed member"}</p>
        {membership.customerPhone && <p className="text-[11px] text-muted-foreground">{membership.customerPhone}</p>}
      </div>
    </div>
  );
}

function Status({ membership }) {
  return (
    <StatusBadge tone={membership.status === "active" ? "success" : "neutral"} className="capitalize">
      {membership.status}
    </StatusBadge>
  );
}

function LastUsed({ membership, orderDetailsHref }) {
  const usage = membership.lastUsage;
  if (!usage?.orderId) return <span className="text-[11px] text-muted-foreground">Not used in any order yet</span>;
  return (
    <span className="text-[11px] text-violet-700">
      <Link
        href={orderDetailsHref(usage.orderId)}
        onClick={(event) => event.stopPropagation()}
        className="font-semibold underline underline-offset-2"
        title="Open the order where this membership was used"
      >
        Order #{String(usage.orderId).slice(-8)}
      </Link>
      {" · "}
      {formatMembershipDate(usage.createdAt)}
      {" · "}
      {inr(usage.discountAmount)} saved
    </span>
  );
}

export default function MemberList({
  memberships,
  shared = false,
  orderDetailsHref,
  onOpenUsage,
  onAction,
  onTopup,
  pagination,
  empty,
  bare = false,
}) {
  const columns = [
    { key: "member", header: "Member", cell: (m) => <Person membership={m} /> },
    { key: "status", header: "Status", cell: (m) => <Status membership={m} /> },
    { key: "money", header: shared ? "Balance" : "Paid", cell: (m) => moneyOf(m, shared) },
    { key: "uses", header: "Uses", cell: usesOf },
    { key: "expiry", header: "Expires", cell: expiryOf },
    { key: "used", header: "Last used", cell: (m) => <LastUsed membership={m} orderDetailsHref={orderDetailsHref} /> },
    { key: "actions", header: "Actions", className: "text-right" },
  ];

  const card = (m) => (
    <>
      <div className="flex items-start justify-between gap-2">
        <Person membership={m} />
        <Status membership={m} />
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        {moneyOf(m, shared)} · {usesOf(m)} · {expiryOf(m)}
      </p>
      <p className="mt-0.5">
        <LastUsed membership={m} orderDetailsHref={orderDetailsHref} />
      </p>
    </>
  );

  const actions = (membership) => [
    membership.status === "active" &&
      (shared
        ? { label: "Add funds", icon: Plus, onSelect: () => onTopup?.(membership) }
        : { label: "Renew", icon: RefreshCw, onSelect: () => onAction?.({ type: "renew", membership }) }),
    Number(membership.due) > 0 && {
      label: "Collect due",
      icon: Wallet,
      onSelect: () => onAction?.({ type: "collect-due", membership }),
    },
    membership.status === "active" && {
      label: "Cancel membership",
      icon: XCircle,
      onSelect: () => onAction?.({ type: "cancel", membership }),
    },
    !Number(membership.usesCount || 0) && {
      label: "Delete duplicate",
      icon: Trash2,
      onSelect: () => onAction?.({ type: "delete", membership }),
      destructive: true,
    },
  ];

  return (
    <DataList
      columns={columns}
      rows={memberships}
      renderCard={card}
      rowActions={actions}
      onRowClick={(membership) => onOpenUsage?.(membership.id)}
      pagination={pagination}
      itemLabel="members"
      empty={empty}
      bare={bare}
    />
  );
}

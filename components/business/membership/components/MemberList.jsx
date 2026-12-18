"use client";

import Link from "next/link";

import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";

import { memberActions } from "../member-actions";
import { formatMembershipDate, inr } from "../utils";

/* Members of one plan, on their own or inside a shared group. A row opens the member's usage. */

const usesOf = (m) =>
  m.maxUsesPerMembership ? `${m.usesCount || 0}/${m.maxUsesPerMembership} uses` : `${m.usesCount || 0} uses`;

const expiryOf = (m) => (m.expiresAt ? formatMembershipDate(m.expiresAt) : "No expiry");

/* What the member paid; in a shared group, what is left of it. */
const moneyOf = (m, shared) => {
  if (shared) return `${inr(m.remaining)} left`;
  if (Number(m.due) > 0 || Number(m.overdrawn) > 0) {
    return (
      <span>
        {inr(m.amountPaid)}
        {Number(m.due) > 0 && <span className="block text-[11px] font-semibold text-danger">{inr(m.due)} due</span>}
        {Number(m.overdrawn) > 0 && <span className="block text-[11px] font-semibold text-danger">{inr(m.overdrawn)} overdrawn</span>}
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
  readOnly = false,
  groupDue = 0,
  planPrice = 0,
}) {
  const allColumns = [
    { key: "member", header: "Member", cell: (m) => <Person membership={m} /> },
    { key: "status", header: "Status", cell: (m) => <Status membership={m} /> },
    { key: "money", header: shared ? "Balance" : "Paid", cell: (m) => moneyOf(m, shared) },
    ...(shared ? [] : [{ key: "credit", header: "Credit left", cell: (m) => inr(m.remaining) }]),
    { key: "uses", header: "Uses", cell: usesOf },
    { key: "expiry", header: "Expires", cell: expiryOf },
    { key: "used", header: "Last used", cell: (m) => <LastUsed membership={m} orderDetailsHref={orderDetailsHref} /> },
    { key: "actions", header: "Actions", className: "text-right" },
  ];
  const columns = readOnly ? allColumns.filter((column) => column.key !== "actions") : allColumns;

  const card = (m) => (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Person membership={m} />
        </div>
        <Status membership={m} />
      </div>
      <dl className={`mt-2 grid gap-2 text-xs ${shared ? "grid-cols-3" : "grid-cols-2"}`}>
        <div className="min-w-0">
          <dt className="text-muted-foreground">{shared ? "Balance" : "Paid"}</dt>
          <dd className="text-foreground">{moneyOf(m, shared)}</dd>
        </div>
        {!shared && (
          <div className="min-w-0 text-right">
            <dt className="text-muted-foreground">Credit left</dt>
            <dd className="font-semibold text-foreground">{inr(m.remaining)}</dd>
          </div>
        )}
        <div className="min-w-0">
          <dt className="text-muted-foreground">Uses</dt>
          <dd className="text-foreground">{usesOf(m).replace(" uses", "")}</dd>
        </div>
        <div className="min-w-0 text-right">
          <dt className="text-muted-foreground">Expires</dt>
          <dd className="text-foreground">{expiryOf(m)}</dd>
        </div>
      </dl>
      <p className="mt-1.5">
        <LastUsed membership={m} orderDetailsHref={orderDetailsHref} />
      </p>
    </>
  );

  const actions = (membership) => memberActions({ membership, shared, onAction, onTopup, groupDue, planPrice });

  return (
    <DataList
      columns={columns}
      rows={memberships}
      renderCard={card}
      rowActions={readOnly ? undefined : actions}
      onRowClick={(membership) => onOpenUsage?.(membership.id)}
      pagination={pagination}
      itemLabel="members"
      empty={empty}
      bare={bare}
    />
  );
}

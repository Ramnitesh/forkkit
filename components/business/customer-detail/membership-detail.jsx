"use client";

/* One membership with its credit, usage and actions. */

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Plus, RefreshCw, Trash2, UserRound, Wallet, XCircle } from "lucide-react";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { date, inr, statusOf } from "./format";
import StatusBadge from "@/components/common/status-badge";
import RowActions from "@/components/common/row-actions";

export function Empty({ text }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
      <UserRound className="h-5 w-5 text-muted-foreground/40" />
      {text}
    </div>
  );
}

export function MembershipDetail({
  membership: m,
  busy,
  customerId,
  onOpen,
  onRenew,
  onTopup,
  onCollectDue,
  onWithdraw,
  onCancel,
  onDelete,
  onEditPlan,
  showActions = true,
}) {
  const [more, setMore] = useState(false);
  const status = statusOf(m);
  const active = status === "active";
  const shared = Boolean(m.sharedRunId);
  const paid = Number(m.amountPaid ?? 0);
  /* A solo member pays the plan; a shared member pays a share of it. */
  const price = Number(m.pricePaid ?? 0);
  const used = Number(m.discountReceived || 0);
  const remaining = Number(m.remaining || 0);
  const overdrawn = Number(m.overdrawn || 0);
  const due = Number((shared ? m.groupDue : m.due) || 0);
  const topupAvailable = Number(m.topupAvailable || 0);
  const benefits = Array.isArray(m.benefits) ? m.benefits : [];
  /* The bar shows the credit still left, out of what was paid. */
  const leftPercent = paid > 0 ? Math.max(0, Math.min(100, (remaining / paid) * 100)) : 0;

  const benefitStats = [
    ["Valid till", date(m.expiresAt)],
    ["Discount", m.discountPercent ? `${m.discountPercent}% off` : "-"],
    ["Uses", `${m.usesCount || 0}${m.maxUsesPerMembership ? `/${m.maxUsesPerMembership}` : ""}`],
    ["Wallet credit", Number(m.walletCredit) > 0 ? inr(m.walletCredit) : "-"],
  ];
  const moreStats = [
    ["Member since", date(m.startedAt)],
    ["Amount deducted", inr(used)],
    ["Discount applied", inr(m.discountSaved)],
    ["Spent via membership", inr(m.totalSpend)],
    ["Paid via", m.paymentType || "-"],
  ];

  const stat = ([label, value]) => (
    <div key={label} className="min-w-0">
      <p className="truncate text-[10px] uppercase tracking-wide text-muted-foreground" title={label}>
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-semibold text-foreground" title={value}>
        {value}
      </p>
    </div>
  );

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen();
        }
      }}
      className="cursor-pointer rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <b className="min-w-0 truncate text-base text-foreground">{m.planName}</b>
          <StatusBadge tone={active ? "success" : "neutral"} className="capitalize">
            {status}
          </StatusBadge>
          {m.sharedRunId && (
            <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">
              Shared
            </span>
          )}
          {m.groupName && (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {m.groupName}
            </span>
          )}
        </div>

        {active && showActions && (
          <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
            <RowActions
              label="Membership actions"
              actions={[
                { label: "Renew", icon: RefreshCw, onSelect: onRenew, disabled: busy },
                m.sharedRunId && topupAvailable > 0 && { label: "Top up", icon: Plus, onSelect: onTopup, disabled: busy },
                Number(m.due) > 0 && { label: "Collect due", icon: Wallet, onSelect: onCollectDue, disabled: busy },
                m.sharedRunId
                  ? { label: "Withdraw", icon: LogOut, onSelect: onWithdraw, disabled: busy }
                  : { label: "Cancel", icon: XCircle, onSelect: onCancel, disabled: busy },
                Number(m.usesCount || 0) === 0 && {
                  label: m.sharedRunId ? "Delete" : "Delete duplicate",
                  icon: Trash2,
                  onSelect: onDelete,
                  disabled: busy,
                  destructive: true,
                },
              ]}
            />
          </div>
        )}
      </div>

      {/* Credit: the number the customer cares about most */}
      <div className="mt-3 rounded-lg border border-border/60 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Membership credit left</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">{inr(remaining)}</p>
            {overdrawn > 0 && <p className="text-xs font-semibold text-danger">Overdrawn {inr(overdrawn)}</p>}
          </div>
          <div className="shrink-0 text-right text-xs">
            <p className="text-muted-foreground">
              Paid {inr(paid)}
              {shared ? "" : ` of ${inr(price)}`}
            </p>
            {due > 0 && (
              <p className="mt-0.5 font-semibold text-danger">
                {shared ? "Group due" : "Due"} {inr(due)}
              </p>
            )}
          </div>
        </div>
        {paid > 0 && (
          <>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-success" style={{ width: `${leftPercent}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {inr(used)} used of {inr(paid)}
            </p>
          </>
        )}
      </div>

      <div
        role={onEditPlan ? "button" : undefined}
        tabIndex={onEditPlan ? 0 : undefined}
        title={onEditPlan ? "Edit membership plan" : undefined}
        onClick={
          onEditPlan
            ? (event) => {
                event.stopPropagation();
                onEditPlan();
              }
            : undefined
        }
        onKeyDown={(event) => {
          if (onEditPlan && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            event.stopPropagation();
            onEditPlan();
          }
        }}
        className={`mt-3 ${onEditPlan ? "-mx-2 cursor-pointer rounded-lg px-2 py-1 hover:bg-muted" : ""}`}
      >
        <p className="mb-2 flex items-center justify-between text-xs font-semibold text-foreground">
          Plan benefits
          {onEditPlan && <span className="font-semibold text-primary">Edit plan</span>}
        </p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">{benefitStats.map(stat)}</div>
        {benefits.length > 0 && (
          <ul className="mt-2 list-disc pl-4 text-xs text-muted-foreground">
            {benefits.map((benefit) => (
              <li key={benefit}>{benefit}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-3 border-t border-border/60 pt-3 text-xs" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          {m.lastUsage?.orderId ? (
            <p className="flex flex-wrap items-center gap-1 text-muted-foreground">
              Last used in
              <Link
                href={withReturnTo(
                  `/business/orders?view=pos&orderId=${encodeURIComponent(m.lastUsage.orderId)}`,
                  `/business/customers/${customerId}`,
                )}
                className="font-semibold text-primary underline underline-offset-2"
                title="Open the order where this membership was used"
              >
                Order #{String(m.lastUsage.orderId).slice(-8)}
              </Link>
              · {date(m.lastUsage.createdAt)} · {inr(m.lastUsage.discountAmount)} saved
            </p>
          ) : (
            <p className="text-muted-foreground">Not used in any order yet</p>
          )}
          <button
            type="button"
            onClick={() => setMore((value) => !value)}
            aria-expanded={more}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline"
          >
            {more ? "Hide details" : "More details"}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${more ? "rotate-180" : ""}`} />
          </button>
        </div>

        {more && <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">{moreStats.map(stat)}</div>}
      </div>

      {active && showActions && m.sharedRunId && topupAvailable <= 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          This shared plan is fully funded; no top up is available.
        </p>
      )}
    </div>
  );
}

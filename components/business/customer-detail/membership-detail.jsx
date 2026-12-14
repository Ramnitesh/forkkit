"use client";

/* One membership with its credit, usage and actions. */

import Link from "next/link";
import { Plus, RefreshCw, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { date, inr, statusOf } from "./format";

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
  onCancel,
  onDelete,
  showActions = true,
}) {
  const status = statusOf(m);
  const active = status === "active";
  const paid = Number(m.amountPaid || m.pricePaid || 0);
  const used = Number(m.discountReceived || 0);
  const remaining = Number(m.remaining || 0);
  const topupAvailable = Number(m.topupAvailable || 0);
  const tiles = [
    ["Member since", date(m.startedAt)],
    ["Valid till", date(m.expiresAt)],
    ["Paid", inr(paid)],
    ["Discount", m.discountPercent ? `${m.discountPercent}% off` : "-"],
    ["Credit left", inr(remaining)],
    ["Amount deducted", inr(used)],
    ["Discount applied", inr(m.discountSaved)],
    ["Spent via membership", inr(m.totalSpend)],
    [
      "Uses",
      `${m.usesCount || 0}${m.maxUsesPerMembership ? `/${m.maxUsesPerMembership}` : ""}`,
    ],
    ["Wallet credit", `${inr(m.walletCredit)} included`],
    ["Paid via", m.paymentType || "-"],
  ];

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onOpen();
        }
      }}
      className={`cursor-pointer py-4 transition-colors hover:bg-muted/50 first:pt-0 last:pb-0 ${active ? "bg-success-surface" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <b className="min-w-0 truncate text-sm">{m.planName}</b>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${active ? "bg-success-surface text-success-foreground" : "bg-muted text-muted-foreground"}`}
        >
          {status}
        </span>
        {m.sharedRunId && (
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">
            Share · {inr(remaining)} left
          </span>
        )}
        {m.groupName && (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {m.groupName}
          </span>
        )}
      </div>

      {m.lastUsage?.orderId ? (
        <div
          className="mt-2 flex flex-wrap items-center gap-1 text-xs text-violet-700"
          onClick={(event) => event.stopPropagation()}
        >
          <span>Used in</span>
          <Link
            href={withReturnTo(
              `/business/orders?view=pos&orderId=${encodeURIComponent(m.lastUsage.orderId)}`,
              `/business/customers/${customerId}`,
            )}
            className="font-semibold underline underline-offset-2"
            title="Open the order where this membership was used"
          >
            Order #{String(m.lastUsage.orderId).slice(-8)}
          </Link>
          <span className="text-muted-foreground">
            · {date(m.lastUsage.createdAt)} · {inr(m.lastUsage.discountAmount)}{" "}
            saved
          </span>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          Not used in any order yet
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
        {tiles.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <p
              className="truncate text-[10px] uppercase tracking-wide text-muted-foreground"
              title={label}
            >
              {label}
            </p>
            <p
              className="mt-0.5 truncate text-xs font-semibold text-foreground"
              title={value}
            >
              {value}
            </p>
          </div>
        ))}
      </div>

      {paid > 0 && (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, (used / paid) * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {inr(used)} of {inr(paid)} membership credit used
          </p>
        </div>
      )}

      {active && showActions && (
        <div
          className="mt-3 flex flex-wrap gap-2"
          onClick={(event) => event.stopPropagation()}
        >
          <Button size="sm" variant="outline" disabled={busy} onClick={onRenew}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" />
            Renew
          </Button>
          {m.sharedRunId && topupAvailable > 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onTopup}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Top up
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
          {Number(m.usesCount || 0) === 0 && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onDelete}
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              Delete duplicate
            </Button>
          )}
        </div>
      )}
      {active && showActions && m.sharedRunId && topupAvailable <= 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          This shared plan is fully funded; no top up is available.
        </p>
      )}
    </div>
  );
}

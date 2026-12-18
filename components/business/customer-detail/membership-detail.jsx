"use client";

/* One membership in the customer's list: what sets it apart, with the rest on its details page. */

import Link from "next/link";
import { ChevronRight, UserRound } from "lucide-react";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { date, statusOf } from "./format";
import { CreditBars } from "./credit-bars";
import StatusBadge from "@/components/common/status-badge";

export function Empty({ text }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
      <UserRound className="h-5 w-5 text-muted-foreground/40" />
      {text}
    </div>
  );
}

export function MembershipDetail({ membership: m, customerId, onOpen }) {
  const status = statusOf(m);
  const active = status === "active";
  const shared = Boolean(m.sharedRunId);

  const facts = [
    ["Valid till", date(m.expiresAt)],
    ["Discount", m.discountPercent ? `${m.discountPercent}% off` : "-"],
    ["Uses", `${m.usesCount || 0}${m.maxUsesPerMembership ? `/${m.maxUsesPerMembership}` : ""}`],
  ];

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
      <div className="flex flex-wrap items-center gap-2">
        <b className="min-w-0 truncate text-base text-foreground">{m.planName}</b>
        <StatusBadge tone={active ? "success" : "neutral"} className="capitalize">
          {status}
        </StatusBadge>
        {shared && (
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

      <dl className="mt-3 grid grid-cols-3 gap-3">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-foreground" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <CreditBars membership={m} shared={shared} />

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/60 pt-3 text-xs" onClick={(event) => event.stopPropagation()}>
        {m.lastUsage?.orderId ? (
          <p className="min-w-0 truncate text-muted-foreground">
            Last used in{" "}
            <Link
              href={withReturnTo(
                `/business/orders?view=pos&orderId=${encodeURIComponent(m.lastUsage.orderId)}`,
                `/business/customers/${customerId}`,
              )}
              className="font-semibold text-primary underline underline-offset-2"
              title="Open the order where this membership was used"
            >
              Order #{String(m.lastUsage.orderId).slice(-8)}
            </Link>{" "}
            · {date(m.lastUsage.createdAt)}
          </p>
        ) : (
          <p className="text-muted-foreground">Not used in any order yet</p>
        )}
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-primary hover:underline"
        >
          View details
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

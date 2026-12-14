"use client";

import Link from "next/link";
import {
  ChevronRight,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

import { formatMembershipDate, inr } from "../utils";

export default function SharedRunCard({
  run,
  plan,
  groupName,
  orderDetailsHref,
  onRenew,
  onOpenUsage,
  onAction,
  onTopup,
}) {
  const poolBalance = Math.max(0, run.totalFunded - run.totalUsed);

  return (
    <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
      <div className="flex items-start justify-between gap-2 px-3 py-2.5 sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
            {groupName || `${plan.name} shared group`}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {run.memberCount} member
            {run.memberCount === 1 ? "" : "s"}
            <span className="sm:hidden"> · {inr(poolBalance)} left</span>
            <span className="hidden sm:inline">
              {" "}
              · {inr(run.totalFunded)} funded · {inr(run.totalUsed)} used ·{" "}
              {inr(poolBalance)} left
            </span>
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onRenew?.(run.runId)}
          className="h-8 shrink-0 px-2.5 text-xs"
        >
          <RefreshCw className="mr-1 h-3.5 w-3.5" />
          Renew
        </Button>
      </div>

      <div className="divide-y border-t">
        {run.members.map((membership) => (
          <div
            key={membership.id}
            className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-neutral-50 sm:items-center sm:gap-3"
            onClick={() => onOpenUsage?.(membership.id)}
            onKeyDown={(event) => {
              if (
                event.target === event.currentTarget &&
                (event.key === "Enter" || event.key === " ")
              ) {
                event.preventDefault();
                onOpenUsage?.(membership.id);
              }
            }}
            role="group"
            tabIndex={0}
            aria-label={`Open ${membership.customerName || "shared member"} details`}
          >
            <ProfileCircle
              name={membership.customerName}
              phone={membership.customerPhone}
              className="mt-0.5 h-8 w-8 shrink-0 text-[10px] sm:mt-0 sm:text-[11px]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
                  {membership.customerName || "Unnamed member"}
                </p>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium capitalize sm:text-[10px] ${
                    membership.status === "active"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {membership.status}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">
                {inr(membership.remaining)} left
                {" · "}
                {membership.maxUsesPerMembership
                  ? `${membership.usesCount || 0}/${membership.maxUsesPerMembership} uses`
                  : `${membership.usesCount || 0} uses`}
                {" · "}
                {membership.expiresAt
                  ? formatMembershipDate(membership.expiresAt)
                  : "No expiry"}
              </p>
              {membership.lastUsage?.orderId ? (
                <p className="mt-0.5 truncate text-[11px] leading-4 text-violet-700">
                  Used in{" "}
                  <Link
                    href={orderDetailsHref(membership.lastUsage.orderId)}
                    onClick={(event) => event.stopPropagation()}
                    className="font-semibold underline underline-offset-2"
                    title="Open the order where this membership was used"
                  >
                    Order #{String(membership.lastUsage.orderId).slice(-8)}
                  </Link>
                  {" · "}
                  {formatMembershipDate(membership.lastUsage.createdAt)}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                  Not used in any order yet
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-0.5 self-center sm:gap-1">
              {membership.status === "active" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Add funds"
                    title="Add funds"
                    onClick={(event) => {
                      event.stopPropagation();
                      onTopup?.(membership);
                    }}
                    className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                  >
                    <Plus className="h-3.5 w-3.5 sm:hidden" />
                    <span className="hidden text-xs sm:inline">Add funds</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Cancel membership"
                    title="Cancel membership"
                    onClick={(event) => {
                      event.stopPropagation();
                      onAction?.({ type: "cancel", membership });
                    }}
                    className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                  >
                    <XCircle className="h-3.5 w-3.5 sm:hidden" />
                    <span className="hidden text-xs sm:inline">Cancel</span>
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label="View shared membership details"
                title="View shared membership details"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenUsage?.(membership.id);
                }}
                className="h-8 w-8 p-0 text-violet-700 hover:text-violet-900 sm:w-auto sm:px-2"
              >
                <span className="hidden text-xs sm:inline">View</span>
                <ChevronRight className="h-4 w-4 sm:ml-0.5" />
              </Button>
              {!Number(membership.usesCount || 0) && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete duplicate membership"
                  title="Delete unused or duplicate membership"
                  onClick={(event) => {
                    event.stopPropagation();
                    onAction?.({ type: "delete", membership });
                  }}
                  className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 sm:w-auto sm:px-2"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden text-xs sm:inline">Delete</span>
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

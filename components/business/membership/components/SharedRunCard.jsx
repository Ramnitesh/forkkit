"use client";

import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

import { inr } from "../utils";
import MemberList from "./MemberList";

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

      <div className="border-t">
        <MemberList
          bare
          shared
          memberships={run.members}
          orderDetailsHref={orderDetailsHref}
          onOpenUsage={onOpenUsage}
          onAction={onAction}
          onTopup={onTopup}
        />
      </div>
    </section>
  );
}

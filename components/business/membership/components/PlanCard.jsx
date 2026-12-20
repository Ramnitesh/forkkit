"use client";

import { ChevronRight, Crown, Pencil } from "lucide-react";

import { Card } from "@/components/ui/card";

import { inr } from "../utils";
import RowActions from "@/components/common/row-actions";

export default function PlanCard({ plan, onEdit, onMoreDetails, creditLeft = 0, members = { total: 0, individual: 0, shared: 0 } }) {
  const scoped =
    (plan.applicableProductIds?.length || 0) > 0 ||
    (plan.applicableCategoryIds?.length || 0) > 0;

  return (
    <Card className="flex h-full flex-col overflow-hidden border-neutral-200 p-0 shadow-sm">
      <div className="h-1.5 bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400" />
      <div className="flex flex-1 flex-col p-3 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                <Crown className="h-4 w-4" />
              </span>
              <h3 className="min-w-0 break-words font-bold">{plan.name}</h3>
              {!plan.isActive && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500">
                  Hidden
                </span>
              )}
            </div>
            {plan.description && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {plan.description}
              </p>
            )}
          </div>
          <RowActions
            className="ml-auto"
            label={`Actions for ${plan.name}`}
            actions={[
              { label: "Edit", icon: Pencil, onSelect: () => onEdit?.(plan) },
            ]}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="text-2xl font-extrabold tracking-tight text-foreground">
            {plan.price > 0 ? inr(plan.price) : "Free"}
          </p>
          <span className="text-xs text-muted-foreground">
            {plan.durationDays
              ? `${plan.durationDays} days validity`
              : "No expiry"}
          </span>
          <span className="text-xs font-semibold text-emerald-700">
            {plan.discountPercent}% off
          </span>
        </div>
        <p className="mt-2 text-xs font-semibold text-foreground">
          Credit balance: {inr(creditLeft)}
        </p>
        <p className="mt-1 text-xs font-semibold text-foreground">
          Active members: {members.total}
          {members.total > 0 && (
            <span className="font-normal text-muted-foreground">
              {" "}
              ({members.individual} individual · {members.shared} shared)
            </span>
          )}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Applies to{" "}
          {scoped
            ? "selected products or categories"
            : "eligible orders and bookings"}
        </p>

        {Array.isArray(plan.benefits) && plan.benefits.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            {plan.benefits.length} benefit{plan.benefits.length === 1 ? "" : "s"} · open More details to see them
          </p>
        )}

        <div className="mt-auto flex justify-end pt-4">
          <button
            type="button"
            onClick={() => onMoreDetails?.(plan.id)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 transition hover:gap-2 hover:text-violet-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>More details</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </Card>
  );
}

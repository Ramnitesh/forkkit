"use client";

import Link from "next/link";
import { ChevronRight, RefreshCw, Trash2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

import { formatMembershipDate, inr } from "../utils";
import StatusBadge from "@/components/common/status-badge";
import RowActions from "@/components/common/row-actions";

export default function EnrolledMemberRow({
  membership,
  orderDetailsHref,
  onOpenUsage,
  onAction,
}) {
  function open() {
    onOpenUsage?.(membership.id);
  }

  return (
    <div
      className="flex cursor-pointer items-start gap-2.5 px-2.5 py-2.5 hover:bg-neutral-50 sm:items-center sm:gap-3 sm:px-3.5"
      onClick={open}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          open();
        }
      }}
      role="group"
      tabIndex={0}
      aria-label={`Open ${membership.customerName || "member"} details`}
    >
      <ProfileCircle
        name={membership.customerName}
        phone={membership.customerPhone}
        className="mt-0.5 h-8 w-8 shrink-0 text-[10px] sm:mt-0 sm:h-8 sm:w-8 sm:text-[11px]"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
            {membership.customerName || "Unnamed member"}
          </p>
          <StatusBadge tone={membership.status === "active" ? "success" : "neutral"} className="capitalize">
            {membership.status}
          </StatusBadge>
        </div>
        <p className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">
          {inr(membership.amountPaid)}
          {" • "}
          {membership.maxUsesPerMembership
            ? `${membership.usesCount || 0}/${membership.maxUsesPerMembership} uses`
            : `${membership.usesCount || 0} uses`}
          {" • "}
          {membership.expiresAt
            ? formatMembershipDate(membership.expiresAt)
            : "No expiry"}
          {membership.customerPhone ? (
            <span className="hidden sm:inline"> • {membership.customerPhone}</span>
          ) : null}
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
            {" • "}
            {formatMembershipDate(membership.lastUsage.createdAt)}
            {" • "}
            {inr(membership.lastUsage.discountAmount)} saved
          </p>
        ) : (
          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
            Not used in any order yet
          </p>
        )}
      </div>
      <RowActions
        className="self-center sm:hidden"
        label={`Actions for ${membership.customerName || "member"}`}
        actions={[
          { label: "View details", icon: ChevronRight, onSelect: () => open() },
          membership.status === "active" && { label: "Renew", icon: RefreshCw, onSelect: () => onAction?.({ type: "renew", membership }) },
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
        ]}
      />
      <div className="hidden shrink-0 items-center gap-1 self-center sm:flex">
        {membership.status === "active" && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={(event) => {
                event.stopPropagation();
                onAction?.({ type: "renew", membership });
              }}
              aria-label="Renew membership"
              title="Renew membership"
              className="h-8 px-2.5"
            >
              <span className="text-xs">Renew</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={(event) => {
                event.stopPropagation();
                onAction?.({ type: "cancel", membership });
              }}
              aria-label="Cancel membership"
              title="Cancel membership"
              className="h-8 px-2.5"
            >
              <span className="text-xs">Cancel</span>
            </Button>
          </>
        )}
        <Button
          size="sm"
          variant="ghost"
          aria-label="View membership details"
          title="View membership details"
          onClick={(event) => {
            event.stopPropagation();
            open();
          }}
          className="h-8 px-2 text-violet-700 hover:text-violet-900"
        >
          <span className="text-xs">View</span>
          <ChevronRight className="h-4 w-4 ml-0.5" />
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
            className="h-8 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <span className="text-xs">Delete</span>
          </Button>
        )}
      </div>
    </div>
  );
}

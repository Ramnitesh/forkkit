"use client";

/* The totals row, with locked tiles for features the business does not have. */

import Link from "next/link";
import {
  CircleDollarSign,
  CreditCard,
  Crown,
  HandCoins,
  Lock,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";
import { FEATURES } from "@/lib/business/modules";
import { inr, statusOf } from "./format";

function Metric({ label, value, icon: Icon, tone = "text-foreground" }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-none sm:p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className={`mt-2 truncate text-xl font-bold tracking-tight ${tone}`}>
        {value}
      </p>
    </div>
  );
}

/* What the customer owes, with a way to collect it right here. */
function OutstandingMetric({ amount, onCollect }) {
  const owes = Number(amount || 0) > 0.009;

  return (
    <div
      className={`min-w-0 rounded-xl border p-3.5 shadow-none sm:p-4 ${
        owes ? "border-danger/30 bg-danger/5" : "border-border bg-card"
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <HandCoins className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Outstanding</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p
          className={`min-w-0 truncate text-xl font-bold tracking-tight ${
            owes ? "text-danger" : "text-foreground"
          }`}
        >
          {inr(amount)}
        </p>
        {owes && onCollect ? (
          <button
            type="button"
            onClick={onCollect}
            className="shrink-0 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Collect
          </button>
        ) : null}
      </div>
    </div>
  );
}

/*
 * A stat tile whose feature is off. Same treatment the POS cart gives a
 * disabled payment rail: the tile stays visible (so the feature is
 * discoverable) as a dashed amber box with a lock badge, and tapping it
 * opens that feature's "How it helps" panel on the Features page instead
 * of showing a dead number.
 *
 * Deliberately the SAME shape as Metric - same padding, same label row,
 * same single-line `text-xl` value - so a locked tile never grows the row
 * it sits in. The value is the short word "Enable"; what the feature
 * actually does rides on the tooltip (the catalog description from
 * lib/business/modules.js) rather than a third line.
 */
function LockedMetric({ label, icon: Icon, featureKey }) {
  const description = FEATURES[featureKey]?.description;

  return (
    <Link
      href={featureDetailsHref(featureKey)}
      title={description || `See how ${label} helps`}
      aria-label={`Enable ${label}${description ? ` - ${description}` : ""}`}
      className="min-w-0 rounded-xl border border-dashed border-amber-300/80 bg-gradient-to-br from-amber-50 to-orange-50/60 p-3.5 transition-all duration-200 hover:border-amber-400 hover:bg-amber-100/70 hover:shadow-sm sm:p-4"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
        <span className="relative flex items-center justify-center">
          <Icon className="h-3.5 w-3.5 shrink-0 opacity-60" />
          <Lock className="absolute -bottom-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-50 text-amber-600" />
        </span>
        <span className="truncate">{label}</span>
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-xl font-bold tracking-tight text-amber-700">
        <Lock className="h-4 w-4 shrink-0 opacity-80" />
        <span className="min-w-0 select-none truncate blur-[4px]">
          ₹12,450.00
        </span>
      </p>
    </Link>
  );
}

export function CustomerMetrics({
  customer,
  detail,
  walletEnabled,
  membershipEnabled,
  onCollectOutstanding,
}) {
  /* Credit still left across the memberships that are active now. */
  const membershipBalance = (detail.memberships || [])
    .filter((membership) => statusOf(membership) === "active")
    .reduce((sum, membership) => sum + Number(membership.remaining || 0), 0);

  return (
    <section className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 xl:grid-cols-6">
      <Metric
        label="Lifetime spend"
        value={inr(customer.lifetimeSpend)}
        icon={CircleDollarSign}
      />
      {walletEnabled ? (
        <Metric
          label="Wallet balance"
          value={inr(customer.walletBalance)}
          icon={Wallet}
        />
      ) : (
        <LockedMetric
          label="Wallet balance"
          icon={Wallet}
          featureKey="customerWallet"
        />
      )}
      {walletEnabled ? (
        <Metric
          label="Reward points"
          value={Number(customer.points || 0).toLocaleString("en-IN")}
          icon={CreditCard}
        />
      ) : (
        <LockedMetric
          label="Reward points"
          icon={CreditCard}
          featureKey="customerWallet"
        />
      )}
      {membershipEnabled ? (
        <Metric
          label="Membership balance"
          value={inr(membershipBalance)}
          icon={Crown}
        />
      ) : (
        <LockedMetric
          label="Membership balance"
          icon={Crown}
          featureKey="membership"
        />
      )}
      <OutstandingMetric
        amount={customer.outstandingAmount}
        onCollect={onCollectOutstanding}
      />
      <Metric
        label="Orders placed"
        value={detail.orders?.length || 0}
        icon={ShoppingBag}
      />
    </section>
  );
}

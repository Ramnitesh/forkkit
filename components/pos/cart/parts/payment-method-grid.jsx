"use client";

import Link from "next/link";
import { Banknote, CreditCard, Crown, HandCoins, Loader2, Lock, Smartphone, Wallet } from "lucide-react";
import { inr } from "@/components/pos/shared/pos-utils";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";

const PAYMENT_METHODS = [
  { id: "upi", label: "UPI", icon: Smartphone },
  { id: "cash", label: "Cash", icon: Banknote },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "membership", label: "Membership", icon: Crown },
  { id: "wallet", label: "Wallet", icon: Wallet },
  /* Pay later: the bill goes on the customer's account. */
  { id: "outstanding", label: "Outstanding", icon: HandCoins },
];

/* Payment rails whose feature must be enabled before they can be used. */
const FEATURE_HELP = {
  membership: { featureKey: "membership", label: "Membership" },
  wallet: { featureKey: "customerWallet", label: "Customer Wallet" },
};

/* The ways to pay. */
export default function PaymentMethodGrid({
  membershipFeatureEnabled,
  walletFeatureEnabled,
  membership,
  membershipAvailable,
  membershipLoading = false,
  walletInfo,
  paymentMode,
  onPaymentModeChange,
  chargedMode,
  alreadyPaid,
  isTopUp,
  isCancelledDraft,
  lockEdits,
  hasCustomer = false,
  customerOutstanding = 0,
}) {
  return (
    <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
      {PAYMENT_METHODS.map((method) => {
        const Icon = method.icon;
        const help = FEATURE_HELP[method.id] || null;

        const featureDisabled =
          Boolean(help) &&
          !(method.id === "membership"
            ? membershipFeatureEnabled
            : walletFeatureEnabled);

        if (featureDisabled) {
          return (
            <Link
              key={method.id}
              href={featureDetailsHref(help.featureKey)}
              target="_blank"
              rel="noopener noreferrer"
              title={`See how ${help.label} helps (opens in a new tab, your bill stays here)`}
              className="flex h-16 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-amber-300 bg-amber-50 text-[10px] font-semibold sm:text-[11px] text-amber-700 transition hover:border-amber-400 hover:bg-amber-100"
            >
              <span className="relative flex items-center justify-center">
                <Icon className="h-4 w-4 opacity-50" />
                <Lock className="absolute -bottom-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-50" />
              </span>
              <span className="w-full truncate text-center">
                {method.label}
              </span>
            </Link>
          );
        }

        const walletBalance = Number(
          walletInfo?.balance || 0,
        );

        const walletAvailable = walletBalance > 0;

        const stripLocked =
          (alreadyPaid && !isTopUp) ||
          isCancelledDraft ||
          lockEdits;

        const disabled =
          stripLocked ||
          (method.id === "membership"
            ? !membershipAvailable
            : method.id === "wallet"
              ? !walletAvailable
              : method.id === "outstanding"
                ? !hasCustomer
                : false);

        /*
         * For settled orders, highlight the method actually
         * recorded on the order. A top-up is unsettled again
         * (the operator is choosing how to collect the new
         * lines), so it follows the live selection just like
         * any other collectable bill.
         */
        const active =
          (alreadyPaid && !isTopUp) || isCancelledDraft
            ? chargedMode === method.id
            : paymentMode === method.id;

        return (
          <button
            key={method.id}
            type="button"
            disabled={disabled}
            onClick={() => onPaymentModeChange(method.id)}
            className={`flex h-16 flex-col items-center justify-center gap-0.5 rounded-lg border text-[10px] font-semibold sm:text-[11px] transition ${
              active
                ? isCancelledDraft
                  ? "border-info/20 bg-info-surface text-info"
                  : alreadyPaid
                    ? "border-success/20 bg-success-surface text-success"
                    : "border-primary/30 bg-primary/5 text-primary"
                : "border-border bg-card text-muted-foreground hover:border-primary/20"
            } ${stripLocked ? "disabled:opacity-35" : ""} disabled:cursor-not-allowed`}
          >
            <Icon className="h-4 w-4" />
            <span className="w-full truncate text-center">
              {method.label}
            </span>
            {method.id === "membership" && membershipLoading
              ? <Loader2 className="h-3 w-3 animate-spin" aria-label="Loading membership" />
              : method.id === "membership" && membership
              ? (
                <>
                  {inr(membership.remaining)}
                  {Number(membership.overdrawn) > 0 && <span className="block text-[10px] font-semibold text-danger">{inr(membership.overdrawn)} overdrawn</span>}
                </>
              )
              : method.id === "wallet" && walletAvailable
                ? inr(walletBalance)
                : method.id === "outstanding" && !hasCustomer
                  ? <span className="text-[9px] font-normal">Add customer</span>
                  : method.id === "outstanding" && customerOutstanding > 0
                    ? <span className="text-danger">{inr(customerOutstanding)} owed</span>
                    : null}
          </button>
        );
      })}
    </div>
  );
}

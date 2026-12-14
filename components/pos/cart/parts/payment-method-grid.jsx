"use client";

import Link from "next/link";
import { Banknote, CreditCard, Crown, Lock, Smartphone, Wallet } from "lucide-react";
import { inr } from "@/components/pos/shared/pos-utils";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";

const PAYMENT_METHODS = [
  { id: "upi", label: "UPI", icon: Smartphone },
  { id: "cash", label: "Cash", icon: Banknote },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "membership", label: "Membership", icon: Crown },
  { id: "wallet", label: "Wallet", icon: Wallet },
];

/* Payment rails whose feature must be enabled before they can be used. */
const FEATURE_HELP = {
  membership: { featureKey: "membership", label: "Membership" },
  wallet: { featureKey: "customerWallet", label: "Customer Wallet" },
};

/* The five ways to pay. */
export default function PaymentMethodGrid({
  membershipFeatureEnabled,
  walletFeatureEnabled,
  membership,
  membershipAvailable,
  walletInfo,
  paymentMode,
  onPaymentModeChange,
  chargedMode,
  alreadyPaid,
  isTopUp,
  isCancelledDraft,
  lockEdits,
}) {
  return (
    <div className="grid grid-cols-5 gap-1">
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
              title={`See how ${help.label} helps`}
              className="flex h-9 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-amber-300 bg-amber-50 text-[8px] font-semibold text-amber-700 transition hover:border-amber-400 hover:bg-amber-100 sm:text-[9px]"
            >
              <span className="relative flex items-center justify-center">
                <Icon className="h-3.5 w-3.5 opacity-50" />
                <Lock className="absolute -bottom-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-50" />
              </span>
              <span className="w-full truncate px-0.5 text-center">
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
            className={`flex h-11 flex-col items-center justify-center gap-0.5 rounded-lg border text-[8px] font-semibold transition sm:text-[9px] ${
              active
                ? isCancelledDraft
                  ? "border-info/20 bg-info-surface text-info"
                  : alreadyPaid
                    ? "border-success/20 bg-success-surface text-success"
                    : "border-primary/30 bg-primary/5 text-primary"
                : "border-border bg-card text-muted-foreground hover:border-primary/20"
            } ${stripLocked ? "disabled:opacity-35" : ""} disabled:cursor-not-allowed`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="w-full truncate px-0.5 text-center">
              {method.label}
            </span>
            {method.id === "membership" && membership
              ? inr(membership.remaining)
              : method.id === "wallet" && walletAvailable
                ? inr(walletBalance)
                : null}
          </button>
        );
      })}
    </div>
  );
}

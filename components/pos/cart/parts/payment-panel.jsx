"use client";

import {
  Maximize2,
  ReceiptText,
  RotateCcw,
  Split,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { inr, paymentLabel } from "@/components/pos/shared/pos-utils";
import PaymentMethodGrid from "./payment-method-grid";
import CashTender from "./cash-tender";
import UpiDetails from "./upi-details";

/* Choosing how to collect an unpaid bill. */
export default function PaymentPanel({
  cart,
  splitPayments,
  splitTotal,
  splitMismatch,
  chargeAmount,
  onOpenSplit,
  onClearSplit,
  onOpenInvoice,
  membershipFeatureEnabled,
  walletFeatureEnabled,
  membership,
  membershipAvailable,
  membershipCredit,
  membershipShort,
  membershipReason,
  membershipPart,
  membershipRest,
  restMethod,
  onRestMethodChange,
  walletInfo,
  walletShort,
  paymentMode,
  onPaymentModeChange,
  chargedMode,
  alreadyPaid,
  isTopUp,
  isCancelledDraft,
  cancelledTookMoney,
  membershipChoices,
  lockEdits,
  controlsDisabled,
  busy,
  charging,
  orderId,
  paymentScreenshot,
  setProofOpen,
  suggestions,
  exactCash,
  tender,
  onTenderChange,
  change,
  upi,
}) {
  /* How much of this bill is about to be collected over UPI. */
  let upiAmount = 0;
  if ((!alreadyPaid || isTopUp) && !isCancelledDraft) {
    if (splitPayments?.length > 0) {
      upiAmount = splitPayments
        .filter((payment) => payment.method === "upi")
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    } else if (paymentMode === "upi") {
      upiAmount = chargeAmount;
    } else if (paymentMode === "membership" && membershipPart > 0 && restMethod === "upi") {
      upiAmount = membershipRest;
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        {splitPayments?.length > 0 &&
        (!alreadyPaid || isTopUp) &&
        !isCancelledDraft ? (
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClearSplit}
              disabled={controlsDisabled}
              className="rounded-md border border-input bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear split
            </button>
          </div>
        ) : null}
      </div>

      {splitPayments?.length > 0 ? (
        <div className="rounded-xl border border-border bg-muted p-2">
          <div className="space-y-1">
            {splitPayments.map((payment, index) => (
              <div
                key={`${payment.method}-${index}`}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-medium text-muted-foreground">
                  {paymentLabel(payment.method)}
                </span>
                <span className="font-bold text-foreground">
                  {inr(payment.amount)}
                </span>
              </div>
            ))}
          </div>

          {(!alreadyPaid || isTopUp) && !isCancelledDraft ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-10 rounded-lg text-xs font-semibold"
                onClick={onOpenInvoice}
                disabled={
                  !cart.length || busy || charging || lockEdits
                }
                title="Open invoice preview (same as invoice page)"
              >
                <ReceiptText className="mr-1 h-3.5 w-3.5" />
                Invoice
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-10 rounded-lg text-xs font-semibold"
                onClick={onOpenSplit}
                disabled={
                  !cart.length || busy || charging || lockEdits
                }
                title="Edit split payments"
              >
                Edit split
              </Button>
            </>
          ) : null}

          {splitMismatch &&
          (!alreadyPaid || isTopUp) &&
          !isCancelledDraft ? (
            <p className="mt-1.5 rounded-lg bg-danger-surface px-2 py-1 text-xs font-medium text-danger">
              Split totals {inr(splitTotal)}. Update it to{" "}
              {inr(chargeAmount)}.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <PaymentMethodGrid
            membershipFeatureEnabled={membershipFeatureEnabled}
            walletFeatureEnabled={walletFeatureEnabled}
            membership={membership}
            membershipAvailable={membershipAvailable}
            walletInfo={walletInfo}
            paymentMode={paymentMode}
            onPaymentModeChange={onPaymentModeChange}
            chargedMode={chargedMode}
            alreadyPaid={alreadyPaid}
            isTopUp={isTopUp}
            isCancelledDraft={isCancelledDraft}
            lockEdits={lockEdits}
          />

          {cancelledTookMoney ? (
            <p className="flex items-center justify-center gap-1 rounded-lg bg-info-surface px-2 py-1.5 text-xs font-semibold text-info">
              <RotateCcw className="h-3 w-3" />
              Payment refunded - money went back
            </p>
          ) : isCancelledDraft ? (
            <p className="flex items-center justify-center gap-1 rounded-lg bg-muted px-2 py-1.5 text-xs font-semibold text-muted-foreground">
              <XCircle className="h-3 w-3" />
              Nothing to pay - no payment was taken
            </p>
          ) : null}

          {(chargedMode === "upi" || paymentScreenshot) &&
          orderId ? (
            <button
              type="button"
              onClick={() => setProofOpen(true)}
              className="flex w-full items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-2 text-left transition hover:bg-emerald-50"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <ReceiptText className="h-3.5 w-3.5" />
                UPI payment proof
              </span>

              <span className="flex items-center gap-1 text-xs font-bold text-emerald-700">
                {paymentScreenshot ? "View proof" : "Add proof"}
                <Maximize2 className="h-3 w-3" />
              </span>
            </button>
          ) : null}

          {membershipChoices}

          <CashTender
            paymentMode={paymentMode}
            isCancelledDraft={isCancelledDraft}
            suggestions={suggestions}
            exactCash={exactCash}
            tender={tender}
            onTenderChange={onTenderChange}
            change={change}
          />

          {paymentMode !== "membership" && membershipReason && (!alreadyPaid || isTopUp) ? (
            <p className="rounded-lg bg-muted px-2 py-1.5 text-xs font-medium text-muted-foreground">
              Membership unavailable: {membershipReason}.
            </p>
          ) : null}

          {paymentMode === "membership" && membershipShort ? (
            <p className="rounded-lg bg-danger-surface px-2 py-1.5 text-xs font-medium text-danger">
              {membershipReason || "The membership can't pay for anything on this bill"}. Choose
              another method.
            </p>
          ) : null}

          {paymentMode === "wallet" && walletShort ? (
            <p className="rounded-lg bg-danger-surface px-2 py-1.5 text-xs font-medium text-danger">
              Wallet balance is short by{" "}
              {inr(chargeAmount - Number(walletInfo?.balance || 0))}
              . Use split payment or another method.
            </p>
          ) : null}

          {paymentMode === "membership" && membership ? (
            <div className="rounded-lg border border-success/20 bg-success-surface px-2 py-1.5 text-xs text-success">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Membership</span>
                <span className="font-bold">
                  {inr(membershipCredit)} credit
                </span>
              </div>
              {membershipPart > 0 && membershipRest > 0 ? (
                <div className="mt-1.5 space-y-1.5 border-t border-success/20 pt-1.5 text-foreground">
                  <p>
                    Membership pays {inr(membershipPart)}. Collect {inr(membershipRest)} by:
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {["cash", "upi", "card"].map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => onRestMethodChange(method)}
                        aria-pressed={restMethod === method}
                        disabled={controlsDisabled}
                        className={`h-10 rounded-lg border text-xs font-semibold ${
                          restMethod === method
                            ? "border-primary/30 bg-primary/5 text-primary"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        {paymentLabel(method)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {paymentMode === "wallet" && walletInfo ? (
            <div className="rounded-lg border border-info/20 bg-info-surface px-2 py-1.5 text-xs text-info">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Wallet</span>
                <span className="font-bold">
                  {inr(walletInfo.balance || 0)} balance
                </span>
              </div>
              <div className="mt-0.5 text-xs">
                Points: {Number(walletInfo.points || 0)}
              </div>
            </div>
          ) : null}
        </>
      )}

      {upiAmount > 0 ? <UpiDetails upi={upi} amount={upiAmount} /> : null}

      {(!alreadyPaid || isTopUp) && !isCancelledDraft ? (
        <button
          type="button"
          onClick={onOpenSplit}
          disabled={controlsDisabled}
          className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-secondary py-3 text-xs font-semibold text-secondary-foreground transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Split className="h-3 w-3" />
          Split payment
        </button>
      ) : null}
    </>
  );
}

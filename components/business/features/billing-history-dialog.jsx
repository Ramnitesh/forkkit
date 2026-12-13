"use client";

import { ReceiptText, Loader2, Check, X, Clock3 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatDate, inr } from "./feature-utils";

export function BillingHistoryDialog({
  billingHistoryOpen,
  setBillingHistoryOpen,
  billingHistoryLoading,
  billingHistoryError,
  openBillingHistory,
  billingHistory,
}) {
  return (
    <Dialog open={billingHistoryOpen} onOpenChange={setBillingHistoryOpen}>
      <DialogContent className="max-h-[92vh] w-[calc(100%_-_1rem)] overflow-y-auto rounded-2xl border-slate-200 p-4 shadow-2xl sm:max-w-2xl sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <ReceiptText className="h-5 w-5 text-slate-700" />
            Billing history
          </DialogTitle>
          <DialogDescription>
            Your feature payment requests and their latest confirmation
            status.
          </DialogDescription>
        </DialogHeader>

        {billingHistoryLoading ? (
          <div className="flex min-h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="sr-only">Loading billing history</span>
          </div>
        ) : billingHistoryError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center">
            <p className="text-sm font-semibold text-red-800">
              Could not load billing history
            </p>
            <p className="mt-1 text-xs text-red-700">{billingHistoryError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={openBillingHistory}
            >
              Try again
            </Button>
          </div>
        ) : billingHistory.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed bg-slate-50 px-5 text-center">
            <ReceiptText className="h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-bold text-slate-800">
              No billing history yet
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
              Feature payment requests will appear here after you submit one.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {billingHistory.map((entry) => {
              const isApproved = entry.status === "approved";
              const isRejected = entry.status === "rejected";
              const StatusIcon = isApproved ? Check : isRejected ? X : Clock3;
              const statusLabel = isApproved
                ? "Payment confirmed"
                : isRejected
                  ? "Request declined"
                  : "Awaiting confirmation";
              const statusStyle = isApproved
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : isRejected
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-amber-200 bg-amber-50 text-amber-800";

              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {entry.featureLabels?.join(", ") || "Feature request"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Submitted {formatDate(entry.submittedAt)}
                        {entry.reviewedAt
                          ? ` · reviewed ${formatDate(entry.reviewedAt)}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-extrabold text-slate-950">
                        {inr(entry.amount)}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold ${statusStyle}`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {statusLabel}
                      </span>
                    </div>
                  </div>

                  {(entry.upiTransactionId ||
                    entry.couponCode ||
                    entry.rejectionReason) && (
                    <div className="mt-3 space-y-1.5 border-t pt-3 text-xs text-slate-600">
                      {entry.upiTransactionId && (
                        <p>
                          UTR:{" "}
                          <span className="font-mono font-medium text-slate-800">
                            {entry.upiTransactionId}
                          </span>
                        </p>
                      )}
                      {entry.couponCode && (
                        <p>
                          Coupon{" "}
                          <span className="font-mono font-medium text-slate-800">
                            {entry.couponCode}
                          </span>
                          {entry.discountAmount > 0
                            ? ` · saved ${inr(entry.discountAmount)}`
                            : ""}
                        </p>
                      )}
                      {entry.rejectionReason && (
                        <p className="text-rose-700">
                          Reason: {entry.rejectionReason}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

"use client";

/* Latest wallet adjustments. */

import { Card } from "@/components/ui/card";
import { date, inr } from "./format";
import { Empty } from "./membership-detail";

export function WalletHistory({
  detail,
}) {
  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Card className="border-border p-4 shadow-none sm:p-5">
        <h2 className="font-semibold text-foreground">Wallet history</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Latest account adjustments.
        </p>
        {detail.walletTransactions?.length ? (
          <div className="mt-3 divide-y border-t border-border">
            {detail.walletTransactions.map((txn, index) => (
              <div
                key={`${txn.createdAt || index}-${index}`}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {txn.reason || txn.type}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {date(txn.createdAt)}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-sm font-semibold ${txn.type === "credit" ? "text-success" : "text-danger"}`}
                >
                  {txn.type === "credit" ? "+" : "−"}
                  {inr(txn.amount)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No wallet activity yet." />
        )}
      </Card>
    </div>
  );
}

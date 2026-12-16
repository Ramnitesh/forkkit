"use client";

import { useCallback, useEffect, useState } from "react";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { AccountPager } from "./account-pager";
import { Wallet, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { inr } from "./format";

/* =========================================================
   WALLET TAB
========================================================= */

const TX_ICONS = { credit: "＋", debit: "－" };

export function WalletTab({ customer, slug }) {
  const { primary } = useTenantTheme();

  const onBrand = getReadableColor(primary);

  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [topups, setTopups] = useState([]);
  const [loading, setLoading] = useState(true);
  /* False when the store hasn't enabled the customerWallet feature
     (the route answers enabled:false) - mirrors the membership tab. */
  const [enabled, setEnabled] = useState(true);

  const [showTopup, setShowTopup] = useState(false);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupNote, setTopupNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { pageRows: txRows, pagination: txPagination } =
    useClientPagination(transactions, "", 8);

  const loadWallet = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    try {
      const res = await fetch("/api/customer/wallet", {
        headers: customerAuthHeaders(slug, stored.token),
      });

      const data = await res.json();

      if (res.ok) {
        setEnabled(data.enabled !== false);
        setWallet(data.wallet);
        setTransactions(data.transactions || []);
        setTopups(data.topupRequests || []);
      }
    } catch {
      /* keep prior state */
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const pendingRequest = topups.find((t) => t.status === "pending");

  const submitTopup = async () => {
    const amount = Number(topupAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    setSubmitting(true);

    try {
      const stored = getStoredCustomer(slug);

      const res = await fetch("/api/customer/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...customerAuthHeaders(slug, stored.token),
        },
        body: JSON.stringify({
          amount,
          note: topupNote.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to submit");

      toast.success("Top-up request sent to the store");

      setShowTopup(false);
      setTopupAmount("");
      setTopupNote("");

      loadWallet();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!enabled) {
    return (
      <Card className="p-8 text-center">
        <Wallet className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t offer wallet.
        </p>
      </Card>
    );
  }

  const balance = wallet?.balance ?? customer.walletBalance ?? 0;

  return (
    <div className="space-y-3">
      {/* BALANCE CARD */}
      {/*
        Muted text inside the card uses opacity rather than a fixed white
        tint: the card's foreground comes from getReadableColor, so it can be
        dark on a light brand and a hardcoded text-white/80 would vanish.
      */}
      <Card
        className="border-0 p-5"
        style={{
          background: primary,
          color: onBrand,
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wide opacity-80">
              Wallet balance
            </div>
            <div className="mt-1 text-3xl font-bold">{inr(balance)}</div>
          </div>
          <Wallet className="h-10 w-10 opacity-70" />
        </div>

        <div className="mt-4 flex items-center gap-4 border-t border-current/20 pt-4 opacity-95">
          <div>
            <div className="text-xs opacity-80">Loyalty points</div>
            <div className="text-lg font-bold">{wallet?.points ?? 0}</div>
            {wallet?.redeemEnabled && Number(wallet?.points) > 0 && (
              <div className="text-[10px] opacity-80">
                Worth {inr(Number(wallet.points) * Number(wallet.pointValue || 0))}
              </div>
            )}
          </div>
          <div className="h-8 w-px bg-current opacity-20" />
          <div>
            <div className="text-xs opacity-80">Lifetime spend</div>
            <div className="text-lg font-bold">
              {inr(wallet?.lifetimeSpend ?? 0)}
            </div>
          </div>
        </div>
      </Card>

      {wallet?.redeemEnabled && (
        <p className="text-xs text-muted-foreground">
          1 point = {inr(wallet.pointValue)}.
          {Number(wallet.minRedeemPoints) > 0 &&
            ` Redeem from ${wallet.minRedeemPoints} points.`}
          {Number(wallet.maxRedeemPercent) > 0 &&
            Number(wallet.maxRedeemPercent) < 100 &&
            ` Points can cover up to ${wallet.maxRedeemPercent}% of an order.`}
        </p>
      )}

      {/* TOP-UP */}
      {pendingRequest ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          ⏳ Top-up request for {inr(pendingRequest.amount)} is awaiting the
          store&apos;s confirmation.
        </div>
      ) : showTopup ? (
        <Card className="space-y-3 p-4">
          <div className="space-y-2">
            <Label htmlFor="topup-amount">Top-up amount</Label>
            <Input
              id="topup-amount"
              type="number"
              min="1"
              placeholder="500"
              value={topupAmount}
              onChange={(e) => setTopupAmount(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="topup-note">Note (optional)</Label>
            <Input
              id="topup-note"
              placeholder="e.g. paid via UPI"
              value={topupNote}
              onChange={(e) => setTopupNote(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => setShowTopup(false)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

              onClick={submitTopup}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Send request
            </Button>
          </div>
        </Card>
      ) : (
        <Button
          className="w-full border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

          onClick={() => setShowTopup(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          Request wallet top-up
        </Button>
      )}

      {/* LEDGER */}
      <Card className="p-4">
        <div className="mb-2 text-sm font-bold">Recent activity</div>

        {!transactions.length ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No transactions yet.
          </p>
        ) : (
          <div className="divide-y">
            {txRows.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    {tx.reason || (tx.type === "credit" ? "Credit" : "Debit")}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {tx.createdAt
                      ? new Date(tx.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : ""}
                  </div>
                </div>
                <div
                  className={`shrink-0 text-sm font-bold ${ tx.type === "credit" ? "text-green-600" : "text-red-600" }`}
                >
                  {TX_ICONS[tx.type] || ""}
                  {inr(tx.amount)}
                </div>
              </div>
            ))}
          </div>
        )}

        <AccountPager pagination={txPagination} itemLabel="transactions" />
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        Balance can be used at checkout once the store tops up your wallet.
      </p>
    </div>
  );
}

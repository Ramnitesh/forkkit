"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  Users,
  RefreshCcw,
  Loader2,
  Check,
  X,
  Crown,
  Search,
  Plus,
  Minus,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/ProfileCircle";
import { normalizePhone } from "@/lib/phone";
import { featureUpgradeHref } from "@/lib/feature-upgrade";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const TOPUP_STATUS_STYLES = {
  pending: "bg-yellow-100 text-yellow-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
};

/**
 * Customer Wallet & Loyalty management.
 *
 * Lives here rather than in `app/business/wallet/page.js` because the Feature
 * page embeds it: once the `customerWallet` feature is active, its Manage
 * panel renders this so activation and configuration live in one place. The
 * old route is kept as a thin wrapper so existing bookmarks still resolve.
 *
 * `embedded` drops the page-level header - the feature card already names the
 * feature, so repeating "Customer Wallet & Loyalty" inside it is noise. The
 * summary line and Refresh button are kept, since both are still useful there.
 */
export default function WalletPanel({ embedded = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");

  /* Adjust dialog */
  const [adjustCustomer, setAdjustCustomer] = useState(null);
  const [walletDelta, setWalletDelta] = useState("");
  const [pointsDelta, setPointsDelta] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  /* Loyalty settings */
  const [pointsRate, setPointsRate] = useState("1");
  const [pointValue, setPointValue] = useState("1");
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/wallet", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
      setPointsRate(String(payload.loyalty?.pointsRate ?? 1));
      setPointValue(String(payload.loyalty?.pointValue ?? 1));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (data && !data.hasWallet) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Wallet className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Customer Wallet</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Wallet, top-ups and loyalty points are available as an add-on feature.
        </p>
        <Link href={featureUpgradeHref("customerWallet")}>
          <Button className="mt-5 bg-primary text-primary-foreground">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const customers = (data?.customers || []).filter((c) => {
    if (!search.trim()) return true;

    const q = search.toLowerCase();

    return (
      String(c.name || "")
        .toLowerCase()
        .includes(q) || String(c.phone || "").includes(q)
    );
  });

  const pendingTopups = (data?.topupRequests || []).filter(
    (t) => t.status === "pending",
  );

  const historyTopups = (data?.topupRequests || []).filter(
    (t) => t.status !== "pending",
  );

  const reviewTopup = async (id, action) => {
    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/wallet/topup/${id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(
        action === "approve" ? "Wallet credited" : "Request rejected",
      );

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const submitAdjust = async () => {
    const wDelta = Number(walletDelta || 0);
    const pDelta = Number(pointsDelta || 0);

    if (!wDelta && !pDelta) {
      toast.error("Enter a wallet or points amount");
      return;
    }

    setAdjusting(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/wallet/adjust", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customerId: adjustCustomer.id,
          walletDelta: wDelta || undefined,
          pointsDelta: pDelta ? Math.trunc(pDelta) : undefined,
          reason: adjustReason.trim() || undefined,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Customer updated");
      setAdjustCustomer(null);
      setWalletDelta("");
      setPointsDelta("");
      setAdjustReason("");
      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdjusting(false);
    }
  };

  const saveLoyalty = async () => {
    setSavingLoyalty(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/wallet", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pointsRate: Number(pointsRate || 0),
          pointValue: Number(pointValue || 1),
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Loyalty settings saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingLoyalty(false);
    }
  };

  const totalBalance = (data?.customers || []).reduce(
    (sum, c) => sum + Number(c.walletBalance || 0),
    0,
  );

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 sm:px-4">
        <div>
          {embedded ? (
            <p className="text-[11px] text-muted-foreground sm:text-xs">
              {data?.customers?.length || 0} customers · {inr(totalBalance)}{" "}
              total wallet balance
            </p>
          ) : (
            <>
              <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                Customer Wallet &amp; Loyalty
              </h1>
              <p className="text-[11px] text-muted-foreground sm:text-xs">
                {data?.customers?.length || 0} customers · {inr(totalBalance)}{" "}
                total wallet balance
              </p>
            </>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          className="h-8 shrink-0 px-2.5 text-xs shadow-sm sm:px-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={load}
          aria-label="Refresh wallet data"
        >
          <RefreshCcw className="mr-1.5 h-3.5 w-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* PENDING TOP-UPS */}
      <Card className="p-5">
        <h2 className="mb-3 font-bold">Top-up requests</h2>

        {!pendingTopups.length ? (
          <p className="text-sm text-muted-foreground">
            No pending top-up requests.
          </p>
        ) : (
          <div className="space-y-2">
            {pendingTopups.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <div className="text-sm font-bold">
                    {t.customerName || "Customer"}{" "}
                    <span className="font-normal text-muted-foreground">
                      · {normalizePhone(t.customerPhone)}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {inr(t.amount)}
                    {t.note ? ` · ${t.note}` : ""}
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                    onClick={() => reviewTopup(t.id, "approve")}
                  >
                    <Check className="mr-1 h-3.5 w-3.5" />
                    Credit {inr(t.amount)}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reviewTopup(t.id, "reject")}
                  >
                    <X className="mr-1 h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {historyTopups.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
              {historyTopups.length} processed request
              {historyTopups.length !== 1 ? "s" : ""}
            </summary>
            <div className="mt-2 space-y-1.5">
              {historyTopups.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between text-xs text-muted-foreground"
                >
                  <span>
                    {t.customerName} · {inr(t.amount)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold ${ TOPUP_STATUS_STYLES[t.status] }`}
                  >
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </details>
        )}
      </Card>

      {/* LOYALTY SETTINGS */}
      <Card className="p-5">
        <h2 className="mb-1 font-bold">Loyalty points</h2>
        <p className="mb-4 text-xs text-muted-foreground">
          Customers earn points when their orders are marked completed. Points
          can be redeemed as a discount at checkout.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="points-rate">Points per ₹100 spent</Label>
            <Input
              id="points-rate"
              type="number"
              min="0"
              value={pointsRate}
              onChange={(e) => setPointsRate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              0 disables earning. Example: ₹1000 →{" "}
              {Math.floor((1000 / 100) * Number(pointsRate || 0))} points
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="point-value">1 point = ₹</Label>
            <Input
              id="point-value"
              type="number"
              min="0"
              step="0.25"
              value={pointValue}
              onChange={(e) => setPointValue(e.target.value)}
            />
          </div>
        </div>

        <Button
          className="mt-4 bg-primary text-primary-foreground"
          onClick={saveLoyalty}
          disabled={savingLoyalty}
        >
          {savingLoyalty && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save settings
        </Button>
      </Card>

      {/* CUSTOMERS */}
      <Card className="overflow-hidden p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:mb-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 font-bold">
            <Users className="h-4 w-4" />
            Customers
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search name or phone"
              className="h-9 border-slate-200 bg-slate-50 pl-10 text-sm placeholder:text-slate-500"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {!customers.length ? (
          <p className="text-sm text-muted-foreground">
            No customers yet. They appear here after logging in from your
            storefront.
          </p>
        ) : (
          <div className="divide-y">
            {customers.map((c) => (
              <div
                key={c.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3.5 first:pt-1 sm:flex sm:flex-wrap sm:justify-between sm:gap-2 sm:py-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <ProfileCircle
                    name={c.name}
                    phone={c.phone}
                    className="h-9 w-9 text-xs"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold leading-5">
                      {c.name || "Unnamed"}{" "}
                      {c.tierName && (
                        <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          <Crown className="h-3 w-3" />
                          {c.tierName}
                        </span>
                      )}
                    </div>
                    <div className="text-xs leading-5 text-muted-foreground sm:hidden">
                      {normalizePhone(c.phone)}
                    </div>
                    <div className="text-xs leading-5 text-slate-400 sm:hidden">
                      {c.points || 0} points · {inr(c.lifetimeSpend)} lifetime
                    </div>
                    <div className="hidden text-xs text-muted-foreground sm:block">
                      {normalizePhone(c.phone)} · {c.points} points ·{" "}
                      {inr(c.lifetimeSpend)} lifetime
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="min-w-[54px] text-right">
                    <div className="text-sm font-bold">
                      {inr(c.walletBalance)}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      wallet
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 px-3 text-sm font-medium border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    onClick={() => setAdjustCustomer(c)}
                  >
                    Adjust
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ADJUST DIALOG */}
      {adjustCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setAdjustCustomer(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <ProfileCircle
                name={adjustCustomer.name}
                phone={adjustCustomer.phone}
                className="h-9 w-9 text-xs"
              />
              <div>
                <h3 className="font-bold">
                  Adjust - {adjustCustomer.name || adjustCustomer.phone}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Current balance {inr(adjustCustomer.walletBalance)} ·{" "}
                  {adjustCustomer.points} points
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="wallet-delta">
                  Wallet ₹ (+ credit / − debit)
                </Label>
                <div className="flex items-center gap-2">
                  <Button
                    size="icon"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setWalletDelta((v) => String(-Math.abs(Number(v || 1))))
                    }
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <Input
                    id="wallet-delta"
                    type="number"
                    placeholder="e.g. 500 or -100"
                    value={walletDelta}
                    onChange={(e) => setWalletDelta(e.target.value)}
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setWalletDelta((v) => String(Math.abs(Number(v || 1))))
                    }
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="points-delta">Points (+ / −)</Label>
                <Input
                  id="points-delta"
                  type="number"
                  placeholder="e.g. 50 or -10"
                  value={pointsDelta}
                  onChange={(e) => setPointsDelta(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="adjust-reason">Reason (optional)</Label>
                <Input
                  id="adjust-reason"
                  placeholder="e.g. cash top-up at counter"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                onClick={() => setAdjustCustomer(null)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1 bg-primary text-primary-foreground"
                onClick={submitAdjust}
                disabled={adjusting}
              >
                {adjusting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Apply
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Crown, ReceiptText, Users, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import ListSkeleton from "@/components/common/list-skeleton";
import StatusBadge from "@/components/common/status-badge";
import { AdjustWalletModal } from "./adjust-wallet-modal";
import { PickCustomerModal } from "./pick-customer-modal";
import useHeaderRefresh from "@/components/business/header/use-header-refresh";
import useAddWalletHeaderAction from "./use-add-wallet-header-action";
import { WalletCustomers } from "./wallet-customers";
import { WalletLoyalty } from "./wallet-loyalty";
import { WalletStats } from "./wallet-stats";
import { WalletTopups } from "./wallet-topups";
import { WalletTransactions } from "./wallet-transactions";
import { authHeaders } from "./wallet-format";

/**
 * Customer Wallet & Loyalty management.
 *
 * Lives here rather than in `app/business/wallet/page.js` because the Feature
 * page embeds it: once the `customerWallet` feature is active, its Manage
 * panel renders this so activation and configuration live in one place. The
 * old route is kept as a thin wrapper so existing bookmarks still resolve.
 *
 * `embedded` drops the page-level title - the feature card already names the
 * feature. The Refresh button stays, since it is still useful there.
 */
export default function WalletPanel({ embedded = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("customers");
  const [adjustCustomer, setAdjustCustomer] = useState(null);
  const [picking, setPicking] = useState(false);

  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [transactionsError, setTransactionsError] = useState("");

  const loadTransactions = useCallback(async () => {
    try {
      const res = await fetch("/api/business/wallet/transactions", { headers: authHeaders() });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load transactions");

      setTransactions(payload.transactions || []);
      setTransactionsError("");
    } catch (error) {
      setTransactionsError(error.message);
    } finally {
      setTransactionsLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/business/wallet", { headers: authHeaders() });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(() => Promise.all([load(), loadTransactions()]), [load, loadTransactions]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const reviewTopup = async (id, action) => {
    try {
      const res = await fetch(`/api/business/wallet/topup/${id}`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ action }),
      });
      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(action === "approve" ? "Wallet credited" : "Request rejected");
      refresh();
    } catch (error) {
      toast.error(error.message);
    }
  };

  /* Only on the page itself (the feature page embeds this panel) and only once the store has a wallet. */
  useHeaderRefresh(refresh, !embedded);
  useAddWalletHeaderAction(!embedded && Boolean(data?.hasWallet), () => setPicking(true));

  if (loading) return <ListSkeleton />;

  if (data && !data.hasWallet) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Wallet className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Customer Wallet</h2>
        <p className="mt-2 text-sm text-muted-foreground">Wallet, top-ups and loyalty points are available as an add-on feature.</p>
        <Link href={featureUpgradeHref("customerWallet")}>
          <Button className="mt-5">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const customers = data?.customers || [];
  const topups = data?.topupRequests || [];
  const pendingCount = topups.filter((t) => t.status === "pending").length;
  const trigger = "shrink-0 gap-1.5 text-xs sm:text-sm";

  return (
    <div className="space-y-4">
      <WalletStats customers={customers} topups={topups} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Wallet sections" className="flex h-auto w-full justify-start overflow-x-auto sm:inline-flex sm:w-auto">
          <TabsTrigger value="customers" className={trigger}>
            <Users className="h-4 w-4" />
            Customers
          </TabsTrigger>
          <TabsTrigger value="transactions" className={trigger}>
            <ReceiptText className="h-4 w-4" />
            Transactions
          </TabsTrigger>
          <TabsTrigger value="topups" className={trigger}>
            <Wallet className="h-4 w-4" />
            Top-ups
            {pendingCount > 0 && (
              <StatusBadge tone="warning" className="px-1.5 py-0 text-[10px]">
                {pendingCount}
              </StatusBadge>
            )}
          </TabsTrigger>
          <TabsTrigger value="loyalty" className={trigger}>
            <Coins className="h-4 w-4" />
            Loyalty
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customers" className="mt-3">
          <WalletCustomers customers={customers} onAdjust={setAdjustCustomer} />
        </TabsContent>
        <TabsContent value="transactions" className="mt-3">
          <WalletTransactions transactions={transactions} loading={transactionsLoading} error={transactionsError} />
        </TabsContent>
        <TabsContent value="topups" className="mt-3">
          <WalletTopups requests={topups} onReview={reviewTopup} />
        </TabsContent>
        <TabsContent value="loyalty" className="mt-3">
          <WalletLoyalty loyalty={data?.loyalty} />
        </TabsContent>
      </Tabs>

      {picking && (
        <PickCustomerModal
          loaded={customers}
          onClose={() => setPicking(false)}
          onPick={(customer) => {
            setPicking(false);
            setAdjustCustomer(customer);
          }}
        />
      )}

      {adjustCustomer && (
        <AdjustWalletModal
          customer={adjustCustomer}
          onClose={() => setAdjustCustomer(null)}
          onDone={() => {
            setAdjustCustomer(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

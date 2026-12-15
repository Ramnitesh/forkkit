"use client";

/* The wallet totals, shown above every tab. */

import { Clock3, Coins, Users, Wallet } from "lucide-react";
import StatCard from "@/components/common/stat-card";
import { inr } from "./wallet-format";

export function WalletStats({ customers, topups }) {
  const totalBalance = customers.reduce((sum, c) => sum + Number(c.walletBalance || 0), 0);
  const activeWallets = customers.filter((c) => Number(c.walletBalance || 0) > 0).length;
  const totalPoints = customers.reduce((sum, c) => sum + Number(c.points || 0), 0);
  const pending = topups.filter((t) => t.status === "pending");
  const pendingAmount = pending.reduce((sum, t) => sum + Number(t.amount || 0), 0);

  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <StatCard icon={Wallet} label="Total wallet balance" value={inr(totalBalance)} />
      <StatCard icon={Users} label="Active wallets" value={activeWallets} />
      <StatCard icon={Clock3} label={`Pending top-ups (${pending.length})`} value={inr(pendingAmount)} />
      <StatCard icon={Coins} label="Outstanding points" value={totalPoints.toLocaleString("en-IN")} />
    </div>
  );
}

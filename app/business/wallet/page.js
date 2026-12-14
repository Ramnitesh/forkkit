"use client";

/*
 * Wallet & Loyalty is configured on the Feature page now - the `customerWallet`
 * feature's Manage panel renders WalletPanel. This route is kept as a
 * thin wrapper so existing bookmarks and shared links keep working.
 */

import WalletPanel from "@/components/business/wallet/WalletPanel";

export default function BusinessWalletPage() {
  return <WalletPanel />;
}
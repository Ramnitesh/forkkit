import {
  ClipboardList,
  IndianRupee,
  RotateCcw,
  CalendarClock,
  Clock,
  Boxes,
  Wallet,
} from "lucide-react";
import { inr } from "@/components/business/dashboard/format";

export function getAttentionItems({
  overview,
  canViewOrders,
  canViewInventory,
  canViewWallet,
  returnsEnabled,
  showOpenOrders,
  inventoryAlertCount,
  labels,
}) {
  return [
    {
      key: "open",
      show: canViewOrders && overview.openOrders > 0,
      icon: ClipboardList,
      label: labels.openRecords,
      count: overview.openOrders,
      hint: "Still need action",
      href: "/business/orders",
    },
    {
      key: "today",
      show: canViewOrders && overview.ordersToday > 0,
      icon: Clock,
      label: "Today's orders",
      count: overview.ordersToday,
      hint: "Review today's queue",
      href: "/business/orders",
    },
    {
      key: "unpaid",
      show: canViewOrders && overview.unpaidOrders > 0,
      icon: IndianRupee,
      label: "Payment pending",
      count: overview.unpaidOrders,
      hint:
        overview.unpaidAmount > 0
          ? `${inr(overview.unpaidAmount)} to collect`
          : "Unpaid or partly paid",
      href: "/business/orders?pay=unpaid",
    },
    {
      key: "upcoming",
      show: canViewOrders && !showOpenOrders && overview.upcomingBookings > 0,
      icon: CalendarClock,
      label: labels.upcoming,
      count: overview.upcomingBookings,
      hint: "Not completed • Review schedule",
      href: "/business/orders?type=booking",
    },
    {
      key: "stock",
      show: canViewInventory && inventoryAlertCount > 0,
      icon: Boxes,
      label: "Stock alerts",
      count: inventoryAlertCount,
      hint: "Low stock or expiring",
      href: "/business/inventory",
    },
    {
      key: "returns",
      show: canViewOrders && returnsEnabled && overview.openReturns > 0,
      icon: RotateCcw,
      label: "Return requests",
      count: overview.openReturns,
      hint: "Waiting for your reply",
      href: "/business/returns",
    },
    {
      key: "topups",
      show: canViewWallet && overview.pendingTopups > 0,
      icon: Wallet,
      label: "Wallet top-ups",
      count: overview.pendingTopups,
      hint: "Approve or reject",
      href: "/business/wallet",
    },
  ].filter((item) => item.show);
}

import {
  Activity,
  Armchair,
  Boxes,
  Building2,
  ClipboardList,
  Contact,
  Crown,
  FolderTree,
  Gift,
  Headset,
  LayoutDashboard,
  Megaphone,
  Package,
  ReceiptText,
  RotateCcw,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

const PAGE_ITEMS = [
  { match: /^\/business\/?$/, name: "Dashboard", icon: LayoutDashboard },
  { match: /^\/business\/categories/, name: "Categories", icon: FolderTree },
  {
    match: /^\/business\/products/,
    name: "Products",
    service: "Services",
    icon: Package,
  },
  {
    match: /^\/business\/orders/,
    name: "Orders",
    service: "Appointments",
    icon: ClipboardList,
  },
  { match: /^\/business\/returns/, name: "Returns", icon: RotateCcw },
  { match: /^\/business\/resources/, name: "Resources", icon: Armchair },
  { match: /^\/business\/inventory/, name: "Inventory", icon: Boxes },
  { match: /^\/business\/outlets/, name: "Outlets", icon: Building2 },
  { match: /^\/business\/customers\/[^/]+$/, name: "Customer", icon: Contact },
  { match: /^\/business\/customers/, name: "Customers", icon: Contact },
  { match: /^\/business\/activity/, name: "Activity", icon: Activity },
  { match: /^\/business\/wallet/, name: "Wallet", icon: Wallet },
  { match: /^\/business\/membership/, name: "Membership", icon: Crown },
  { match: /^\/business\/coupons/, name: "Referral Rewards", icon: Gift },
  { match: /^\/business\/invoices/, name: "Invoices", icon: ReceiptText },
  { match: /^\/business\/marketing/, name: "Marketing", icon: Megaphone },
  { match: /^\/business\/team/, name: "Team & Staff", icon: Users },
  { match: /^\/business\/settings/, name: "Settings", icon: Settings },
  { match: /^\/business\/features/, name: "Features", icon: Sparkles },
  {
    match: /^\/business\/customer-support/,
    name: "Help & Support",
    icon: Headset,
  },
  { match: /^\/business\/subscription/, name: "Subscription", icon: Sparkles },
];

export function getBusinessPageMeta(pathname) {
  return PAGE_ITEMS.find(({ match }) => match.test(pathname)) || PAGE_ITEMS[0];
}

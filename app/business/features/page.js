"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  Loader2,
  UserRound,
  Contact,
  Wallet,
  Crown,
  ReceiptText,
  Armchair,
  Users,
  Boxes,
  Barcode,
  Building2,
  Gift,
  Check,
  Settings2,
  BadgeIndianRupee,
  X,
  Clock3,
  CalendarClock,
  Info,
  ArrowRight,
  Lightbulb,
  Palette,
  Package,
  Layers,
  Search,
  Heart,
  ShoppingBag,
  MapPin,
  Store,
  Star,
  UserPlus,
  MessageCircle,
  ShieldCheck,
  Compass,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/use-confirm";
import {
  goBackWithinPage,
  pushBackLayer,
  replaceTopBackLayer,
} from "@/lib/navigation";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { FEATURES } from "@/lib/modules";
import { useTenantStore } from "@/lib/tenant-store";
import {
  getBusinessTypeLabel,
  getRecommendedFeatures,
} from "@/lib/industry-setup";
import { getTemplateLabel } from "@/lib/templates";
import {
  consumeUpgradeParams,
  FEATURE_DETAILS_PARAM,
  FEATURE_UPGRADE_CHECKOUT_PARAM,
  FEATURE_UPGRADE_KEYS_PARAM,
  FEATURE_UPGRADE_PATH,
  resolveUpgradeFeatureKeys,
} from "@/lib/feature-upgrade";

import { trackBusinessEvent } from "@/lib/client-track";

import WalletPanel from "@/components/business/WalletPanel";
import MembershipPanel from "@/components/business/MembershipPanel";
import CouponPanel from "@/components/business/CouponPanel";
import FeatureCheckout from "@/components/business/FeatureCheckout";

const CHECKOUT_FEATURES_PARAM = "checkoutFeatures";

const ICONS = {
  UserRound,
  Contact,
  Wallet,
  Crown,
  ReceiptText,
  Armchair,
  Users,
  Boxes,
  Barcode,
  Building2,
  Gift,
  Palette,
  Package,
  Layers,
  CalendarClock,
  Check,
  Clock3,
  Search,
};

const FEATURE_GUIDES = {
  premiumStorefront: {
    bestFor:
      "Choose this when your current storefront feels too basic or you want shoppers to browse and save products in a more polished shop.",
    helps:
      "Give your online shop more presentation options so products are easier to explore and customers can save items they may want later.",
    example:
      "For example, a clothing shop can use an industry-style layout and let shoppers save outfits to their wishlist.",
    includes: [
      "Premium storefront layouts and industry templates",
      "Wishlist tools for shoppers",
      "Premium SEO presentation",
    ],
  },
  catalog250: {
    bestFor:
      "Choose this if you sell products online and need more than a basic catalog, but expect to stay within 250 products.",
    helps:
      "Organize products into categories and show customers photos before they decide what to buy.",
    example:
      "For example, a small boutique with a few collections can list its products and add up to 5 photos to each one.",
    includes: [
      "Up to 250 products",
      "Unlimited categories",
      "Up to 5 photos per product",
    ],
  },
  unlimitedCatalog: {
    bestFor:
      "Choose this if your catalog is already large, or keeps growing beyond 250 products.",
    helps:
      "List products without the 250-product cap, so you do not have to leave items out as your catalog expands.",
    example:
      "For example, a retailer with many brands, variants, or seasonal products can keep them in one catalog.",
    includes: [
      "Unlimited products and categories",
      "Up to 5 photos per product",
    ],
  },
  customerLogin: {
    bestFor:
      "This is included for every business; customers can sign in to your storefront using an OTP.",
    helps:
      "Lets customers verify their identity with a one-time password when they log in.",
    example:
      "A returning customer can sign in to your storefront with their phone and OTP.",
    includes: [
      "Customer sign-in using a one-time password (OTP)",
      "Included at no extra cost",
      "No purchase or renewal required",
    ],
  },
  customers: {
    bestFor:
      "Choose this when you want a customer list instead of having customer details scattered across orders and bookings.",
    helps:
      "Keep customers who order or book together in a directory, where you can find their details again.",
    example:
      "When a customer places an order or makes a booking, their details are captured in your customer directory.",
    includes: [
      "A customer directory",
      "Automatic capture of customers who order or book",
    ],
  },
  customerWallet: {
    bestFor:
      "Choose this if you want to let customers add money to a wallet or reward them with loyalty points.",
    helps:
      "Give customers a wallet balance and a way to earn loyalty points through your business.",
    example:
      "A regular customer can top up their wallet or collect points according to your loyalty setup.",
    includes: ["Customer wallet balances and top-ups", "Loyalty points"],
  },
  membership: {
    bestFor:
      "Choose this if you want repeat customers to pay for a membership in exchange for member discounts.",
    helps:
      "Create paid membership plans and offer members discounts on eligible orders, services, or bookings.",
    example:
      "A salon could offer members a paid plan that gives them discounts on services.",
    includes: [
      "Paid membership plans",
      "Discounts on orders, services, and bookings",
    ],
  },
  invoices: {
    bestFor:
      "Choose this if customers need a clear invoice for their purchases and you want to send it without preparing each one manually.",
    helps:
      "Create invoices for sales and deliver them to customers through WhatsApp or email.",
    example:
      "After a sale, send the customer their invoice by WhatsApp or email as a purchase record.",
    includes: [
      "Automatic invoice creation",
      "Invoice delivery by WhatsApp or email",
    ],
  },
  bookings: {
    bestFor:
      "Choose this if customers need to reserve a time, table, room, or appointment rather than simply place an order.",
    helps:
      "Manage bookable assets (tables, rooms, beds, seats) and let customers reserve them, pick time slots and book appointments from your storefront.",
    example:
      "A hotel maintains rooms as resources and a guest books one online; a salon customer picks an appointment slot.",
    includes: [
      "Manage bookable assets such as tables, rooms, beds, seats, and parking",
      "Customer reservations, time slots, and appointments",
      "Resource availability tied to the booking schedule",
    ],
  },
  teams: {
    bestFor:
      "Choose this when multiple employees help run the business and you need to manage their access, shifts, or assignments.",
    helps:
      "Give staff logins and organize roles, attendance, shifts, and work assignments.",
    example:
      "A manager can assign work to staff and keep track of who is scheduled for a shift.",
    includes: [
      "Staff logins and roles",
      "Shift and attendance tracking",
      "Staff assignments",
    ],
  },
  inventory: {
    bestFor:
      "Choose this if you sell physical products and need to know what is in stock or getting close to expiry.",
    helps:
      "Track stock levels and get low-stock alerts, with expiry tracking for relevant products.",
    example:
      "A shop can check which items are running low before accepting more orders for them.",
    includes: ["Stock-level tracking", "Low-stock alerts", "Expiry tracking"],
  },
  productBarcode: {
    bestFor:
      "Choose this if your team identifies products by scanning labels or needs to print product barcode labels.",
    helps:
      "Create and search product barcodes, scan items, and print labels for your products. Scan with your phone camera or any barcode scanner — no additional machine required.",
    example:
      "A staff member can scan a labeled product instead of searching for it by name.",
    includes: [
      "Create, edit, view, and search product barcodes",
      "Scan items",
      "Print barcode labels",
    ],
  },
  multiOutlet: {
    bestFor:
      "Choose this when your business operates from multiple branches and you want them under one business account.",
    helps:
      "Manage multiple outlets as locations belonging to the same business.",
    example:
      "A business with separate city branches can add more than one outlet instead of treating each as a different business.",
    includes: ["Multiple outlets managed under one business"],
  },
  coupons: {
    bestFor:
      "Choose this if you want existing customers to refer friends and reward them when a referral becomes a completed order or booking.",
    helps:
      "Run customer referral rewards that credit the referring customer’s wallet after the referred customer completes an order or booking.",
    example:
      "A customer shares your business with a friend; after the friend completes an order or booking, the referrer earns wallet credit.",
    includes: [
      "Customer referral rewards",
      "Wallet credits when a referred customer completes an order or booking",
    ],
  },
};

// Solution-led merchandising: lead with the merchant outcome, while retaining
// the actual feature name so existing customers can still recognize the tool.
const FEATURE_MESSAGING = {
  premiumStorefront: {
    title: "Turn Your Storefront into a Shop Customers Love",
    benefit:
      "Create a polished shopping experience that helps customers discover, save and come back to your products.",
  },
  catalog250: {
    title: "Showcase Up to 250 Products Online",
    benefit:
      "Bring your products, categories and photos together in one easy-to-browse online catalog.",
  },
  unlimitedCatalog: {
    title: "Grow Your Catalog Without Limits",
    benefit:
      "Add your full range of products without worrying about hitting a catalog limit.",
  },
  customerLogin: {
    title: "Make It Easy for Customers to Sign In",
    benefit:
      "Let returning shoppers securely access your storefront with a one-time password.",
  },
  customers: {
    title: "Keep Every Customer Relationship in One Place",
    benefit:
      "Build a searchable customer directory from the people who order and book with you.",
  },
  customerWallet: {
    title: "Bring Customers Back with Loyalty Rewards",
    benefit:
      "Encourage repeat business with wallet top-ups, balances and loyalty points.",
  },
  membership: {
    title: "Turn Regulars into Paying Members",
    benefit:
      "Create membership plans and give members special discounts on eligible purchases and bookings.",
  },
  invoices: {
    title: "Send a Professional Invoice After Every Sale",
    benefit:
      "Create clear sales invoices and share them with customers through WhatsApp or email.",
  },
  bookings: {
    title: "Manage Appointments Without Phone Calls",
    benefit:
      "Let customers reserve rooms, tables, resources or appointment slots directly from your storefront.",
  },
  teams: {
    title: "Manage Your Entire Staff from One Place",
    benefit:
      "Organize staff access, roles, shifts, attendance and work assignments in one workspace.",
  },
  inventory: {
    title: "Never Run Out of Stock Unexpectedly",
    benefit:
      "Track stock levels, spot low-stock items and keep an eye on product expiry dates.",
  },
  productBarcode: {
    title: "Speed Up Checkout with Product Scanning",
    benefit:
      "Create and print barcode labels, then scan products to find them quickly.",
  },
  multiOutlet: {
    title: "Run All Your Branches from One Account",
    benefit:
      "Keep multiple business locations connected under one business account.",
  },
  coupons: {
    title: "Turn Happy Customers into Referrals",
    benefit:
      "Reward customers with wallet credit when friends they refer complete an order or booking.",
  },
};

function getFeatureMessaging(feature) {
  return (
    FEATURE_MESSAGING[feature.key] || {
      title: `Make ${feature.label} Work Harder for Your Business`,
      benefit: feature.description,
    }
  );
}

const FEATURE_PREVIEWS = {
  premiumStorefront: {
    section: "Your online shop",
    title: "A storefront customers love to browse",
    stats: [
      ["12", "Collections"],
      ["48", "Products"],
      ["126", "Saved items"],
    ],
    rows: [
      ["Summer collection", "Featured storefront layout", "Explore", "Palette"],
      ["Handcrafted tote", "Saved to a shopper's wishlist", "Saved", "Gift"],
      [
        "New season styles",
        "Products ready to discover",
        "View shop",
        "Package",
      ],
    ],
  },
  catalog250: {
    section: "Product catalog",
    title: "Your products, neatly organized",
    stats: [
      ["84", "Products"],
      ["8", "Categories"],
      ["5", "Photos / item"],
    ],
    rows: [
      [
        "Linen summer shirt",
        "Clothing · 4 product photos",
        "₹1,299",
        "Package",
      ],
      ["Everyday tote bag", "Accessories · In stock", "₹799", "Gift"],
      [
        "New arrivals",
        "A collection customers can explore",
        "12 items",
        "Layers",
      ],
    ],
  },
  unlimitedCatalog: {
    section: "Product catalog",
    title: "Room to grow your catalog",
    stats: [
      ["Unlimited", "Products"],
      ["Unlimited", "Categories"],
      ["5", "Photos / item"],
    ],
    rows: [
      [
        "Linen summer shirt",
        "Clothing · 4 product photos",
        "₹1,299",
        "Package",
      ],
      ["Everyday tote bag", "Accessories · In stock", "₹799", "Gift"],
      [
        "New arrivals",
        "No product cap as your shop grows",
        "View all",
        "Layers",
      ],
    ],
  },
  customerLogin: {
    section: "Customer sign-in",
    title: "Quick, secure customer access",
    stats: [
      ["01", "Enter phone"],
      ["02", "Verify OTP"],
      ["03", "Signed in"],
    ],
    rows: [
      [
        "Phone number",
        "Customer enters their mobile number",
        "+91 ••••• ••210",
        "Contact",
      ],
      [
        "One-time password",
        "A short code verifies their identity",
        "● ● ● ●",
        "Check",
      ],
      [
        "Welcome back!",
        "Continue to your storefront",
        "Secure login",
        "UserRound",
      ],
    ],
  },
  customers: {
    section: "Customer directory",
    title: "Know the people behind each order",
    stats: [
      ["128", "Customers"],
      ["42", "Returning"],
      ["16", "New this month"],
    ],
    rows: [
      ["Customer 01", "Placed an order · Today", "Returning", "UserRound"],
      [
        "Customer 02",
        "Booked an appointment · Yesterday",
        "New",
        "CalendarClock",
      ],
      ["Customer 03", "Last order · 3 days ago", "View profile", "Contact"],
    ],
  },
  customerWallet: {
    section: "Customer wallet",
    title: "Give regulars a reason to return",
    stats: [
      ["₹12,450", "Wallet balance"],
      ["860", "Points earned"],
      ["24", "Recent rewards"],
    ],
    rows: [
      ["Wallet top-up", "Added by customer", "+₹500", "Wallet"],
      ["Loyalty reward", "Points earned on a purchase", "+25 points", "Gift"],
      [
        "Ready to redeem",
        "Use balance with your business",
        "₹120 available",
        "Check",
      ],
    ],
  },
  membership: {
    section: "Membership plans",
    title: "Turn repeat visits into memberships",
    stats: [
      ["Gold", "Popular plan"],
      ["10%", "Member discount"],
      ["46", "Active members"],
    ],
    rows: [
      [
        "Gold membership",
        "Paid plan · Renews monthly",
        "₹499 / month",
        "Crown",
      ],
      ["Member benefit", "Discount on eligible services", "10% off", "Gift"],
      ["Member pricing", "Applied to eligible purchases", "Active", "Check"],
    ],
  },
  invoices: {
    section: "Sales & invoices",
    title: "A clear receipt after every sale",
    stats: [
      ["128", "Invoices"],
      ["₹84,250", "Total billed"],
      ["WhatsApp", "Easy sharing"],
    ],
    rows: [
      [
        "INV-DEMO-001",
        "Customer 01 · Order completed",
        "₹2,098",
        "ReceiptText",
      ],
      ["Invoice shared", "Sent by WhatsApp or email", "Delivered", "Check"],
      [
        "Saved in sales",
        "Open the record whenever needed",
        "View invoice",
        "Wallet",
      ],
    ],
  },
  bookings: {
    section: "Bookings, appointments & resources",
    title: "Let customers book a convenient time and space",
    stats: [
      ["12", "Today's bookings"],
      ["8", "Bookable resources"],
      ["5", "Open slots"],
    ],
    rows: [
      ["Table for two", "Today · 7:30 PM", "Confirm", "Armchair"],
      [
        "Haircut appointment",
        "Tomorrow · 11:00 AM",
        "Requested",
        "CalendarClock",
      ],
      ["Room 04", "Guest stay · 12–14 Nov", "Booked", "Building2"],
    ],
  },
  teams: {
    section: "Team workspace",
    title: "Keep your staff and shifts in sync",
    stats: [
      ["8", "Team members"],
      ["5", "On shift"],
      ["12", "Tasks today"],
    ],
    rows: [
      ["Team member 01", "Store manager · On shift", "On duty", "UserRound"],
      [
        "Team member 02",
        "Sales associate · Shift starts 2 PM",
        "Scheduled",
        "Clock3",
      ],
      [
        "Restock front display",
        "Assigned to Team member 01",
        "In progress",
        "Check",
      ],
    ],
  },
  inventory: {
    section: "Inventory overview",
    title: "Know what is in stock before it runs out",
    stats: [
      ["248", "Items in stock"],
      ["6", "Low-stock alerts"],
      ["2", "Expiry watch"],
    ],
    rows: [
      ["Linen summer shirt", "Current stock", "18 units", "Package"],
      ["Herbal face wash", "Below your stock threshold", "Low stock", "Boxes"],
      ["Organic almond milk", "Best before · 18 Nov", "Check date", "Clock3"],
    ],
  },
  productBarcode: {
    section: "Product barcodes",
    title: "Find the right product with a scan",
    stats: [
      ["Create", "Print a label"],
      ["Scan", "At the counter"],
      ["Find", "Product details"],
    ],
    rows: [
      [
        "Linen summer shirt",
        "Barcode label ready to print",
        "Print label",
        "Barcode",
      ],
      [
        "Scan at counter",
        "Search inventory by barcode",
        "Item found",
        "Search",
      ],
      [
        "Product details",
        "Name, price, and stock at a glance",
        "18 units",
        "Package",
      ],
    ],
  },
  multiOutlet: {
    section: "Business locations",
    title: "See all your branches in one place",
    stats: [
      ["3", "Outlets"],
      ["2", "Open now"],
      ["1", "Business account"],
    ],
    rows: [
      ["Central Outlet", "Main branch · New Delhi", "Open", "Building2"],
      ["South Outlet", "Second branch · New Delhi", "Open", "Building2"],
      ["Jaipur Outlet", "Third branch · Jaipur", "Manage outlet", "Building2"],
    ],
  },
  coupons: {
    section: "Referral rewards",
    title: "Reward customers for spreading the word",
    stats: [
      ["Share", "Referral link"],
      ["Order", "Friend completes"],
      ["Reward", "Wallet credit"],
    ],
    rows: [
      [
        "Customer 01 shares your shop",
        "Referral link sent to a friend",
        "Shared",
        "Gift",
      ],
      [
        "Friend places an order",
        "Completed order · ₹1,200",
        "Verified",
        "ReceiptText",
      ],
      [
        "Reward added to wallet",
        "Credit goes to the referring customer",
        "+₹100",
        "Wallet",
      ],
    ],
  },
};

/*
 * Features most businesses add first, whatever their industry. These are the
 * "Recommended for you" picks on the Discover tab. The tenant's own industry
 * recommendations (lib/industry-setup.js `recommendedFeatures`) are shown in a
 * separate section and take precedence, so a feature never appears twice.
 */
const POPULAR_FEATURE_KEYS = [
  "customers",
  "invoices",
  "inventory",
  "bookings",
  "premiumStorefront",
  "catalog250",
];

const FEATURE_CATEGORIES = [
  {
    key: "all",
    label: "All features",
    description: "Browse the complete set of tools.",
    featureKeys: null,
  },
  {
    key: "storefront",
    label: "Storefront & catalog",
    description: "Improve your online shop and manage what you sell.",
    featureKeys: [
      "premiumStorefront",
      "catalog250",
      "unlimitedCatalog",
      "customerLogin",
    ],
  },
  {
    key: "customers",
    label: "Customer growth",
    description: "Build loyalty, offer memberships, and encourage referrals.",
    featureKeys: ["customers", "customerWallet", "membership", "coupons"],
  },
  {
    key: "sales",
    label: "Sales & stock",
    description: "Keep sales records and stay on top of products and stock.",
    featureKeys: ["invoices", "inventory", "productBarcode"],
  },
  {
    key: "operations",
    label: "Bookings & operations",
    description: "Coordinate appointments, staff, resources, and branches.",
    featureKeys: ["bookings", "teams", "multiOutlet"],
  },
];

/*
 * Features that own configuration, not just an on/off switch.
 *
 * Customer Wallet, Membership and Referral Rewards are dependent on the
 * customer feature set, so their setup lives here beside the activation that
 * unlocks them - the Manage panel on the feature card opens the matching panel
 * below the grid. Keys must match the catalog in lib/modules.js.
 */
const CONFIGURABLE = {
  customerWallet: {
    label: "Wallet & Loyalty",
    Component: WalletPanel,
  },
  membership: {
    label: "Membership",
    Component: MembershipPanel,
  },
  coupons: {
    label: "Referral Rewards",
    Component: CouponPanel,
  },
};

const inr = (n) =>
  Number(n || 0) > 0 ? `₹${Number(n).toLocaleString("en-IN")}` : "Free";

function formatDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function daysLeft(expiresAt) {
  if (!expiresAt) return null;

  const expiry = new Date(expiresAt);

  if (Number.isNaN(expiry.getTime())) return null;

  return Math.ceil((expiry.getTime() - Date.now()) / 86400000);
}

/*
 * "Purchased" = the tenant has an activation row for it (active, expired or
 * turned off) or it is the free base feature.
 */
function isPurchasedFeature(feature) {
  return Boolean(feature.activation) || Boolean(feature.isBase);
}

function isDiscoverableFeature(feature) {
  return !isPurchasedFeature(feature) && feature.state !== "pending";
}

/*
 * An open renewal request keeps the activation row active underneath. The
 * free base feature has no activation row but is always active.
 */
function isFeatureActive(feature) {
  return (
    Boolean(feature) &&
    (feature.state === "active" ||
      Boolean(feature.isBase) ||
      feature.activation?.status === "active")
  );
}

function featureMatchesQuery(feature, query) {
  if (!query) return true;

  const guide = getFeatureGuide(feature);

  return [
    feature.label,
    feature.description,
    getFeatureMessaging(feature).title,
    getFeatureMessaging(feature).benefit,
    guide.bestFor,
    guide.helps,
    guide.example,
    ...guide.includes,
  ]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

function featureSortRank(feature) {
  if (feature.state === "pending") return 1;
  if (feature.state === "active") return 2;
  if (feature.state === "expired" || feature.state === "deactivated") return 3;
  return 0;
}

function getFeatureGuide(feature) {
  const guide = FEATURE_GUIDES[feature.key] || {
    bestFor:
      "Consider this feature if its listed capabilities match a need in your business.",
    helps: feature.description,
    example:
      "Review the feature capabilities below and compare them with your current workflow.",
    includes: [feature.description],
  };

  if (feature.key !== "catalog250" && feature.key !== "unlimitedCatalog") {
    return guide;
  }

  const limits = {
    product:
      feature.productLimit !== undefined
        ? feature.productLimit
        : (FEATURES[feature.key]?.productLimit ?? null),
    category:
      feature.categoryLimit !== undefined
        ? feature.categoryLimit
        : (FEATURES[feature.key]?.categoryLimit ?? null),
    image:
      feature.imageLimit !== undefined
        ? feature.imageLimit
        : (FEATURES[feature.key]?.imageLimit ?? null),
  };

  return {
    ...guide,
    includes: [
      limits.product === null
        ? "Unlimited products"
        : `Up to ${limits.product} products`,
      limits.category === null
        ? "Unlimited categories"
        : `Up to ${limits.category} categories`,
      limits.image === null
        ? "No per-product photo limit"
        : `Up to ${limits.image} photos per product`,
    ],
  };
}

function getRequirementLabels(featureKey) {
  const labels = [];
  let required = FEATURES[featureKey]?.requires;

  while (required && !labels.includes(FEATURES[required]?.label || required)) {
    labels.push(FEATURES[required]?.label || required);
    required = FEATURES[required]?.requires;
  }

  return labels;
}

export default function FeaturesPage() {
  const [confirm, confirmDialog] = useConfirm();

  const router = useRouter();
  const searchParams = useSearchParams();
  const tenant = useTenantStore((state) => state.tenant);

  const [featureTab, setFeatureTab] = useState("discover");
  const [features, setFeatures] = useState([]);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [billingHistory, setBillingHistory] = useState([]);
  const [billingHistoryOpen, setBillingHistoryOpen] = useState(false);
  const [billingHistoryLoading, setBillingHistoryLoading] = useState(false);
  const [billingHistoryError, setBillingHistoryError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [manageKey, setManageKey] = useState("");
  const [detailsFeature, setDetailsFeature] = useState(null);
  const [detailsConsumed, setDetailsConsumed] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const checkoutFeaturesParam = searchParams.get(CHECKOUT_FEATURES_PARAM);
  const [checkoutMode, setCheckoutMode] = useState(
    searchParams.get("checkout") === "1" ||
      searchParams.get(FEATURE_UPGRADE_CHECKOUT_PARAM) === "1" ||
      Boolean(checkoutFeaturesParam?.split(",").some((key) => key.trim())),
  );

  const upgradeKeysParam = searchParams.get(FEATURE_UPGRADE_KEYS_PARAM);
  const upgradeCheckout =
    searchParams.get(FEATURE_UPGRADE_CHECKOUT_PARAM) === "1";
  const [upgradeConsumed, setUpgradeConsumed] = useState(false);
  const detailsKeyParam = searchParams.get(FEATURE_DETAILS_PARAM);

  /*
   * Which configurable feature's panel is open below the grid. Cleared when the
   * feature stops being active, so turning a feature off can't leave its panel
   * on screen behind a now-unpaid feature.
   */
  const [configKey, setConfigKey] = useState("");

  /* Selection cart */
  const [selected, setSelected] = useState(() => {
    return checkoutFeaturesParam
      ? [
          ...new Set(
            checkoutFeaturesParam
              .split(",")
              .map((key) => key.trim())
              .filter(Boolean),
          ),
        ]
      : [];
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  /*
   * Coupon code for this payment - same platform codes the plan
   * checkout accepts. Optional: the panel works exactly as before when
   * it is left blank. The discount shown here is the server's price for
   * THIS cart (`validate-coupon` re-reads the catalog); submitting
   * sends the code again and the API re-prices it before writing the
   * row, so a stale display can never become a stale charge.
   */
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);

  function openDetails(feature) {
    if (detailsFeature?.key === feature.key) return;

    if (!detailsFeature) {
      pushBackLayer(() => setDetailsFeature(null), "features-details");
    }

    setDetailsFeature(feature);
  }

  function openAwaitingFeatures() {
    setFeatureTab("awaiting");
    setActiveCategory("all");
    setSearchQuery("");
  }

  function closeDetails() {
    goBackWithinPage(() => setDetailsFeature(null));
  }

  function openManage(key) {
    if (manageKey === key) return;

    if (!manageKey) {
      pushBackLayer(() => setManageKey(""), "features-manage");
    }

    setManageKey(key);
  }

  function closeManage() {
    goBackWithinPage(() => setManageKey(""));
  }

  function openConfig(key) {
    if (configKey === key) return;

    if (!configKey) {
      pushBackLayer(() => setConfigKey(""), "features-config");
    }

    setConfigKey(key);
  }

  function closeConfig() {
    goBackWithinPage(() => setConfigKey(""));
  }

  function openCheckout() {
    if (checkoutMode) return;

    pushBackLayer(() => {
      setCheckoutMode(false);
      const params = new URLSearchParams(window.location.search);
      params.delete("checkout");
      params.delete(CHECKOUT_FEATURES_PARAM);
      const q = params.toString();
      router.replace(q ? `?${q}` : window.location.pathname, { scroll: false });
    }, "features-checkout");
    setCheckoutMode(true);
    const params = new URLSearchParams(window.location.search);
    params.set("checkout", "1");
    if (selected.length) {
      params.set(CHECKOUT_FEATURES_PARAM, selected.join(","));
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  }

  function closeCheckout() {
    goBackWithinPage(() => {
      setCheckoutMode(false);
      const params = new URLSearchParams(window.location.search);
      params.delete("checkout");
      params.delete(CHECKOUT_FEATURES_PARAM);
      const q = params.toString();
      router.replace(q ? `?${q}` : window.location.pathname, { scroll: false });
    });
  }

  /*
   * Load the catalog joined with this tenant's activation rows. The
   * server returns each feature's `state` (active / pending / expired /
   * deactivated / available) and its `activation` row (startedAt,
   * expiresAt, amount, paymentRef) - which is what the cards and the
   * "purchased / expires" badge render from.
   */
  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/features", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load features");

      setFeatures(Array.isArray(payload.features) ? payload.features : []);
      const pendingRequests = Array.isArray(payload.pendingRequests)
        ? payload.pendingRequests
        : payload.pendingRequest
          ? [payload.pendingRequest]
          : [];
      const pendingFeatureMap = new Map();
      pendingRequests.forEach((request) => {
        (request.featureKeys || []).forEach((key, index) => {
          pendingFeatureMap.set(
            key,
            request.featureLabels?.[index] || key,
          );
        });
      });
      setPendingRequest(
        pendingRequests.length
          ? {
              id: pendingRequests.map((request) => request.id).join(","),
              amount: pendingRequests.reduce(
                (sum, request) => sum + Number(request.amount || 0),
                0,
              ),
              featureKeys: [...pendingFeatureMap.keys()],
              featureLabels: [...pendingFeatureMap.values()],
              requestCount: pendingRequests.length,
              submittedAt: pendingRequests[0].submittedAt,
              status: "pending",
            }
          : null,
      );
    } catch (error) {
      setFeatures([]);
      setPendingRequest(null);
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function openBillingHistory() {
    setBillingHistoryOpen(true);
    setBillingHistoryLoading(true);
    setBillingHistoryError("");

    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch("/api/business/features?action=billing-history", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const payload = await res.json();

      if (!res.ok) {
        throw new Error(payload.error || "Failed to load billing history.");
      }

      setBillingHistory(Array.isArray(payload.history) ? payload.history : []);
    } catch (error) {
      const message = error.message || "Failed to load billing history.";
      setBillingHistoryError(message);
      toast.error(message);
    } finally {
      setBillingHistoryLoading(false);
    }
  }

  /*
   * Lookup by key over the catalog the server returned - it carries the
   * per-tenant `state` and `activation` the cards render from.
   */
  const byKey = useMemo(
    () => Object.fromEntries(features.map((f) => [f.key, f])),
    [features],
  );

  useEffect(() => {
    if (loading) return;

    setSelected((current) => {
      const valid = current.filter(
        (key) =>
          byKey[key] &&
          !byKey[key].isBase &&
          byKey[key].state !== "pending",
      );

      return valid.length === current.length ? current : valid;
    });
  }, [loading, byKey]);

  useEffect(() => {
    if (!checkoutMode) return;

    const params = new URLSearchParams(window.location.search);
    params.set("checkout", "1");

    if (selected.length) {
      params.set(CHECKOUT_FEATURES_PARAM, selected.join(","));
    } else {
      params.delete(CHECKOUT_FEATURES_PARAM);
    }

    router.replace(`?${params.toString()}`, { scroll: false });
  }, [checkoutMode, selected, router]);

  useEffect(() => {
    if (upgradeConsumed || loading || !upgradeKeysParam) return;

    const activeKeys = Object.entries(byKey)
      .filter(([, feature]) => ["active", "pending"].includes(feature?.state))
      .map(([key]) => key);

    const keys = resolveUpgradeFeatureKeys(upgradeKeysParam, activeKeys).filter(
      (key) => byKey[key] && !byKey[key].isBase,
    );

    if (keys.length) {
      setSelected((current) => {
        const merged = [...current];

        keys.forEach((key) => {
          if (!merged.includes(key)) merged.push(key);
        });

        return merged;
      });

      if (upgradeCheckout) {
        openCheckout();

        window.setTimeout(() => {
          document
            .getElementById("feature-payment")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
      }
    }

    setUpgradeConsumed(true);

    const nextUrl = consumeUpgradeParams(searchParams);
    if (upgradeCheckout) {
      const nextParams = new URLSearchParams(nextUrl.split("?")[1] || "");
      nextParams.set("checkout", "1");
      router.replace(`?${nextParams.toString()}`, { scroll: false });
    } else {
      router.replace(nextUrl, { scroll: false });
    }
  }, [
    upgradeConsumed,
    loading,
    upgradeKeysParam,
    upgradeCheckout,
    byKey,
    searchParams,
    router,
  ]);

  /*
   * Deep link from other workspaces (e.g. the POS "Add customer" dialog when
   * the Customers feature is off): open that feature's own "Feature details"
   * panel, then strip the parameter so a refresh doesn't reopen it.
   */
  useEffect(() => {
    if (detailsConsumed || loading || !detailsKeyParam) return;

    const feature = byKey[detailsKeyParam];

    if (feature) setDetailsFeature(feature);
    setDetailsConsumed(true);

    const params = new URLSearchParams(searchParams.toString());
    params.delete(FEATURE_DETAILS_PARAM);
    const query = params.toString();

    router.replace(
      query ? `${FEATURE_UPGRADE_PATH}?${query}` : FEATURE_UPGRADE_PATH,
      {
        scroll: false,
      },
    );
  }, [detailsConsumed, loading, detailsKeyParam, byKey, searchParams, router]);

  const selectedFeatures = useMemo(
    () => selected.map((key) => byKey[key]).filter(Boolean),
    [selected, byKey],
  );

  const checkoutRequestStatus = String(
    pendingRequest?.status || "pending",
  ).toLowerCase();
  const checkoutRequestMeta = pendingRequest
    ? checkoutRequestStatus === "approved"
      ? {
          title: "Your features are approved",
          label: "Approved",
          description:
            "Your request has been approved. The features are being made available to your business.",
          icon: Check,
          palette: "border-emerald-200 bg-emerald-50 text-emerald-950",
          iconPalette: "bg-emerald-100 text-emerald-700",
          statusPalette: "bg-emerald-100 text-emerald-800",
        }
      : checkoutRequestStatus === "rejected"
        ? {
            title: "Your request needs attention",
            label: "Request declined",
            description:
              pendingRequest.rejectionReason ||
              "Your request was declined. Please contact support for help.",
            icon: X,
            palette: "border-rose-200 bg-rose-50 text-rose-950",
            iconPalette: "bg-rose-100 text-rose-700",
            statusPalette: "bg-rose-100 text-rose-800",
          }
        : {
            title: "Payment received",
            label: "Awaiting confirmation",
            description:
              "Your payment was verified. The features below will be activated after a quick review.",
            icon: Clock3,
            palette: "border-amber-200 bg-amber-50 text-amber-950",
            iconPalette: "bg-amber-100 text-amber-700",
            statusPalette: "bg-amber-100 text-amber-800",
          }
    : null;
  const checkoutRequestFeatures = pendingRequest
    ? pendingRequest.featureLabels?.length
      ? pendingRequest.featureLabels
      : pendingRequest.featureKeys || []
    : [];

  /* Purchased = an activation row exists, or the free base feature. */
  const purchasedFeatures = useMemo(
    () => features.filter(isPurchasedFeature),
    [features],
  );
  const pendingFeatures = useMemo(
    () => features.filter((feature) => feature.state === "pending"),
    [features],
  );

  useEffect(() => {
    if (!loading && featureTab === "awaiting" && pendingFeatures.length === 0) {
      setFeatureTab("discover");
    }
  }, [featureTab, loading, pendingFeatures.length]);

  /*
   * The tenant's industry comes from the business layout's tenant store.
   * Legacy tenants without an industry fall back to their storefront template
   * so they still get a sensible industry-based section.
   */
  const industryKey = tenant?.industry || tenant?.template || "";
  const industryLabel = getBusinessTypeLabel(
    tenant?.industry,
    tenant?.industrySetup,
    tenant?.template ? getTemplateLabel(tenant.template) : "your industry",
  );
  const industryFeatureKeys = useMemo(
    () => getRecommendedFeatures(industryKey),
    [industryKey],
  );

  /*
   * One list of sections drives all views so every card is rendered exactly
   * the same way. Discover has three sections, Awaiting shows pending
   * requests, and Manage shows the tenant's purchased features.
   */
  const sections = useMemo(() => {
    const category = FEATURE_CATEGORIES.find(
      (item) => item.key === activeCategory,
    );
    const query = searchQuery.trim().toLowerCase();
    const byRank = (a, b) => featureSortRank(a) - featureSortRank(b);

    if (featureTab === "manage") {
      const owned = purchasedFeatures
        .filter((feature) => featureMatchesQuery(feature, query))
        .sort(byRank);

      return owned.length
        ? [
            {
              id: "owned",
              title: "Your features",
              description:
                "Everything currently active, or previously purchased and available to bring back.",
              Icon: Check,
              features: owned,
            },
          ]
        : [];
    }

    if (featureTab === "awaiting") {
      const awaiting = pendingFeatures
        .filter((feature) => featureMatchesQuery(feature, query))
        .sort(byRank);

      return awaiting.length
        ? [
            {
              id: "awaiting",
              title: "Awaiting confirmation",
              description:
                "Features included in your submitted payment requests.",
              Icon: Clock3,
              features: awaiting,
            },
          ]
        : [];
    }

    const matchesFilters = (feature) =>
      (!category?.featureKeys || category.featureKeys.includes(feature.key)) &&
      featureMatchesQuery(feature, query);
    const available = features.filter(
      (feature) => isDiscoverableFeature(feature) && matchesFilters(feature),
    );

    const industry = available.filter((feature) =>
      industryFeatureKeys.includes(feature.key),
    );
    const recommended = available.filter(
      (feature) =>
        POPULAR_FEATURE_KEYS.includes(feature.key) &&
        !industryFeatureKeys.includes(feature.key),
    );
    const other = available.filter(
      (feature) =>
        !POPULAR_FEATURE_KEYS.includes(feature.key) &&
        !industryFeatureKeys.includes(feature.key),
    );

    return [
      {
        id: "industry",
        title: `Recommended for ${industryLabel}`,
        description: `Features that fit how ${industryLabel} businesses work.`,
        Icon: Building2,
        features: industry.sort(byRank),
      },
      {
        id: "recommended",
        title: "Popular add-ons",
        description: "Useful tools to help your business grow.",
        Icon: Sparkles,
        features: recommended.sort(byRank),
      },
      {
        id: "other",
        title: "Explore more",
        description: "Additional tools you can add when you need them.",
        Icon: Layers,
        features: other.sort(byRank),
      },
    ].filter((section) => section.features.length);
  }, [
    activeCategory,
    features,
    featureTab,
    industryFeatureKeys,
    industryLabel,
    pendingFeatures,
    purchasedFeatures,
    searchQuery,
  ]);

  const visibleCount = sections.reduce(
    (sum, section) => sum + section.features.length,
    0,
  );

  /*
   * Drop the config panel if its feature stopped being active - turned off,
   * expired, or deactivated server-side. The render already refuses to show a
   * panel for an inactive feature; this keeps the button label ("Hide
   * settings") from going stale too.
   */
  useEffect(() => {
    if (configKey && !isFeatureActive(byKey[configKey])) {
      closeConfig();
    }
  }, [configKey, byKey]);

  /*
   * The total is computed from the prices the catalog sent, and the
   * server recomputes it anyway before recording anything - this number
   * is for the tenant to check, not the authority.
   */
  const total = selectedFeatures.reduce(
    (sum, feature) => sum + Number(feature.yearlyPrice || 0),
    0,
  );

  /* What the tenant owes after an applied coupon code. Display only -
     the server recomputes the same figure from the catalog. */
  const payable = coupon ? Number(coupon.amount || 0) : total;

  /*
   * A code is priced against ONE bundle, so any change to the cart
   * invalidates it - the tenant re-applies and sees the new figure
   * rather than carrying a discount priced for the old selection.
   */
  useEffect(() => {
    setCoupon(null);
  }, [selected]);

  /* =====================================================
     COUPON CODE

     Priced server-side against the cart as it stands now, exactly
     like the plan checkout does against a plan.
  ===================================================== */

  async function applyCouponCode() {
    const code = couponCode.trim();

    if (!code) {
      setCoupon(null);
      return;
    }

    if (!selected.length) {
      setFormError("Choose at least one feature before applying a code.");
      return;
    }

    setCouponLoading(true);
    setFormError("");

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/features?action=validate-coupon&code=${encodeURIComponent(code)}&featureKeys=${encodeURIComponent(selected.join(","))}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Invalid coupon code.");

      setCoupon(payload.discount);
    } catch (error) {
      setCoupon(null);
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setCouponLoading(false);
    }
  }

  /*
   * Prerequisites, read from the same catalog the server enforces
   * (lib/modules.js `requires`, mirrored in lib/features.js
   * getMissingPrerequisites). Two directions:
   *
   *   adding    a feature whose prerequisite is neither active nor in
   *             the cart yet - refused with a message naming it;
   *   removing  a prerequisite that something in the cart needs -
   *             refused, so the cart can't be left self-contradictory.
   *
   * Both are UX only. lib/features.js is the real gate, on activation and
   * on request submission; this just stops the owner building a cart that
   * is guaranteed to bounce.
   */
  function prerequisiteFor(key) {
    return FEATURES[key]?.requires || null;
  }

  function toggleSelect(key) {
    setFormError("");

    const required = prerequisiteFor(key);

    const isInCart = selected.includes(key);

    if (!isInCart && required) {
      const satisfied =
        selected.includes(required) || byKey[required]?.state === "active";

      if (!satisfied) {
        toast.error(
          `${byKey[key]?.label || key} needs ${
            FEATURES[required]?.label || required
          } first - add it to continue.`,
        );

        return;
      }
    }

    if (isInCart) {
      const dependent = selected.find(
        (item) => item !== key && prerequisiteFor(item) === key,
      );

      if (dependent) {
        toast.error(
          `${FEATURES[dependent]?.label || dependent} needs ${
            FEATURES[key]?.label || key
          } - remove it first.`,
        );

        return;
      }
    }

    setSelected((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  /*
   * Called by CashfreePayment only after the order has been verified as PAID
   * against Cashfree's API. The Cashfree order / payment id becomes the payment
   * reference on the feature request so an admin can match it during review.
   */
  async function handleCashfreeSuccess({ orderId, paymentRef }) {
    if (!selected.length) {
      setFormError("Choose at least one feature.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/features", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "request-feature",
          featureKeys: selected,
          upiTransactionId: `Cashfree:${paymentRef || orderId}`,
          couponCode: couponCode.trim(),
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Could not submit payment");

      toast.success(
        `Payment confirmed for ${selected.length} feature${selected.length === 1 ? "" : "s"} - waiting for activation`,
      );

      setSelected([]);
      setCouponCode("");
      setCoupon(null);
      setFeatureTab("awaiting");
      await load();
      closeCheckout();
    } catch (error) {
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function deactivate(feature) {
    if (
      !(await confirm({
        title: `Turn off ${feature.label}?`,
        message:
          "Your data is kept safe and you can pay to bring it back anytime.",
        confirmText: "Turn off",
      }))
    ) {
      return;
    }

    setBusyKey(feature.key);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/features", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "deactivate-feature",
          featureKey: feature.key,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(`${feature.label} turned off`);

      closeManage();

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  }

  return (
    <div
      className={`space-y-4 ${selected.length > 0 && !checkoutMode ? "pb-32" : "pb-8"}`}
    >
      {!checkoutMode && (
        <header className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              Features &amp; Add-ons
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Add the tools you need as your business grows. Choose only the
              features you want.
            </p>
          </div>
        </header>
      )}

      {/* Keep awaiting, discover, and purchased features in separate views. */}
      {!checkoutMode && (
        <div
          role="tablist"
          aria-label="Feature views"
          className="flex w-full max-w-full gap-1 overflow-x-auto rounded-xl border bg-muted/40 p-1 sm:inline-flex sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={featureTab === "discover"}
            onClick={() => {
              setFeatureTab("discover");
            }}
            className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
              featureTab === "discover"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Compass className="h-4 w-4" />
            Discover Features
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold">
              {
                features.filter(isDiscoverableFeature).length
              }
            </span>
          </button>
          {pendingFeatures.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={featureTab === "awaiting"}
              onClick={openAwaitingFeatures}
              className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
                featureTab === "awaiting"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Clock3 className="h-4 w-4" />
              Awaiting confirmation
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                {pendingFeatures.length}
              </span>
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={featureTab === "manage"}
            onClick={() => {
              setFeatureTab("manage");
            }}
            className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition sm:text-sm ${
              featureTab === "manage"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Settings2 className="h-4 w-4" />
            Manage My Features
            {purchasedFeatures.length > 0 && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                {purchasedFeatures.length}
              </span>
            )}
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {!checkoutMode && (
            <>
              {featureTab === "discover" ? (
                <section aria-labelledby="feature-finder-title">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <h2
                        id="feature-finder-title"
                        className="text-base font-bold sm:text-lg"
                      >
                        Browse by goal
                      </h2>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                      <label className="relative block w-full sm:w-64">
                        <span className="sr-only">Search features</span>
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(event) =>
                            setSearchQuery(event.target.value)
                          }
                          placeholder="What would you like to improve?"
                          className="h-10 w-full rounded-xl border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="-mx-1 mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0 lg:grid-cols-5">
                    {FEATURE_CATEGORIES.map((category) => {
                      const count = features.filter(
                        (feature) =>
                          isDiscoverableFeature(feature) &&
                          (!category.featureKeys ||
                            category.featureKeys.includes(feature.key)),
                      ).length;
                      const isActive = activeCategory === category.key;

                      return (
                        <button
                          key={category.key}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setActiveCategory(category.key)}
                          className={`flex shrink-0 snap-start items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition sm:shrink ${isActive ? "border-primary/40 bg-primary/5 shadow-sm ring-1 ring-primary/20" : "bg-card hover:border-primary/20 hover:bg-primary/5/40"}`}
                        >
                          <span className="whitespace-nowrap text-xs font-bold sm:text-sm">
                            {category.label}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : featureTab === "awaiting" ? (
                <section className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold sm:text-lg">
                      Features awaiting confirmation
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Track features from all your pending payment requests.
                    </p>
                  </div>
                  <label className="relative block w-full sm:w-64">
                    <span className="sr-only">Search awaiting features</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="Find an awaiting feature"
                      className="h-10 w-full rounded-xl border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
                    />
                  </label>
                </section>
              ) : (
                <section className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold sm:text-lg">
                      Manage My Features
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      View your active features, renew access, change settings,
                      or switch off features.
                    </p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                    <label className="relative block w-full sm:w-64">
                      <span className="sr-only">Search your features</span>
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Find a feature you have"
                        className="h-10 w-full rounded-xl border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
                      />
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 shrink-0 rounded-xl border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                      onClick={openBillingHistory}
                    >
                      <ReceiptText className="mr-2 h-4 w-4" />
                      Billing history
                    </Button>
                  </div>
                </section>
              )}

              {sections.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {sections.flatMap((section) => [
                    <div
                      key={`${section.id}-heading`}
                      className="col-span-full mt-1 first:mt-0"
                    >
                      <div className="flex items-center gap-2 border-b border-border/60 pb-2 pt-3">
                        <section.Icon className="h-4 w-4 text-muted-foreground" />
                        <h4 className="text-sm font-bold tracking-tight">
                          {section.title}
                        </h4>
                      </div>
                    </div>,
                    ...section.features.map((feature) => {
                      const Icon = ICONS[feature.icon] || Sparkles;

                      /*
                       * `state` comes from the server: active / pending / expired /
                       * deactivated / available. `activation` is the underlying row
                       * (startedAt, expiresAt, amount, paymentRef) when one exists.
                       * An open renewal request reports state "pending" while the
                       * activation row is still active - keep it manageable.
                       */
                      const isOwned = isPurchasedFeature(feature);
                      const isActive = isOwned && isFeatureActive(feature);
                      const isPending = feature.state === "pending";
                      const isSelected = selected.includes(feature.key);
                      const cardCategory = FEATURE_CATEGORIES.find((category) =>
                        category.featureKeys?.includes(feature.key),
                      )?.key;
                      const cardPalette = {
                        storefront: {
                          artwork: "border-slate-200 bg-slate-50",
                          hover: "hover:border-slate-300",
                          free: "text-slate-700",
                          icon: "bg-gradient-to-br from-amber-100 to-orange-50 text-primary",
                        },
                        customers: {
                          artwork: "border-purple-100 bg-purple-50/60",
                          hover: "hover:border-purple-200",
                          free: "text-purple-800",
                          icon: "bg-gradient-to-br from-purple-100 to-violet-50 text-primary",
                        },
                        sales: {
                          artwork: "border-blue-100 bg-blue-50/60",
                          hover: "hover:border-blue-200",
                          free: "text-blue-800",
                          icon: "bg-gradient-to-br from-blue-100 to-sky-50 text-blue-700",
                        },
                        operations: {
                          artwork: "border-teal-100 bg-teal-50/50",
                          hover: "hover:border-teal-200",
                          free: "text-teal-800",
                          icon: "bg-gradient-to-br from-teal-100 to-emerald-50 text-teal-700",
                        },
                      }[cardCategory] || {
                        artwork: "border-slate-100 bg-slate-50",
                        hover: "hover:border-slate-300",
                        free: "text-slate-700",
                        icon: "bg-slate-100 text-slate-700",
                      };
                      const statusPalette = isPending
                        ? {
                            card: "border-amber-300 bg-amber-50/60",
                            icon: "bg-amber-500 text-white",
                            detail:
                              "text-amber-800 hover:text-amber-950 focus-visible:ring-amber-400",
                          }
                        : isSelected
                          ? {
                              card: "border-primary/30 bg-primary/5/60",
                              icon: "bg-primary text-white",
                              detail:
                                "text-orange-800 hover:text-orange-950 focus-visible:ring-primary",
                            }
                          : isActive
                            ? {
                                card: "border-emerald-300 bg-emerald-50/70 before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-emerald-500 before:content-['']",
                                icon: "bg-emerald-600 text-white",
                                detail:
                                  "text-emerald-800 hover:text-emerald-950 focus-visible:ring-emerald-500",
                              }
                            : {
                                card: "border-slate-200 bg-white",
                                icon: cardPalette.icon,
                                detail:
                                  "text-slate-700 hover:text-slate-950 focus-visible:ring-slate-400",
                              };

                      const statusMeta = isPending
                        ? {
                            label: "Awaiting confirmation",
                            badge:
                              "border-amber-200 bg-amber-100 text-amber-900",
                            accent: "from-amber-400 to-amber-600",
                            Icon: Clock3,
                          }
                        : isSelected
                          ? {
                              label: isActive
                                ? "Renewal in request"
                                : "Added · payment due",
                              badge:
                                "border-primary/20 bg-primary/10 text-orange-900",
                              accent: "from-orange-400 to-orange-600",
                              Icon: ShoppingBag,
                            }
                          : isActive
                            ? {
                                label: "Active",
                                badge:
                                  "border-emerald-300 bg-emerald-100 text-emerald-900",
                                accent: "from-emerald-400 to-emerald-600",
                                Icon: Check,
                              }
                            : feature.state === "expired"
                              ? {
                                  label: "Expired",
                                  badge:
                                    "border-neutral-300 bg-neutral-200 text-neutral-800",
                                  accent: "from-neutral-300 to-neutral-500",
                                  Icon: Clock3,
                                }
                              : feature.state === "deactivated"
                                ? {
                                    label: "Turned off",
                                    badge:
                                      "border-slate-300 bg-slate-200 text-slate-700",
                                    accent: "from-slate-300 to-slate-500",
                                    Icon: X,
                                  }
                                : {
                                    label: "Available to add",
                                    badge:
                                      "border-slate-200 bg-slate-100 text-slate-700",
                                    accent: "from-slate-300 to-slate-500",
                                    Icon: Sparkles,
                                  };
                      const StatusIcon = statusMeta.Icon;

                      /*
                       * A feature the platform prices at zero is free - and free is
                       * lifetime, not a year: there is nothing to renew and no expiry
                       * to count down. A paid feature counts down from its activation
                       * row's expiry.
                       */
                      const isFree = Number(feature.yearlyPrice || 0) <= 0;

                      const left =
                        isActive && feature.activation
                          ? daysLeft(feature.activation.expiresAt)
                          : null;

                      /*
                       * The "purchased" line under the description: for an active
                       * feature it names when it was activated and when it expires
                       * (or "Lifetime" when free); for one awaiting approval it says
                       * so rather than offering a button that would be a no-op.
                       */
                      const renderActivationBadge = () => {
                        if (isActive) {
                          const expiry = isFree
                            ? "Free for life"
                            : feature.activation?.expiresAt
                              ? `Renews ${formatDate(feature.activation.expiresAt)}`
                              : null;

                          return expiry ? (
                            <p
                              className={`mt-0.5 text-left text-[10px] font-medium leading-4 ${statusPalette.detail}`}
                            >
                              {expiry}
                            </p>
                          ) : null;
                        }

                        /*
                         * A lapsed row keeps its dates, so an expired feature can
                         * still say when it ran out - that is the prompt to renew.
                         */
                        if (
                          feature.state === "expired" &&
                          feature.activation?.expiresAt
                        ) {
                          return (
                            <p className="mt-0.5 text-left text-xs font-medium leading-4 text-amber-700">
                              Ended {formatDate(feature.activation.expiresAt)}
                            </p>
                          );
                        }

                        return null;
                      };

                      const handleFeatureClick = (event) => {
                        if (
                          event.target.closest(
                            "button, a, input, select, textarea",
                          )
                        ) {
                          return;
                        }

                        openDetails(feature);
                      };

                      return (
                        <Card
                          key={feature.key}
                          className={`group relative flex min-h-0 flex-col overflow-hidden rounded-xl border p-3 shadow-sm transition-colors duration-150 ${
                            isActive || isPending || isSelected
                              ? statusPalette.card
                              : `border-slate-200 bg-white ${cardPalette.hover} hover:border-primary/30 hover:shadow-md`
                          } cursor-pointer`}
                          onClick={handleFeatureClick}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm ring-1 ring-black/5 ${
                                  isActive || isPending || isSelected
                                    ? statusPalette.icon
                                    : cardPalette.icon
                                }`}
                              >
                                <Icon className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold leading-5 tracking-tight text-slate-900 sm:text-base">
                                  {feature.label}
                                </h3>
                                <p className="mt-0.5 text-xs leading-4 text-slate-500">
                                  {getFeatureMessaging(feature).title}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end">
                              <div className="min-w-[112px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-right shadow-sm">
                                {isFree ? (
                                  <p
                                    className={`text-sm font-bold sm:text-base ${cardPalette.free}`}
                                  >
                                    Free for life
                                  </p>
                                ) : (
                                  <>
                                    <p className="whitespace-nowrap text-base font-extrabold leading-5 tracking-tight text-slate-950 sm:text-xl">
                                      {inr(feature.yearlyPrice)}
                                    </p>
                                    <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                      per year
                                    </p>
                                    <p className="mt-1 whitespace-nowrap text-[11px] font-medium text-slate-600">
                                      {inr(
                                        Number(feature.yearlyPrice || 0) / 12,
                                      )}{" "}
                                      / month
                                    </p>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${statusMeta.badge}`}
                            >
                              <StatusIcon className="h-3 w-3" />
                              {statusMeta.label}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 shrink-0 rounded-lg px-1.5 text-[11px] font-semibold text-primary hover:bg-primary/5 hover:text-primary"
                              onClick={() => openDetails(feature)}
                              aria-label={`See what ${feature.label} includes`}
                            >
                              See what’s included
                              <ArrowRight className="ml-1 h-3 w-3" />
                            </Button>
                          </div>

                          <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-600">
                            {getFeatureMessaging(feature).benefit}
                          </p>

                          {/* Manage panel */}
                          {manageKey === feature.key && isActive ? (
                            <div className="mt-3 space-y-1.5 rounded-xl border bg-white p-3 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5 text-muted-foreground">
                                  <CalendarClock className="h-3.5 w-3.5" />
                                  Started
                                </span>
                                <span className="font-semibold">
                                  {formatDate(feature.activation?.startedAt)}
                                </span>
                              </div>

                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5 text-muted-foreground">
                                  <CalendarClock className="h-3.5 w-3.5" />
                                  {isFree ? "Validity" : "Renews / expires"}
                                </span>
                                <span className="font-semibold">
                                  {isFree ? (
                                    "Lifetime · never expires"
                                  ) : (
                                    <>
                                      {formatDate(
                                        feature.activation?.expiresAt,
                                      )}
                                      {left !== null && left >= 0 ? (
                                        <span className="ml-1 font-normal text-muted-foreground">
                                          ({left}d)
                                        </span>
                                      ) : null}
                                    </>
                                  )}
                                </span>
                              </div>

                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5 text-muted-foreground">
                                  <BadgeIndianRupee className="h-3.5 w-3.5" />
                                  Last payment
                                </span>
                                <span className="font-semibold">
                                  {feature.activation
                                    ? inr(feature.activation.amount)
                                    : inr(feature.yearlyPrice)}
                                </span>
                              </div>

                              {feature.activation?.paymentRef && (
                                <div className="flex items-center justify-between">
                                  <span className="text-muted-foreground">
                                    Reference
                                  </span>
                                  <span className="max-w-[140px] truncate font-mono text-[10px]">
                                    {feature.activation?.paymentRef}
                                  </span>
                                </div>
                              )}

                              <div className="flex flex-wrap gap-2 pt-1.5">
                                {CONFIGURABLE[feature.key] && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                    onClick={() => {
                                      if (configKey === feature.key) {
                                        closeConfig();
                                        return;
                                      }

                                      if (manageKey) {
                                        closeManage();
                                        return;
                                      }

                                      openConfig(feature.key);
                                    }}
                                  >
                                    {configKey === feature.key
                                      ? "Hide settings"
                                      : `Manage ${CONFIGURABLE[feature.key].label.toLowerCase()}`}
                                  </Button>
                                )}

                                {!isFree && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                    disabled={isSelected}
                                    onClick={() => {
                                      toggleSelect(feature.key);
                                      if (manageKey) closeManage();
                                    }}
                                  >
                                    {isSelected ? "In request" : "Renew 1 year"}
                                  </Button>
                                )}

                                {feature.key !== "customerLogin" && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                                    disabled={busyKey === feature.key}
                                    onClick={() => deactivate(feature)}
                                  >
                                    <X className="mr-1 h-3.5 w-3.5" />
                                    Turn off
                                  </Button>
                                )}

                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={closeManage}
                                >
                                  Close
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-auto">
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-3">
                                <div className="min-w-0 flex-1 self-center">
                                  {isActive ? (
                                    <span className="block text-[11px] leading-4 text-muted-foreground">
                                      {isFree
                                        ? "Included at no cost"
                                        : left !== null && left >= 0
                                          ? `Active · ${left} day${left === 1 ? "" : "s"} left`
                                          : "Active"}
                                    </span>
                                  ) : isPending ? (
                                    <span className="block text-[11px] font-medium leading-4 text-neutral-700">
                                      Awaiting payment confirmation
                                    </span>
                                  ) : (
                                    <span className="block text-[11px] leading-4 text-muted-foreground">
                                      {isSelected
                                        ? "Added to your selection"
                                        : "Available to add"}
                                    </span>
                                  )}
                                  {renderActivationBadge()}
                                </div>

                                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                                  {isActive &&
                                  feature.key !== "customerLogin" ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 rounded-lg border border-input bg-secondary px-2.5 text-xs text-secondary-foreground hover:bg-secondary/80"
                                      onClick={() => {
                                        trackBusinessEvent(
                                          "feature_manage_open",
                                          "/business/features",
                                          {
                                            featureKey: feature.key,
                                          },
                                        );
                                        openManage(feature.key);
                                      }}
                                    >
                                      <Settings2 className="mr-1 h-3.5 w-3.5" />
                                      Manage
                                    </Button>
                                  ) : !isActive && !isPending ? (
                                    <Button
                                      size="sm"
                                      variant={
                                        isSelected ? "outline" : "default"
                                      }
                                      className={`h-8 rounded-lg px-3 text-xs ${isSelected ? "" : "shadow-sm"}`}
                                      onClick={() => {
                                        if (!isSelected) {
                                          trackBusinessEvent(
                                            "feature_interest",
                                            "/business/features",
                                            {
                                              featureKey: feature.key,
                                            },
                                          );
                                        }
                                        toggleSelect(feature.key);
                                      }}
                                    >
                                      {isSelected ? (
                                        <>
                                          <Check className="mr-1 h-3.5 w-3.5" />
                                          Added
                                        </>
                                      ) : feature.state === "expired" ||
                                        feature.state === "deactivated" ? (
                                        <>
                                          <Plus className="mr-1 h-3.5 w-3.5" />
                                          Re-activate
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="mr-1 h-3.5 w-3.5" />
                                          Add to business
                                        </>
                                      )}
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          )}
                        </Card>
                      );
                    }),
                  ])}
                </div>
              ) : (
                <Card className="flex flex-col items-center px-6 py-12 text-center shadow-sm">
                  <Search className="h-8 w-8 text-muted-foreground" />
                  <h3 className="mt-3 font-bold">
                    {featureTab === "manage"
                      ? "No purchased features yet"
                      : featureTab === "awaiting"
                        ? "No features awaiting confirmation"
                        : "No matching features"}
                  </h3>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                    {featureTab === "manage"
                      ? "Features you add will appear here, where you can manage and renew them."
                      : featureTab === "awaiting"
                        ? "Features from your pending payment requests will appear here."
                        : "Try a different search, or view all features to explore the complete marketplace."}
                  </p>
                  <Button
                    className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    variant="outline"
                    onClick={() => {
                      setSearchQuery("");
                      setActiveCategory("all");
                      setFeatureTab("discover");
                    }}
                  >
                    {featureTab !== "discover"
                      ? "Browse features"
                      : "View all features"}
                  </Button>
                </Card>
              )}

              {/* =====================================================
              FEATURE CONFIG PANEL

              Customer Wallet and Membership depend on their feature being
              active, so their setup is opened from here rather than from a
              separate page. Gated on `active` as well as on configKey: the
              panel must never sit visible under a feature the tenant hasn't
              paid for.
          ===================================================== */}

              {configKey &&
                CONFIGURABLE[configKey] &&
                isFeatureActive(byKey[configKey]) && (
                  <Card className="mt-6 p-5">
                    <div className="mb-5 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-bold">
                          {CONFIGURABLE[configKey].label}
                        </h2>

                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {byKey[configKey]?.description}
                        </p>
                      </div>

                      <Button size="sm" variant="ghost" onClick={closeConfig}>
                        Close
                      </Button>
                    </div>

                    {(() => {
                      const Panel = CONFIGURABLE[configKey].Component;

                      return <Panel embedded />;
                    })()}
                  </Card>
                )}
            </>
          )}

          {/* =====================================================
              PAYMENT PANEL
          ===================================================== */}

          {checkoutMode &&
            (selected.length > 0 ? (
              <FeatureCheckout
                features={selectedFeatures}
                selectedCount={selected.length}
                total={total}
                payable={payable}
                coupon={coupon}
                couponCode={couponCode}
                couponLoading={couponLoading}
                formError={formError}
                submitting={submitting}
                formatMoney={inr}
                onBack={closeCheckout}
                onFeatureClick={openDetails}
                onRemoveFeature={(feature) => {
                  toggleSelect(feature.key);
                  if (selected.length === 1) closeCheckout();
                }}
                onCouponCodeChange={(value) => {
                  setCouponCode(value);
                  setCoupon(null);
                  setFormError("");
                }}
                onApplyCoupon={applyCouponCode}
                onCashfreeSuccess={handleCashfreeSuccess}
                onClearOrder={() => {
                  setSelected([]);
                  setFormError("");
                  closeCheckout();
                }}
              />
            ) : (
              checkoutRequestMeta ? (
                <Card
                  className={`mx-auto w-full max-w-2xl overflow-hidden shadow-lg ${checkoutRequestMeta.palette}`}
                >
                  <div className="p-6 sm:p-8">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                      <span
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${checkoutRequestMeta.iconPalette}`}
                      >
                        <checkoutRequestMeta.icon className="h-7 w-7" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${checkoutRequestMeta.statusPalette}`}
                        >
                          {checkoutRequestMeta.label}
                        </span>
                        <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                          {checkoutRequestMeta.title}
                        </h2>
                        <p className="mt-2 text-sm leading-6 opacity-80">
                          {checkoutRequestMeta.description}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-current/10 bg-white/70 px-4 py-3 sm:text-right">
                        <p className="text-xs font-medium opacity-70">
                          Amount paid
                        </p>
                        <p className="mt-1 text-xl font-extrabold">
                          {inr(pendingRequest.amount)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-7 rounded-2xl border border-current/10 bg-white/75 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-bold">
                          Features in this request
                        </h3>
                        <span className="text-xs font-medium opacity-70">
                          {checkoutRequestFeatures.length}{" "}
                          {checkoutRequestFeatures.length === 1
                            ? "feature"
                            : "features"}
                        </span>
                      </div>
                      <ul className="mt-3 divide-y divide-current/10">
                        {checkoutRequestFeatures.map((label) => (
                          <li
                            key={label}
                            className="flex items-center gap-3 py-3 text-sm font-semibold"
                          >
                            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span className="min-w-0 flex-1">{label}</span>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${checkoutRequestMeta.statusPalette}`}
                            >
                              {checkoutRequestMeta.label}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs opacity-70">
                        Submitted{" "}
                        {formatDate(pendingRequest.submittedAt)}
                      </p>
                      <Button
                        type="button"
                        onClick={() => {
                          setFeatureTab(
                            checkoutRequestStatus === "pending"
                              ? "awaiting"
                              : "discover",
                          );
                          setActiveCategory("all");
                          setSearchQuery("");
                          closeCheckout();
                        }}
                      >
                        {checkoutRequestStatus === "pending"
                          ? "View awaiting features"
                          : "Back to features"}
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ) : (
                <Card className="mx-auto w-full max-w-xl overflow-hidden border-slate-200 shadow-lg">
                  <div className="bg-gradient-to-br from-primary/10 via-white to-amber-50 px-6 py-8 text-center sm:px-10">
                    <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-primary shadow-sm ring-1 ring-primary/10">
                      <ShoppingBag className="h-8 w-8" />
                    </span>
                    <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-primary">
                      Feature checkout
                    </p>
                    <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">
                      Your checkout is empty
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                      Your selection is empty or no longer available. Browse
                      the feature list and choose the tools your business needs.
                    </p>
                    <Button
                      type="button"
                      className="mt-6"
                      onClick={closeCheckout}
                    >
                      Browse features
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              )
            ))}
        </>
      )}

      <Dialog
        open={Boolean(detailsFeature)}
        onOpenChange={(open) => {
          if (!open) closeDetails();
        }}
      >
        {detailsFeature && (
          <DialogContent className="max-h-[92vh] w-[calc(100%_-_1rem)] overflow-y-auto rounded-2xl border-slate-200 p-4 shadow-2xl sm:max-w-2xl sm:p-6">
            <DialogHeader className="pr-8 text-left">
              <div className="mb-2 flex items-center gap-3">
                {(() => {
                  const Icon = ICONS[detailsFeature.icon] || Sparkles;
                  return (
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                  );
                })()}
                <div>
                  <DialogTitle className="text-lg leading-snug sm:text-xl">
                    {getFeatureMessaging(detailsFeature).title}
                  </DialogTitle>
                  <p className="mt-1 text-xs font-semibold text-slate-500">
                    {detailsFeature.label}
                  </p>
                  <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="text-sm font-extrabold text-primary">
                      {Number(detailsFeature.yearlyPrice || 0) <= 0
                        ? "Free for life"
                        : `${inr(detailsFeature.yearlyPrice)} / year`}
                    </p>
                    {Number(detailsFeature.yearlyPrice || 0) > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {inr(Number(detailsFeature.yearlyPrice || 0) / 12)} /
                        month, billed yearly
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <DialogDescription className="text-sm leading-6">
                {getFeatureMessaging(detailsFeature).benefit} Understand the
                business problem it solves, how it works, and what is included
                before you add it.
              </DialogDescription>
            </DialogHeader>

            <section>
              <h3 className="text-sm font-bold">What’s included</h3>
              <ul className="mt-2 space-y-2">
                {getFeatureGuide(detailsFeature).includes.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm leading-5 text-slate-700"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section
              aria-label={`How ${detailsFeature.label} works`}
              className="overflow-hidden rounded-2xl border border-primary/10 bg-gradient-to-br from-orange-50 via-white to-rose-50 p-3 sm:p-4"
            >
              {(() => {
                const preview = FEATURE_PREVIEWS[detailsFeature.key] || {
                  section: "Business workspace",
                  title: detailsFeature.label,
                  stats: [
                    ["Ready", "Feature status"],
                    ["Easy", "Setup"],
                    ["Anytime", "Manage"],
                  ],
                  rows: [
                    [
                      "Feature setup",
                      "Configure it for your business",
                      "Ready",
                      detailsFeature.icon,
                    ],
                    [
                      "Customer experience",
                      "Available from your business",
                      "Enabled",
                      detailsFeature.icon,
                    ],
                    [
                      "Manage anytime",
                      "Keep track from your workspace",
                      "View details",
                      "Settings2",
                    ],
                  ],
                };
                const FeatureIcon = ICONS[detailsFeature.icon] || Sparkles;
                const isPremiumStorefront =
                  detailsFeature.key === "premiumStorefront";
                const isCatalog =
                  detailsFeature.key === "catalog250" ||
                  detailsFeature.key === "unlimitedCatalog";
                const isBooking = detailsFeature.key === "bookings";
                const isRelationshipFeature =
                  detailsFeature.key === "customerWallet" ||
                  detailsFeature.key === "membership" ||
                  detailsFeature.key === "coupons";

                return (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-orange-900/5">
                    <div className="flex items-center justify-between gap-2 border-b bg-slate-50 px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                          <FeatureIcon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-800">
                            {preview.section}
                          </p>
                          <p className="text-[9px] text-slate-500">
                            {isPremiumStorefront
                              ? "Customer-facing storefront"
                              : "Your business workspace"}
                          </p>
                        </div>
                      </div>
                      <span className="flex shrink-0 items-center rounded-full bg-green-50 px-2 py-1 text-[9px] font-semibold text-green-700">
                        Example UI
                      </span>
                    </div>

                    <div className="p-3 sm:p-4">
                      {!isPremiumStorefront && (
                        <>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="text-sm font-bold text-slate-900">
                                {preview.title}
                              </h3>
                              <p className="mt-1 text-[10px] leading-4 text-slate-500">
                                {detailsFeature.description}
                              </p>
                            </div>
                            <FeatureIcon className="mt-1 h-5 w-5 shrink-0 text-primary" />
                          </div>

                          <div className="mt-3 grid grid-cols-3 gap-2">
                            {preview.stats.map(([value, label], index) => (
                              <div
                                key={label}
                                className={`min-w-0 rounded-lg border p-2 ${index === 0 ? "border-primary/10 bg-primary/5/80" : "border-slate-100 bg-slate-50"}`}
                              >
                                <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                                  {value}
                                </p>
                                <p className="mt-0.5 truncate text-[9px] text-slate-500">
                                  {label}
                                </p>
                              </div>
                            ))}
                          </div>
                        </>
                      )}

                      {isPremiumStorefront ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                          <div className="flex items-center justify-between border-b border-slate-100 bg-white px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                <span className="text-[9px]">✦</span>
                              </span>
                              <span className="text-[9px] font-extrabold text-slate-900">
                                THE COZY TABLE
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-slate-500">
                              <span className="hidden text-[8px] sm:inline">
                                Home
                              </span>
                              <span className="hidden text-[8px] sm:inline">
                                Menu
                              </span>
                              <Search className="h-3 w-3" />
                              <ShoppingBag className="h-3 w-3" />
                            </div>
                          </div>

                          <div
                            className="relative isolate min-h-44 overflow-hidden bg-[#302119] px-3 py-5 text-white sm:min-h-56 sm:px-6 sm:py-7"
                            style={{
                              backgroundImage:
                                "linear-gradient(90deg, rgba(20,14,10,.88) 0%, rgba(32,22,15,.72) 48%, rgba(32,22,15,.18) 100%), repeating-linear-gradient(90deg, transparent 0 42px, rgba(255,230,190,.08) 43px 46px, transparent 47px 76px), linear-gradient(135deg, #806044 0%, #463226 48%, #241b16 100%)",
                            }}
                          >
                            <div className="absolute right-3 top-4 -z-10 h-28 w-28 rounded-t-full border-[5px] border-amber-100/20 bg-gradient-to-b from-amber-200/20 to-orange-950/30 sm:right-10 sm:h-40 sm:w-40" />
                            <div className="absolute right-8 top-8 -z-10 h-20 w-20 rounded-t-full border-2 border-amber-100/15 bg-gradient-to-b from-orange-100/15 to-transparent sm:right-16 sm:top-10 sm:h-28 sm:w-28" />
                            <div className="absolute bottom-0 right-0 -z-10 h-10 w-1/2 bg-gradient-to-t from-black/60 to-transparent" />
                            <div className="absolute bottom-5 right-8 -z-10 h-3 w-28 rounded-full bg-amber-100/25 blur-[1px] sm:right-16 sm:w-40" />
                            <div className="absolute bottom-3 right-14 -z-10 h-8 w-2 rounded-full bg-amber-100/20 sm:right-24" />
                            <div className="absolute bottom-3 right-28 -z-10 h-8 w-2 rounded-full bg-amber-100/20 sm:right-40" />

                            <div className="relative z-10 max-w-[62%] sm:max-w-[55%]">
                              <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-primary/30 sm:text-[9px]">
                                Fresh from our kitchen
                              </p>
                              <h4 className="mt-1.5 text-2xl font-extrabold leading-none tracking-tight sm:text-4xl">
                                The Cozy Table
                              </h4>
                              <p className="mt-2 max-w-64 text-[9px] leading-4 text-white/85 sm:text-[10px]">
                                Comfort food, baked fresh and made to be shared.
                              </p>
                              <div className="mt-2 flex flex-wrap gap-1">
                                <span className="rounded-full bg-black/30 px-2 py-1 text-[8px] text-white/90">
                                  Open today · 9 AM–9 PM
                                </span>
                                <span className="rounded-full bg-black/30 px-2 py-1 text-[8px] text-white/90">
                                  Jaipur
                                </span>
                              </div>
                              <span className="mt-3 inline-flex items-center rounded-md bg-orange-700 px-3 py-2 text-[9px] font-bold text-white shadow-md sm:mt-4">
                                <ShoppingBag className="mr-1.5 h-3 w-3" />
                                Order now
                                <ArrowRight className="ml-5 h-3 w-3" />
                              </span>
                            </div>

                            <div className="absolute bottom-5 right-5 flex h-20 w-24 items-end justify-center sm:bottom-7 sm:right-10 sm:h-28 sm:w-36">
                              <span className="absolute bottom-3 h-12 w-20 rounded-t-[45%] border border-amber-100/30 bg-gradient-to-b from-amber-200/80 to-orange-700/80 shadow-lg sm:h-16 sm:w-28" />
                              <span className="absolute bottom-1 h-3 w-24 rounded-[50%] bg-amber-50 shadow-md sm:w-36" />
                              <span className="absolute bottom-4 left-7 h-8 w-8 rounded-full bg-orange-300/90 shadow-inner sm:bottom-5 sm:left-10 sm:h-10 sm:w-10" />
                              <span className="absolute bottom-5 right-7 h-6 w-6 rounded-full bg-rose-200/90 shadow-inner sm:bottom-6 sm:right-10 sm:h-8 sm:w-8" />
                              <span className="absolute bottom-6 left-12 h-5 w-5 rounded-full bg-green-500/80 sm:bottom-8 sm:left-16" />
                            </div>
                          </div>

                          <div className="relative z-10 mx-2 -mt-2 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-100 bg-white p-2 shadow-lg sm:mx-4 sm:gap-2 sm:p-2.5">
                            {[
                              [
                                Sparkles,
                                "Quality first",
                                "Freshly made with care",
                              ],
                              [
                                ShoppingBag,
                                "Easy ordering",
                                "Order your favourites",
                              ],
                              [
                                Clock3,
                                "Ready on time",
                                "Pickup at your convenience",
                              ],
                            ].map(([BenefitIcon, title, copy]) => (
                              <div
                                key={title}
                                className="flex min-w-0 items-center gap-1.5 rounded-lg bg-primary/5/60 p-1.5 sm:gap-2 sm:p-2"
                              >
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-800 text-white sm:h-7 sm:w-7">
                                  <BenefitIcon className="h-3 w-3" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-[8px] font-bold text-slate-800 sm:text-[9px]">
                                    {title}
                                  </span>
                                  <span className="hidden truncate text-[8px] text-slate-500 sm:block">
                                    {copy}
                                  </span>
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="bg-[#fff8ed] px-3 pb-3 pt-4 sm:px-4 sm:pb-4">
                            <div className="mb-2 flex items-end justify-between">
                              <div>
                                <p className="text-[7px] font-bold uppercase tracking-[0.2em] text-orange-800">
                                  Made fresh for you
                                </p>
                                <h5 className="mt-0.5 text-sm font-extrabold text-slate-900 sm:text-base">
                                  Fresh favourites
                                </h5>
                              </div>
                              <span className="text-[8px] font-semibold text-orange-800">
                                View all →
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                              {[
                                [
                                  "Chocolate cake",
                                  "₹499",
                                  "🍰",
                                  "from-amber-200 via-orange-100 to-rose-100",
                                ],
                                [
                                  "Red velvet slice",
                                  "₹249",
                                  "🍰",
                                  "from-rose-200 via-pink-100 to-red-50",
                                ],
                                [
                                  "Almond Danish",
                                  "₹150",
                                  "🥐",
                                  "from-yellow-200 via-amber-100 to-orange-50",
                                ],
                                [
                                  "Sourdough loaf",
                                  "₹220",
                                  "🥖",
                                  "from-orange-200 via-yellow-100 to-amber-50",
                                ],
                              ].map(([name, price, food, background]) => (
                                <div
                                  key={name}
                                  className="min-w-0 overflow-hidden rounded-lg border border-primary/10 bg-white shadow-sm"
                                >
                                  <div
                                    className={`relative flex h-14 items-center justify-center bg-gradient-to-br text-2xl sm:h-20 sm:text-3xl ${background}`}
                                  >
                                    <span aria-hidden="true">{food}</span>
                                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/90 text-rose-500">
                                      <Heart className="h-2.5 w-2.5" />
                                    </span>
                                  </div>
                                  <div className="p-1 sm:p-1.5">
                                    <p className="truncate text-[7px] font-bold text-slate-800 sm:text-[9px]">
                                      {name}
                                    </p>
                                    <p className="mt-0.5 text-[7px] font-semibold text-slate-600 sm:text-[8px]">
                                      {price}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="bg-white px-3 py-3 sm:px-4">
                            <div className="mb-2 text-center">
                              <p className="text-[7px] font-bold uppercase tracking-[0.2em] text-orange-800">
                                Find your favourite
                              </p>
                              <p className="text-xs font-extrabold text-slate-900">
                                Explore our menu
                              </p>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                ["Cakes", "🍰"],
                                ["Pastries", "🥐"],
                                ["Breads", "🥖"],
                                ["Cookies", "🍪"],
                              ].map(([category, food]) => (
                                <div
                                  key={category}
                                  className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-gradient-to-r from-primary/5 to-primary/5 px-1.5 py-2 sm:gap-2 sm:px-2"
                                >
                                  <span className="text-base sm:text-lg">
                                    {food}
                                  </span>
                                  <span className="truncate text-[8px] font-semibold text-slate-700 sm:text-[9px]">
                                    {category}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50 py-2 text-[8px] font-medium text-slate-500">
                            <Check className="h-3 w-3 text-green-600" />
                            Premium storefront · Brand templates · Wishlist ·
                            SEO
                          </div>
                        </div>
                      ) : isCatalog ? (
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          {preview.rows.map(
                            ([name, description, value, icon], index) => {
                              const ItemIcon = ICONS[icon] || Package;
                              const tileStyles = [
                                "from-orange-100 to-amber-50 text-primary",
                                "from-rose-100 to-orange-50 text-rose-600",
                                "from-sky-100 to-indigo-50 text-sky-600",
                              ];

                              return (
                                <div
                                  key={name}
                                  className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm"
                                >
                                  <div
                                    className={`relative flex h-20 items-center justify-center overflow-hidden bg-gradient-to-br sm:h-28 ${tileStyles[index]}`}
                                  >
                                    <span className="absolute -right-3 -top-5 h-16 w-16 rounded-full bg-white/40" />
                                    <span className="absolute -bottom-5 -left-3 h-14 w-14 rounded-full bg-white/40" />
                                    <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white/80 shadow-sm">
                                      <ItemIcon className="h-5 w-5" />
                                    </span>
                                  </div>
                                  <div className="p-2.5">
                                    <p className="truncate text-xs font-bold text-slate-800">
                                      {name}
                                    </p>
                                    <p className="mt-1 truncate text-[10px] text-slate-500">
                                      {description}
                                    </p>
                                    <p className="mt-2 text-xs font-bold text-primary">
                                      {value}
                                    </p>
                                  </div>
                                </div>
                              );
                            },
                          )}
                        </div>
                      ) : detailsFeature.key === "productBarcode" ? (
                        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
                          <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
                                  Sample product label
                                </p>
                                <p className="mt-1 text-sm font-bold text-slate-900">
                                  Linen summer shirt
                                </p>
                                <p className="mt-1 text-[10px] text-slate-500">
                                  SKU DEMO-001
                                </p>
                              </div>
                              <span className="rounded-md bg-primary/5 px-2 py-1 text-xs font-bold text-primary">
                                ₹1,299
                              </span>
                            </div>
                            <div
                              aria-label="Sample barcode"
                              className="mt-4 h-14 rounded-sm"
                              style={{
                                backgroundImage:
                                  "repeating-linear-gradient(90deg, #1e293b 0 2px, transparent 2px 4px, #1e293b 4px 5px, transparent 5px 8px, #1e293b 8px 11px, transparent 11px 13px, #1e293b 13px 14px, transparent 14px 18px)",
                              }}
                            />
                            <p className="mt-2 text-center font-mono text-[10px] tracking-[0.35em] text-slate-500">
                              890 1200 0012
                            </p>
                          </div>
                          <div className="mx-auto mt-3 flex max-w-sm items-center justify-between rounded-lg bg-white px-3 py-2 text-[10px] text-slate-600 shadow-sm">
                            <span className="flex items-center gap-1.5">
                              <Check className="h-3.5 w-3.5 text-green-600" />
                              Label ready to print
                            </span>
                            <span className="font-semibold">40 × 40 mm</span>
                          </div>
                        </div>
                      ) : detailsFeature.key === "customerLogin" ? (
                        <div className="mt-3 rounded-xl bg-gradient-to-br from-orange-50 via-rose-50 to-violet-50 p-3 sm:p-5">
                          <div className="mx-auto max-w-xs rounded-2xl border border-white bg-white p-4 shadow-lg shadow-orange-900/10 sm:p-5">
                            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
                              <UserRound className="h-5 w-5" />
                            </div>
                            <h4 className="mt-3 text-center text-sm font-bold text-slate-900">
                              Welcome back
                            </h4>
                            <p className="mt-1 text-center text-[10px] text-slate-500">
                              Sign in to continue to the shop
                            </p>
                            <div className="mt-4 rounded-lg border border-slate-200 px-3 py-2.5">
                              <p className="text-[9px] font-medium text-slate-400">
                                Mobile number
                              </p>
                              <p className="mt-1 text-xs font-semibold tracking-wider text-slate-700">
                                +91 ••••• ••210
                              </p>
                            </div>
                            <div className="mt-2 rounded-lg border border-slate-200 px-3 py-2.5">
                              <p className="text-[9px] font-medium text-slate-400">
                                One-time password
                              </p>
                              <p className="mt-1 text-sm font-bold tracking-[0.3em] text-slate-700">
                                ● ● ● ●
                              </p>
                            </div>
                            <div className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 text-[10px] font-bold text-white">
                              Verify &amp; sign in
                              <ArrowRight className="h-3 w-3" />
                            </div>
                          </div>
                        </div>
                      ) : detailsFeature.key === "invoices" ? (
                        <div className="mt-3 rounded-xl bg-slate-100 p-3 sm:p-5">
                          <div className="mx-auto max-w-sm rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="flex items-center justify-between border-b border-dashed pb-3">
                              <div>
                                <p className="text-[9px] font-bold uppercase tracking-widest text-primary">
                                  Sample business
                                </p>
                                <p className="mt-1 text-sm font-bold text-slate-900">
                                  Tax invoice
                                </p>
                              </div>
                              <ReceiptText className="h-7 w-7 text-primary" />
                            </div>
                            <div className="flex justify-between py-3 text-[10px]">
                              <span className="text-slate-500">Invoice</span>
                              <span className="font-semibold text-slate-800">
                                INV-DEMO-001
                              </span>
                            </div>
                            <div className="space-y-2 border-y border-slate-100 py-3 text-[10px]">
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-600">
                                  Linen summer shirt × 1
                                </span>
                                <span className="font-medium">₹1,299</span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-600">Delivery</span>
                                <span className="font-medium">₹49</span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between pt-3">
                              <span className="text-xs font-bold text-slate-800">
                                Total paid
                              </span>
                              <span className="text-base font-extrabold text-slate-900">
                                ₹1,348
                              </span>
                            </div>
                            <div className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-green-50 py-2 text-[10px] font-semibold text-green-700">
                              <Check className="h-3.5 w-3.5" />
                              Ready to share by WhatsApp or email
                            </div>
                          </div>
                        </div>
                      ) : detailsFeature.key === "customers" ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <div className="flex items-center justify-between gap-2 border-b bg-slate-50 p-3">
                            <div>
                              <p className="text-xs font-bold text-slate-800">
                                Customers
                              </p>
                              <p className="mt-0.5 text-[9px] text-slate-500">
                                Everyone who orders or books, together in one
                                place
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-[9px] font-semibold text-white">
                              <UserPlus className="h-3 w-3" />
                              Add customer
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 p-2.5">
                            {[
                              ["128", "Total customers"],
                              ["42", "With wallet"],
                              ["16", "New this month"],
                            ].map(([value, label]) => (
                              <div
                                key={label}
                                className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                              >
                                <p className="text-sm font-extrabold text-slate-900">
                                  {value}
                                </p>
                                <p className="mt-0.5 truncate text-[9px] text-slate-500">
                                  {label}
                                </p>
                              </div>
                            ))}
                          </div>
                          <div className="mx-2.5 mb-2 overflow-hidden rounded-lg border border-slate-100">
                            <div className="hidden grid-cols-[1.4fr_1fr_0.7fr_0.6fr] gap-2 bg-slate-50 px-3 py-2 text-[8px] font-bold uppercase tracking-wide text-slate-400 sm:grid">
                              <span>Customer profile</span>
                              <span>Recent activity</span>
                              <span>Orders &amp; spend</span>
                              <span>Wallet</span>
                            </div>
                            {preview.rows.map(
                              ([name, detail, status, icon], index) => {
                                const CustomerIcon = ICONS[icon] || Contact;

                                return (
                                  <div
                                    key={name}
                                    className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-slate-100 px-3 py-2 sm:grid-cols-[1.4fr_1fr_0.7fr_0.6fr]"
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <span
                                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${["bg-sky-500", "bg-violet-500", "bg-primary/50"][index]}`}
                                      >
                                        {index + 1}
                                      </span>
                                      <span className="min-w-0">
                                        <span className="block truncate text-[10px] font-bold text-slate-800">
                                          {name}
                                        </span>
                                        <span className="block truncate text-[9px] text-slate-500">
                                          +91 ••••• ••
                                          {index === 0
                                            ? "2410"
                                            : index === 1
                                              ? "5832"
                                              : "9175"}
                                        </span>
                                      </span>
                                    </div>
                                    <span className="hidden truncate text-[9px] text-slate-500 sm:flex sm:items-center sm:gap-1">
                                      <CustomerIcon className="h-3 w-3" />
                                      {detail}
                                    </span>
                                    <span className="hidden text-[9px] text-slate-600 sm:block">
                                      {index + 2} orders · ₹
                                      {(3200 + index * 850).toLocaleString(
                                        "en-IN",
                                      )}
                                    </span>
                                    <span className="flex items-center justify-end gap-1 text-[9px] font-semibold text-emerald-700 sm:justify-start">
                                      <Wallet className="h-3 w-3" />₹
                                      {index === 1
                                        ? "0"
                                        : `${250 + index * 100}`}
                                    </span>
                                    <span className="col-span-2 truncate text-[9px] text-slate-500 sm:hidden">
                                      {status} · {detail}
                                    </span>
                                  </div>
                                );
                              },
                            )}
                          </div>
                          <div className="flex items-center justify-between border-t bg-slate-50 px-3 py-2 text-[9px] text-slate-500">
                            <span>Showing sample customer records</span>
                            <span>Search · Export</span>
                          </div>
                        </div>
                      ) : detailsFeature.key === "teams" ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <div className="grid grid-cols-3 border-b bg-slate-50 p-1 text-center text-[9px] font-semibold">
                            <span className="rounded-md bg-slate-900 px-2 py-1.5 text-white">
                              Members &amp; roles
                            </span>
                            <span className="px-2 py-1.5 text-slate-500">
                              Shifts
                            </span>
                            <span className="px-2 py-1.5 text-slate-500">
                              Attendance
                            </span>
                          </div>
                          <div className="flex items-center justify-between px-3 py-2.5">
                            <div>
                              <p className="text-xs font-bold text-slate-800">
                                Your team
                              </p>
                              <p className="text-[9px] text-slate-500">
                                2 staff · 1 manager
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1.5 text-[9px] font-semibold text-white">
                              <UserPlus className="h-3 w-3" /> Add member
                            </span>
                          </div>
                          {[
                            ["Owner", "Full business access", true],
                            [
                              "Team member 01",
                              "Sales associate · On shift",
                              false,
                            ],
                          ].map(([name, role, owner], index) => (
                            <div
                              key={name}
                              className="mx-2.5 flex items-center gap-2.5 border-t border-slate-100 px-2 py-2"
                            >
                              <span
                                className={`flex h-7 w-7 items-center justify-center rounded-full text-[9px] font-bold text-white ${owner ? "bg-primary/50" : "bg-violet-500"}`}
                              >
                                {owner ? "O" : "T"}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[10px] font-bold text-slate-800">
                                  {name}
                                </span>
                                <span className="block truncate text-[9px] text-slate-500">
                                  {role}
                                </span>
                              </span>
                              <span
                                className={`rounded-full px-2 py-1 text-[8px] font-semibold ${owner ? "bg-amber-50 text-amber-700" : "bg-green-50 text-green-700"}`}
                              >
                                {owner ? "OWNER" : "ON SHIFT"}
                              </span>
                              <Settings2 className="h-3.5 w-3.5 text-slate-400" />
                            </div>
                          ))}
                          <div className="mx-2.5 mb-2.5 mt-2 overflow-hidden rounded-lg border border-slate-100">
                            <div className="grid grid-cols-[1fr_repeat(3,34px)] bg-slate-50 px-2 py-1.5 text-[8px] font-bold uppercase text-slate-400">
                              <span>Feature access</span>
                              <span className="text-center">View</span>
                              <span className="text-center">Edit</span>
                              <span className="text-center">Add</span>
                            </div>
                            {[
                              "Orders & appointments",
                              "Products & categories",
                              "Customers",
                            ].map((item, index) => (
                              <div
                                key={item}
                                className="grid grid-cols-[1fr_repeat(3,34px)] items-center border-t border-slate-100 px-2 py-1.5 text-[9px] text-slate-600"
                              >
                                <span>{item}</span>
                                {[0, 1, 2].map((permission) => (
                                  <span
                                    key={permission}
                                    className="flex justify-center"
                                  >
                                    <span
                                      className={`h-3 w-3 rounded-sm border ${permission === 0 || (index === 1 && permission === 1) ? "border-primary bg-primary/50" : "border-slate-300 bg-white"}`}
                                    >
                                      {(permission === 0 ||
                                        (index === 1 && permission === 1)) && (
                                        <Check className="h-3 w-3 text-white" />
                                      )}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : detailsFeature.key === "multiOutlet" ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
                            <span>
                              <span className="block text-xs font-bold text-slate-800">
                                Your outlets
                              </span>
                              <span className="mt-0.5 block text-[9px] text-slate-500">
                                All locations managed in one account
                              </span>
                            </span>
                            <span className="rounded-md bg-primary px-2 py-1.5 text-[9px] font-semibold text-white">
                              + Add outlet
                            </span>
                          </div>
                          <div className="p-2.5">
                            {preview.rows.map(
                              ([name, detail, status], index) => (
                                <div
                                  key={name}
                                  className="flex items-center gap-2.5 border-b border-slate-100 px-1.5 py-3 last:border-0"
                                >
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${index === 0 ? "bg-primary/5 text-primary" : "bg-slate-100 text-slate-500"}`}
                                  >
                                    <Store className="h-4 w-4" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5">
                                      <span className="truncate text-xs font-bold text-slate-800">
                                        {name}
                                      </span>
                                      {index === 0 && (
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-semibold text-slate-500">
                                          MAIN
                                        </span>
                                      )}
                                    </span>
                                    <span className="mt-1 flex items-center gap-1 truncate text-[9px] text-slate-500">
                                      <MapPin className="h-3 w-3 shrink-0" />
                                      {detail}
                                    </span>
                                  </span>
                                  <span
                                    className={`rounded-md px-2 py-1 text-[9px] font-semibold ${status === "Open" ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-600"}`}
                                  >
                                    {status}
                                  </span>
                                  <Settings2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                </div>
                              ),
                            )}
                          </div>
                          <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-[9px] text-slate-500">
                            <span>Branches stay connected to one business</span>
                            <span className="font-semibold text-primary">
                              3 locations
                            </span>
                          </div>
                        </div>
                      ) : detailsFeature.key === "customerWallet" ? (
                        <div className="mt-3 space-y-2.5">
                          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950 p-4 text-white shadow-md">
                            <span className="absolute -right-7 -top-10 h-32 w-32 rounded-full bg-orange-400/20 blur-2xl" />
                            <div className="relative flex items-start justify-between">
                              <span>
                                <span className="block text-[9px] font-semibold uppercase tracking-widest text-primary/30">
                                  Customer wallet
                                </span>
                                <span className="mt-2 block text-2xl font-extrabold">
                                  ₹1,250
                                </span>
                                <span className="mt-1 block text-[9px] text-white/60">
                                  Sample customer balance
                                </span>
                              </span>
                              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
                                <Wallet className="h-5 w-5 text-primary/30" />
                              </span>
                            </div>
                            <div className="relative mt-4 flex items-center justify-between border-t border-white/15 pt-3">
                              <span className="flex items-center gap-1.5 text-[10px] text-white/80">
                                <Star className="h-3.5 w-3.5 text-amber-300" />
                                120 loyalty points
                              </span>
                              <span className="rounded-md bg-white/10 px-2 py-1 text-[9px] font-semibold">
                                View rewards
                              </span>
                            </div>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <div className="flex items-center justify-between">
                              <span>
                                <span className="block text-[10px] font-bold text-slate-800">
                                  Loyalty progress
                                </span>
                                <span className="mt-0.5 block text-[9px] text-slate-500">
                                  Earn points when orders are completed
                                </span>
                              </span>
                              <span className="text-[9px] font-bold text-primary">
                                120 / 200 pts
                              </span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full w-3/5 rounded-full bg-primary text-primary-foreground" />
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[9px] text-slate-500">
                              <span>₹1 spent = 1 point</span>
                              <span>80 points to next reward</span>
                            </div>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white">
                            <div className="border-b bg-slate-50 px-3 py-2 text-[10px] font-bold text-slate-700">
                              Recent wallet activity
                            </div>
                            {[
                              [
                                "Order reward",
                                "Points earned today",
                                "+25 pts",
                                Star,
                              ],
                              [
                                "Wallet top-up",
                                "Added to customer wallet",
                                "+₹500",
                                Wallet,
                              ],
                            ].map(([title, detail, amount, ActivityIcon]) => (
                              <div
                                key={title}
                                className="flex items-center gap-2.5 border-b border-slate-100 px-3 py-2.5 last:border-0"
                              >
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/5 text-primary">
                                  <ActivityIcon className="h-3.5 w-3.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-[10px] font-semibold text-slate-800">
                                    {title}
                                  </span>
                                  <span className="block text-[9px] text-slate-500">
                                    {detail}
                                  </span>
                                </span>
                                <span className="text-[10px] font-bold text-green-700">
                                  {amount}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : detailsFeature.key === "membership" ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                          <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
                            <span>
                              <span className="block text-xs font-bold text-slate-800">
                                Membership plans
                              </span>
                              <span className="mt-0.5 block text-[9px] text-slate-500">
                                Create paid plans and reward your regulars
                              </span>
                            </span>
                            <span className="rounded-md bg-primary px-2 py-1.5 text-[9px] font-semibold text-white">
                              + Create plan
                            </span>
                          </div>
                          <div className="grid gap-2 p-2.5 sm:grid-cols-2">
                            <div className="relative overflow-hidden rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-3">
                              <span className="absolute -right-5 -top-5 h-16 w-16 rounded-full bg-amber-100/80" />
                              <div className="relative flex items-center justify-between">
                                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-white">
                                  <Crown className="h-4 w-4" />
                                </span>
                                <span className="rounded-full bg-amber-100 px-2 py-1 text-[8px] font-bold text-amber-800">
                                  POPULAR
                                </span>
                              </div>
                              <p className="relative mt-3 text-xs font-extrabold text-slate-900">
                                Gold membership
                              </p>
                              <p className="mt-1 text-[9px] text-slate-500">
                                For customers who visit often
                              </p>
                              <p className="mt-3 text-lg font-extrabold text-slate-900">
                                ₹499
                                <span className="text-[9px] font-medium text-slate-500">
                                  {" "}
                                  / month
                                </span>
                              </p>
                              <div className="mt-2 flex items-center gap-1 text-[9px] font-semibold text-green-700">
                                <Check className="h-3 w-3" />
                                10% off eligible orders
                              </div>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-3">
                              <div className="flex items-center justify-between">
                                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                  <Crown className="h-4 w-4" />
                                </span>
                                <span className="rounded-full bg-green-50 px-2 py-1 text-[8px] font-bold text-green-700">
                                  ACTIVE
                                </span>
                              </div>
                              <p className="mt-3 text-xs font-extrabold text-slate-900">
                                Member benefit
                              </p>
                              <p className="mt-1 text-[9px] text-slate-500">
                                Discount applies at checkout
                              </p>
                              <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2">
                                <span className="text-[9px] text-slate-500">
                                  Sample member
                                </span>
                                <span className="text-[10px] font-bold text-primary">
                                  10% off
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="mx-2.5 mb-2.5 flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-[9px] text-violet-800">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            Members see their benefits when they sign in and
                            shop
                          </div>
                        </div>
                      ) : detailsFeature.key === "coupons" ? (
                        <div className="mt-3 space-y-2.5">
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                            <div className="flex items-center justify-between border-b px-3 py-2.5">
                              <span>
                                <span className="block text-xs font-bold text-slate-800">
                                  Referral rewards
                                </span>
                                <span className="mt-0.5 block text-[9px] text-slate-500">
                                  Reward customers for inviting friends
                                </span>
                              </span>
                              <span className="rounded-full bg-green-50 px-2 py-1 text-[9px] font-bold text-green-700">
                                PROGRAM ON
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 p-2.5">
                              {[
                                ["Referrer reward", "₹50 wallet credit"],
                                ["Friend reward", "₹50 wallet credit"],
                                ["Qualifies on", "Completed order"],
                                ["Referral window", "30 days"],
                              ].map(([label, value]) => (
                                <div
                                  key={label}
                                  className="rounded-lg border border-slate-100 bg-slate-50 p-2"
                                >
                                  <p className="text-[9px] text-slate-500">
                                    {label}
                                  </p>
                                  <p className="mt-1 text-[10px] font-bold text-slate-800">
                                    {value}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              [UserPlus, "1", "Referral shared"],
                              [ShoppingBag, "1", "Order completed"],
                              [Wallet, "₹50", "Paid to wallet"],
                            ].map(([MetricIcon, value, label], index) => (
                              <div
                                key={label}
                                className="rounded-xl border border-slate-200 bg-white p-2.5"
                              >
                                <MetricIcon
                                  className={`h-3.5 w-3.5 ${["text-primary", "text-violet-600", "text-green-600"][index]}`}
                                />
                                <p className="mt-1 text-sm font-extrabold text-slate-900">
                                  {value}
                                </p>
                                <p className="mt-0.5 text-[8px] leading-3 text-slate-500">
                                  {label}
                                </p>
                              </div>
                            ))}
                          </div>
                          <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 px-3 py-2.5 text-[9px] text-green-800">
                            <Check className="h-3.5 w-3.5 shrink-0" />
                            Wallet credit is paid only after the friend
                            completes a qualifying order
                          </div>
                        </div>
                      ) : isBooking ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-100 bg-white">
                          <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
                            <span className="text-xs font-bold text-slate-800">
                              Today&apos;s schedule
                            </span>
                            <span className="text-[10px] font-medium text-slate-500">
                              3 sample bookings
                            </span>
                          </div>
                          <div className="space-y-2 p-2.5 sm:p-3">
                            {preview.rows.map(
                              ([name, detail, status, icon], index) => {
                                const SlotIcon = ICONS[icon] || CalendarClock;
                                const slotColors = [
                                  "border-l-orange-400 bg-primary/5/70",
                                  "border-l-violet-400 bg-violet-50/70",
                                  "border-l-green-400 bg-green-50/70",
                                ];

                                return (
                                  <div
                                    key={name}
                                    className={`flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 ${slotColors[index]}`}
                                  >
                                    <span className="w-14 shrink-0 text-[10px] font-bold text-slate-700">
                                      {index === 0
                                        ? "9:30 AM"
                                        : index === 1
                                          ? "11:00 AM"
                                          : "1:30 PM"}
                                    </span>
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-sm">
                                      <SlotIcon className="h-4 w-4" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-xs font-bold text-slate-800">
                                        {name}
                                      </span>
                                      <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                                        {detail}
                                      </span>
                                    </span>
                                    <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[9px] font-semibold text-slate-600">
                                      {status}
                                    </span>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        </div>
                      ) : detailsFeature.key === "inventory" ? (
                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-100 bg-white">
                          <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
                            <span className="text-xs font-bold text-slate-800">
                              Stock health
                            </span>
                            <span className="flex items-center text-[10px] font-semibold text-primary">
                              6 need attention
                            </span>
                          </div>
                          <div className="space-y-3 p-3">
                            {preview.rows.map(
                              ([name, detail, value, icon], index) => {
                                const StockIcon = ICONS[icon] || Package;
                                const barColors = [
                                  "bg-green-500",
                                  "bg-primary/50",
                                  "bg-sky-500",
                                ];
                                const widths = ["w-3/4", "w-1/4", "w-1/2"];

                                return (
                                  <div key={name}>
                                    <div className="flex items-center gap-2">
                                      <StockIcon className="h-4 w-4 shrink-0 text-slate-400" />
                                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">
                                        {name}
                                      </span>
                                      <span
                                        className={`text-[10px] font-bold ${index === 1 ? "text-primary" : "text-slate-600"}`}
                                      >
                                        {value}
                                      </span>
                                    </div>
                                    <div className="ml-6 mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                      <div
                                        className={`h-full rounded-full ${barColors[index]} ${widths[index]}`}
                                      />
                                    </div>
                                    <p className="ml-6 mt-1 text-[9px] text-slate-500">
                                      {detail}
                                    </p>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        </div>
                      ) : isRelationshipFeature ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          {preview.rows.map(
                            ([title, detail, value, icon], index) => {
                              const StepIcon = ICONS[icon] || Gift;
                              const stepColors = [
                                "bg-primary/5 text-primary",
                                "bg-violet-50 text-violet-600",
                                "bg-green-50 text-green-600",
                              ];

                              return (
                                <div
                                  key={title}
                                  className="relative rounded-xl border border-slate-100 bg-white p-3 shadow-sm"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-50 to-white text-slate-700 shadow-sm">
                                      <StepIcon className="h-4 w-4" />
                                    </span>
                                    <span
                                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${stepColors[index]}`}
                                    >
                                      {index + 1}
                                    </span>
                                  </div>
                                  <p className="mt-3 text-xs font-bold text-slate-800">
                                    {title}
                                  </p>
                                  <p className="mt-1 min-h-8 text-[10px] leading-4 text-slate-500">
                                    {detail}
                                  </p>
                                  <p className="mt-2 inline-flex rounded-full bg-slate-50 px-2 py-1 text-[9px] font-semibold text-slate-700">
                                    {value}
                                  </p>
                                </div>
                              );
                            },
                          )}
                        </div>
                      ) : (
                        <div className="mt-3 overflow-hidden rounded-lg border border-slate-100">
                          <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2">
                            <span className="text-xs font-bold text-slate-700">
                              {detailsFeature.key === "teams"
                                ? "Team members"
                                : detailsFeature.key === "multiOutlet"
                                  ? "Your outlets"
                                  : detailsFeature.key === "customerLogin"
                                    ? "Sign in securely"
                                    : "Recent activity"}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400">
                              SAMPLE
                            </span>
                          </div>
                          <div className="divide-y divide-slate-100">
                            {preview.rows.map(
                              ([title, detail, value, icon], index) => {
                                const RowIcon = ICONS[icon] || Sparkles;

                                return (
                                  <div
                                    key={title}
                                    className="flex items-center gap-3 px-3 py-3"
                                  >
                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary">
                                      <RowIcon className="h-4 w-4" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-xs font-semibold text-slate-800">
                                        {title}
                                      </p>
                                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                                        {detail}
                                      </p>
                                    </div>
                                    <span className="shrink-0 rounded-md bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600">
                                      {value}
                                    </span>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </section>

            <div className="mb-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Start here · Understand the value
              </p>
              <section className="rounded-2xl border border-primary/10 bg-primary/5/70 p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  <Lightbulb className="h-4 w-4 text-primary" />
                  The business result
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  {getFeatureGuide(detailsFeature).helps}
                </p>
              </section>
              <section className="rounded-2xl border p-4">
                <h3 className="text-sm font-bold">
                  Is this right for my business?
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  {getFeatureGuide(detailsFeature).bestFor}
                </p>
              </section>
            </div>

            <div className="space-y-4">
              <section className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <h3 className="text-sm font-bold">
                  How this works in real life
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  {getFeatureGuide(detailsFeature).example}
                </p>
              </section>

              {FEATURES[detailsFeature.key]?.requires && (
                <p className="rounded-xl border bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                  <span className="font-bold text-slate-800">
                    Before you add it:
                  </span>{" "}
                  This feature requires{" "}
                  {getRequirementLabels(detailsFeature.key).join(" and ")} to be
                  active.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p className="text-xs leading-5 text-muted-foreground">
                  {detailsFeature.state === "active"
                    ? "This feature is active on your account."
                    : detailsFeature.state === "pending"
                      ? "Your payment is awaiting confirmation."
                      : pendingRequest
                        ? "You can add this feature and pay for it while other features are awaiting confirmation."
                      : Number(detailsFeature.yearlyPrice || 0) <= 0
                        ? "Already included with your account."
                        : "You can review the total and payment details before submitting."}
                </p>
                {detailsFeature.key === "customerLogin" ? (
                  <Button variant="outline" onClick={closeDetails}>
                    Got it
                  </Button>
                ) : detailsFeature.state === "active" ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      replaceTopBackLayer(
                        () => setManageKey(""),
                        "features-manage",
                      );
                      setManageKey(detailsFeature.key);
                      setDetailsFeature(null);
                    }}
                  >
                    <Settings2 className="mr-1.5 h-4 w-4" />
                    Manage feature
                  </Button>
                ) : detailsFeature.state === "pending" ? (
                  <Button variant="outline" disabled>
                    <Clock3 className="mr-1.5 h-4 w-4" />
                    Awaiting approval
                  </Button>
                ) : (
                  <Button
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                    onClick={() => {
                      toggleSelect(detailsFeature.key);
                      closeDetails();
                    }}
                  >
                    {selected.includes(detailsFeature.key) ? (
                      <>
                        <X className="mr-1.5 h-4 w-4" />
                        Remove from request
                      </>
                    ) : (
                      <>
                        Add to request
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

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

      {selected.length > 0 && !checkoutMode && (
        <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-white/10 bg-slate-950/95 px-4 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] pt-3 text-white shadow-[0_-8px_30px_rgba(15,23,42,0.25)] backdrop-blur sm:bottom-4 sm:left-auto sm:right-6 sm:w-[min(100%_-_3rem,28rem)] sm:rounded-2xl sm:border sm:border-slate-800 sm:px-4 sm:py-3 sm:pb-3">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">
                {selected.length} feature{selected.length === 1 ? "" : "s"}{" "}
                selected
              </p>
              <p className="text-xs text-white/60">
                {coupon ? (
                  <>
                    <span className="mr-1 line-through">{inr(total)}</span>
                    Total:{" "}
                    <span className="font-bold text-white">{inr(payable)}</span>
                  </>
                ) : (
                  <>
                    Total:{" "}
                    <span className="font-bold text-white">{inr(total)}</span>
                  </>
                )}{" "}
                · yearly
              </p>
            </div>
            {pendingRequest && selected.length === 0 ? (
              <Button
                type="button"
                variant="outline"
                className="shrink-0 rounded-xl font-bold"
                onClick={openAwaitingFeatures}
              >
                <Clock3 className="mr-1.5 h-4 w-4" />
                View awaiting features
              </Button>
            ) : (
              <Button
                className="shrink-0 rounded-xl font-bold shadow-sm"
                onClick={openCheckout}
              >
                Go to checkout
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Billing note */}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        Prices are per year. Need help with payments? Contact support.
      </p>
      {confirmDialog}
    </div>
  );
}

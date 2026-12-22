import WalletPanel from "@/components/business/wallet/WalletPanel";
import MembershipPanel from "@/components/business/membership/MembershipPanel";
import CouponPanel from "@/components/business/coupons/CouponPanel";
import SeoPanel from "@/components/business/seo/SeoPanel";

export const CHECKOUT_FEATURES_PARAM = "checkoutFeatures";

/*
 * Features most businesses add first, whatever their industry. These are the
 * "Recommended for you" picks on the Discover tab. The tenant's own industry
 * recommendations (lib/business/industry-setup.js `recommendedFeatures`) are shown in a
 * separate section and take precedence, so a feature never appears twice.
 */
export const POPULAR_FEATURE_KEYS = [
  "customers",
  "invoices",
  "inventory",
  "bookings",
  "premiumStorefront",
  "catalog250",
  "seo",
];

export const FEATURE_CATEGORIES = [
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
      "seo",
    ],
  },
  {
    key: "customers",
    label: "Customer growth",
    description: "Build loyalty, offer memberships, and encourage referrals.",
    featureKeys: ["customers", "customerWallet", "membership", "coupons", "customerQr"],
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
    featureKeys: ["bookings", "teams", "biometricAttendance", "multiOutlet"],
  },
];

/*
 * Features that own configuration, not just an on/off switch.
 *
 * Customer Wallet, Membership and Referral Rewards are dependent on the
 * customer feature set, so their setup lives here beside the activation that
 * unlocks them - the Manage panel on the feature card opens the matching panel
 * below the grid. Keys must match the catalog in lib/business/modules.js.
 */
export const CONFIGURABLE = {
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
  seo: {
    label: "Search settings",
    Component: SeoPanel,
  },
};

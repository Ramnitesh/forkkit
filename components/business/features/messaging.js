// Solution-led merchandising: lead with the merchant outcome, while retaining
// the actual feature name so existing customers can still recognize the tool.
export const FEATURE_MESSAGING = {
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
  customerQr: {
    title: "Find Customers with One Scan",
    benefit:
      "Add a customer to a POS bill with one scan. No need to say a phone number out loud at the counter.",
  },
  biometricAttendance: {
    title: "Attendance That Cannot Be Faked",
    benefit:
      "Staff punch in on a fingerprint device at your outlet. No buddy punching, no check-ins from home.",
  },
  seo: {
    title: "Get Found on Google",
    benefit:
      "Put your store and products in front of people searching for what you sell.",
  },
};

export function getFeatureMessaging(feature) {
  return (
    FEATURE_MESSAGING[feature.key] || {
      title: `Make ${feature.label} Work Harder for Your Business`,
      benefit: feature.description,
    }
  );
}

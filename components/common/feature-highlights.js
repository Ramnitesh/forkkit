import {
  Boxes,
  Building2,
  CalendarClock,
  Contact,
  Crown,
  Gift,
  Package,
  ReceiptText,
  RotateCcw,
  ScanLine,
  ShoppingBag,
  Store,
  Users,
  Wallet,
} from "lucide-react";

/* [icon, label, text] for every feature; a business type can reword any of them. */
const FEATURES = {
  storefront: [Store, "Storefront", "Your own online store with OTP customer login"],
  catalog: [Package, "Catalog", "Categories, prices and photos in one place"],
  orders: [ShoppingBag, "Orders", "Take online and counter orders in one place"],
  pos: [ScanLine, "POS & Barcode", "Scan, bill and print barcode labels"],
  bookings: [CalendarClock, "Bookings", "Appointments, tables, rooms and seats"],
  returns: [RotateCcw, "Returns", "Accept and track product returns"],
  inventory: [Boxes, "Inventory", "Stock levels, low-stock alerts and expiry"],
  customers: [Contact, "Customers", "Everyone who orders or books, saved automatically"],
  wallet: [Wallet, "Wallet", "Wallet top-ups and loyalty points"],
  membership: [Crown, "Membership", "Paid plans with member discounts"],
  referrals: [Gift, "Referrals", "Reward customers who bring their friends"],
  invoices: [ReceiptText, "Invoices", "Automatic invoices on WhatsApp and email"],
  team: [Users, "Team", "Staff logins, roles, shifts and attendance"],
  outlets: [Building2, "Multi-Outlet", "Run every branch from one business"],
};

const GENERAL = [
  "storefront", "orders", "pos", "bookings", "inventory", "customers",
  "wallet", "membership", "referrals", "invoices", "team", "outlets",
];

/* Shared by every business type, after the features that differ. */
const COMMON = ["customers", "wallet", "membership", "referrals", "invoices", "team", "outlets"];

const BILLING = ["POS Billing", "Bill walk-in customers at the counter"];

const KINDS = {
  dining: {
    types: ["restaurant", "cafe"],
    keys: ["storefront", "catalog", "orders", "bookings", "pos", "inventory"],
    copy: {
      catalog: ["Digital Menu", "Dishes, add-ons and prices customers can browse"],
      orders: ["Orders", "Delivery, pickup and dine-in orders in one place"],
      bookings: ["Table Bookings", "Customers reserve a table from your storefront"],
      pos: ["POS Billing", "Bill dine-in and takeaway orders at the counter"],
    },
  },
  food: {
    types: ["bakery", "tiffin", "tiffin_service", "cloud_kitchen", "ice_cream", "fresh_market"],
    keys: ["storefront", "catalog", "orders", "pos", "inventory"],
    copy: {
      catalog: ["Menu", "Items, sizes, add-ons and prices"],
      orders: ["Orders", "Delivery and pickup orders in one place"],
    },
  },
  retail: {
    types: ["retail", "boutique", "florist", "florist_shop", "stationery", "local_shop", "gift_shop", "home_decor"],
    keys: ["storefront", "catalog", "orders", "pos", "inventory", "returns"],
    copy: {
      catalog: ["Products", "Categories, photos, prices and variants"],
      orders: ["Orders", "Delivery and pickup orders in one place"],
    },
  },
  beauty: {
    types: ["salon", "spa", "pet_grooming", "clinic"],
    keys: ["storefront", "catalog", "bookings", "pos"],
    copy: {
      catalog: ["Services", "Your service menu with prices"],
      bookings: ["Appointments", "Customers book a time slot online"],
      pos: BILLING,
    },
  },
  gym: {
    types: ["gym"],
    keys: ["storefront", "catalog", "bookings", "pos"],
    copy: {
      catalog: ["Services", "Your sessions and packages with prices"],
      bookings: ["Bookings", "Members book sessions and slots online"],
      pos: BILLING,
    },
  },
  coworking: {
    types: ["coworking"],
    keys: ["storefront", "catalog", "bookings", "pos"],
    copy: {
      catalog: ["Services", "Your plans and add-ons with prices"],
      bookings: ["Desks & Rooms", "Customers reserve desks and meeting rooms"],
      pos: BILLING,
    },
  },
  stay: {
    types: ["hotel", "guest_house"],
    keys: ["storefront", "bookings", "catalog", "orders", "pos"],
    copy: {
      bookings: ["Room Bookings", "Guests reserve rooms from your storefront"],
      catalog: ["Food Menu", "Dishes and room service items"],
      orders: ["Food Orders", "Food and room service orders in one place"],
      pos: ["POS Billing", "Bill guests at the front desk"],
    },
  },
  services: {
    types: ["laundry", "local_services"],
    keys: ["storefront", "catalog", "orders", "bookings", "pos"],
    copy: {
      catalog: ["Price List", "Your services and rates"],
      orders: ["Orders", "Pickup and delivery orders in one place"],
      bookings: ["Bookings", "Customers book a visit or pickup slot"],
      pos: BILLING,
    },
  },
};

function toHighlight(key, copy = {}) {
  const [icon, label, text] = FEATURES[key];
  const [ownLabel = label, ownText = text] = copy[key] || [];
  return { key, icon, label: ownLabel, text: ownText };
}

/* The industry is the narrower of the two, so it is matched first. */
function findKind(tenant) {
  for (const value of [tenant?.industry, tenant?.template]) {
    const type = String(value || "").toLowerCase().replace(/-/g, "_");
    const kind = Object.values(KINDS).find((entry) => entry.types.includes(type));
    if (kind) return kind;
  }
  return null;
}

/*
 * For the app loader, which appears before the business is known. Static on
 * purpose: nothing has been fetched yet.
 */
export const FEATURE_HIGHLIGHTS = GENERAL.map((key) => toHighlight(key));

/* The features that make sense for one business, for the feature story. */
export function getBusinessHighlights(tenant) {
  const kind = findKind(tenant);
  if (!kind) return FEATURE_HIGHLIGHTS;
  return [...kind.keys, ...COMMON].map((key) => toHighlight(key, kind.copy));
}

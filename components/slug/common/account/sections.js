import { UserRound, Wallet, Package, Crown, Gift, MapPin } from "lucide-react";
import { isServiceTemplate } from "@/lib/catalog/product-types";

/*
 * Account tabs. Declared at module level so the `?tab=` deep link below
 * can validate against the same source of truth as the tab strip.
 *
 * "Membership" and "Coupons" are the long labels, so the strip scrolls
 * horizontally on narrow screens rather than squeezing every label into one
 * row until they truncate to nothing.
 */
export const PROFILE_TAB_KEY = "profile";

/*
 * The account's own sections. Declared at module level so the `?tab=` deep
 * link, the segmented control and the More sheet's shortcuts all validate
 * against one source of truth.
 *
 * Profile is a first-class entry now that the account screen no longer has a
 * header avatar of its own: the top-right profile badge belongs to the global
 * storefront chrome, so the sign-out control and the editable fields need a
 * visible home in the strip instead.
 */
export const ACCOUNT_TABS = [
  { key: "orders", label: "Orders", icon: Package },
  { key: "wallet", label: "Wallet", icon: Wallet },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "coupons", label: "Refer & Earn", icon: Gift },
  { key: "addresses", label: "Manage Address", icon: MapPin },
  { key: PROFILE_TAB_KEY, label: "Profile", icon: UserRound },
];

/* Everything `?tab=` will accept. */
export const VALID_TAB_KEYS = ACCOUNT_TABS.map((t) => t.key);

/*
 * The menu list, with its first entry relabelled for booking businesses.
 *
 * Orders and bookings are the same `/api/customer/orders` data - the order row
 * carries a `mode` - so a salon/spa reads "Bookings" where a shop reads
 * "Orders". Keeping the key `orders` means the `?tab=` deep link, the API and
 * the extracted sections never change; only the label does.
 */
export function getAccountSections(template) {
  const isService = isServiceTemplate(template);

  return ACCOUNT_TABS.map((section) =>
    section.key === "orders"
      ? { ...section, label: isService ? "Bookings" : "Orders" }
      : section,
  );
}

/*
 * The same list, minus Profile.
 *
 * The menu's identity card now carries an "Edit profile" action, so the menu
 * itself no longer lists Profile as a row. Profile stays in ACCOUNT_TABS (and
 * so in `?tab=` and the section sheet's heading) - only the menu's copy drops
 * it, which is why this is a filter rather than an edit to the source list.
 */
export function getMenuSections(template) {
  return getAccountSections(template).filter(
    (section) => section.key !== PROFILE_TAB_KEY,
  );
}

/* The label for one section key, relabelled for booking businesses. */
export function getAccountSectionLabel(key, template) {
  return (
    getAccountSections(template).find((section) => section.key === key)
      ?.label || "Account"
  );
}

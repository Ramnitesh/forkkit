"use client";

/*
 * Referral Rewards gets a page of its own, unlike Wallet and Membership.
 *
 * Those two are pure configuration - you set them once and forget them, so
 * their setup lives in the `customerWallet` / `membership` Manage panel on the
 * Feature page and that is the only way in.
 *
 * A referral program is not just configuration. The list of who shared with whom,
 * which ones are still waiting on a first order, and how much has been paid out
 * is something a business checks every day, so it gets a nav entry and a
 * bookmarkable route. The referral panel still renders the settings form at the top,
 * so this page and the Manage panel stay the same surface rather than two
 * places that can drift apart.
 */

import CouponPanel from "@/components/business/coupons/CouponPanel";

export default function BusinessCouponsPage() {
  return <CouponPanel />;
}

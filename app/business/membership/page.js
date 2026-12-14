"use client";

/*
 * Membership is configured on the Feature page now - the `membership`
 * feature's Manage panel renders MembershipPanel. This route is kept as a
 * thin wrapper so existing bookmarks and shared links keep working.
 */

import MembershipPanel from "@/components/business/membership/MembershipPanel";

export default function BusinessMembershipPage() {
  return <MembershipPanel />;
}
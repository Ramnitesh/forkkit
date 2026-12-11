"use client";

/*
 * Membership is configured on the Feature page now - the `membership`
 * feature's Manage panel renders MembershipPanel. This route is kept as a
 * thin wrapper so existing bookmarks and shared links keep working.
 *
 * The implementation lives in ./membership/ and is re-exported here so the
 * historical import path keeps resolving.
 */

export { default } from "./membership/MembershipPanel";

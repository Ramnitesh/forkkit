"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { UserRound } from "lucide-react";

import { getTenantUrl } from "@/lib/navigation";

import { useStorefrontSession } from "./storefront-session-provider";

/**
 * The account avatar, for the storefront chrome.
 *
 * Shows the customer's initial when there is a session and a plain icon when
 * there isn't. The session comes from the tenant-wide provider rather than from
 * localStorage, so an avatar appears the moment a guest soft-logs-in during
 * checkout instead of waiting for the next page load — which is the whole
 * reason that flow exists.
 *
 * Links to the per-tenant account page, which handles login, orders, wallet
 * and profile.
 */
export default function StorefrontAccountButton({ slug, primaryColor }) {
  const params = useParams();

  const { session } = useStorefrontSession();

  /*
   * The slug is a prop because the route params do not carry it on a tenant
   * subdomain — there the host names the store and the path is just `/account`.
   * The params fallback keeps this usable from anywhere else it is mounted.
   */
  const storeSlug = slug || params?.slug;

  const initial = String(session?.customer?.name || "")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <Link
      href={getTenantUrl(storeSlug, "/account")}
      aria-label="Your account"
      title={
        session?.customer?.phone ? `+91 ${session.customer.phone}` : "Sign in"
      }
    >
      <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg">
        {initial ? (
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold"
            style={{
              background: primaryColor || "#111827",
              color: "#fff",
            }}
          >
            {initial}
          </span>
        ) : (
          <UserRound
            className="h-5 w-5"
            style={{
              color: primaryColor ? undefined : "#111827",
            }}
          />
        )}
      </div>
    </Link>
  );
}

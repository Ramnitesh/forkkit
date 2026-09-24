"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { UserRound } from "lucide-react";

import { getStoredCustomer } from "@/app/t/[slug]/account/page";

/**
 * Floating account button for the storefront (next to the cart button).
 *
 * Shows the customer's initial when logged in, a plain user icon when
 * logged out. Links to the per-tenant account page which handles login,
 * orders, wallet and profile.
 */
export default function StorefrontAccountButton({ primaryColor }) {
  const params = useParams();

  const slug = params?.slug;

  const [customer, setCustomer] = useState(null);

  useEffect(() => {
    const stored = getStoredCustomer(slug);

    setCustomer(stored?.customer || null);
  }, [slug]);

  const initial = String(customer?.name || "").trim().charAt(0).toUpperCase();

  return (
    <Link href={`/t/${slug}/account`} aria-label="Your account">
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

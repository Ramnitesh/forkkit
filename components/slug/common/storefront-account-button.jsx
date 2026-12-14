"use client";

import { UserRound } from "lucide-react";

import { getReadableColor } from "@/lib/utils";
import { normalizePhone } from "@/lib/core/phone";

import { useStorefrontSession } from "./storefront-session-provider";

/**
 * The top-right profile control.
 *
 * It is the only way into the storefront menu now. Signed in, it opens the
 * profile sheet; signed out, it first asks for a number through the OTP sheet
 * and opens the menu once that succeeds, so a visitor never lands on an empty
 * account menu.
 */
export default function StorefrontAccountButton({
  primaryColor,
  light = false,
  onPress,
}) {
  const { session, openSoftLogin } = useStorefrontSession();

  const customer = session?.customer || null;

  const initial = String(customer?.name || "")
    .trim()
    .charAt(0)
    .toUpperCase();

  const handlePress = () => {
    if (customer) {
      onPress?.();

      return;
    }

    openSoftLogin({
      reason: "Sign in to view your account",
      onVerified: () => onPress?.(),
    });
  };

  return (
    <button
      type="button"
      onClick={handlePress}
      aria-label="Your account"
      title={customer?.phone ? normalizePhone(customer.phone) : "Sign in"}
      className={`grid h-10 w-10 place-items-center rounded-full border transition ${
        light
          ? "border-white/30 bg-white/10 text-white hover:bg-white/20"
          : "border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
    >
      {initial ? (
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${ light ? "ring-2 ring-white/80" : "" }`}
          style={{
            background: primaryColor || "#111827",
            color: getReadableColor(primaryColor || "#111827"),
          }}
        >
          {initial}
        </span>
      ) : (
        <UserRound
          className={`h-5 w-5 ${light ? "text-white" : ""}`}
          style={{
            color: light ? undefined : primaryColor ? undefined : "#111827",
          }}
        />
      )}
    </button>
  );
}

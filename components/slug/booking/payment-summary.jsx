"use client";

export function PaymentSummary({
  servicePrice,
  config,
  isCustomerLinked,
  myMembership,
  membershipBlocker,
  useMembership,
  setUseMembership,
  membershipDiscount,
  payableBeforeWallet,
  wallet,
  useWallet,
  setUseWallet,
  walletApplied,
  payable,
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <h2 className="text-sm font-bold text-neutral-900">
        Payment summary
      </h2>

      <div className="mt-3 space-y-2 text-sm">
        {servicePrice > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-neutral-500">
              {config.stay ? "Room charges" : "Service price"}
            </span>

            <span className="font-semibold text-neutral-900">
              ₹{servicePrice.toLocaleString("en-IN")}
            </span>
          </div>
        )}

        {/*
         * MEMBERSHIP (opt-in).
         *
         * Always rendered for a member. When it can't be used
         * the checkbox is disabled with the reason spelled out,
         * rather than the whole card silently vanishing.
         */}
        {isCustomerLinked && myMembership && (
          <div
            className={`rounded-xl p-3 ${membershipBlocker ? "bg-neutral-50 opacity-70" : "bg-neutral-50"}`}
          >
            <label
              className={`flex items-center justify-between gap-2 ${membershipBlocker ? "cursor-not-allowed" : ""}`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={useMembership}
                  disabled={Boolean(membershipBlocker)}
                  onChange={(event) =>
                    setUseMembership(event.target.checked)
                  }
                  className="h-4 w-4 accent-[var(--storefront-primary)] disabled:cursor-not-allowed"
                />

                <span className="text-sm">
                  Use membership discount
                </span>
              </span>

              <span className="text-sm font-bold text-green-700">
                −₹{membershipDiscount.toLocaleString("en-IN")}
              </span>
            </label>

            <p className="mt-1 text-[10px] leading-snug text-neutral-500">
              👑 {myMembership.planName || "Membership"} ·{" "}
              {Math.max(
                0,
                Number(myMembership.remaining || 0),
              ).toLocaleString("en-IN", {
                style: "currency",
                currency: "INR",
                maximumFractionDigits: 0,
              })}{" "}
              balance left
              {membershipBlocker
                ? ` · ${membershipBlocker}`
                : " · deducted only when the booking is completed."}
            </p>
          </div>
        )}

        {useMembership && membershipDiscount > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-neutral-500">
              Membership discount
            </span>

            <span className="font-semibold text-green-700">
              −₹{membershipDiscount.toLocaleString("en-IN")}
            </span>
          </div>
        )}

        {servicePrice > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-neutral-500">Payable</span>

            <span className="font-semibold text-neutral-900">
              ₹{payableBeforeWallet.toLocaleString("en-IN")}
            </span>
          </div>
        )}

        {/*
         * WALLET - needs the JWT and a positive payable, which
         * is why it's gated on `payableBeforeWallet > 0`
         * (mirrors the `jwtCustomerId && payable > 0` guard in
         * /api/booking).
         */}
        {wallet &&
          Number(wallet.balance) > 0 &&
          isCustomerLinked &&
          payableBeforeWallet > 0 && (
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-neutral-50 p-3">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={useWallet}
                  onChange={(event) =>
                    setUseWallet(event.target.checked)
                  }
                  className="h-4 w-4 accent-[var(--storefront-primary)]"
                />

                <span className="text-sm">
                  {Number(wallet?.couponBonus?.amount || 0) > 0
                    ? `Apply your coupon bonus (₹${Number(
                        wallet.couponBonus.amount,
                      ).toLocaleString("en-IN")})`
                    : `Pay from wallet (₹${Number(
                        wallet.balance || 0,
                      ).toLocaleString("en-IN")})`}
                </span>
              </span>

              <span className="text-sm font-bold text-green-700">
                −₹{walletApplied.toLocaleString("en-IN")}
              </span>
            </label>
          )}

        {isCustomerLinked &&
          wallet &&
          Number(wallet.couponBonus?.amount || 0) > 0 && (
            <div className="text-xs text-neutral-500">
              {useWallet
                ? "Your welcome bonus is covering this booking."
                : "Untick to keep your welcome bonus for your next booking."}
            </div>
          )}

        {/*
         * Total only means something once there's a price to
         * pay - restaurant/cafe bookings have none, so skip
         * the row rather than showing a confident "₹0".
         */}
        {servicePrice > 0 && (
          <div className="flex items-center justify-between border-t pt-2 font-bold">
            <span>To pay</span>

            <span>₹{payable.toLocaleString("en-IN")}</span>
          </div>
        )}
      </div>
    </section>
  );
}

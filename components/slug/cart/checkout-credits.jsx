"use client";

import { inr } from "./format";

export function CheckoutCredits({
  customerAuth,
  myMembership,
  useMembership,
  setUseMembership,
  membershipDiscount,
  membershipReason,
  membershipCoveredCount,
  wallet,
  usePoints,
  setUsePoints,
  pointsValue,
  useWallet,
  setUseWallet,
  walletApplied,
  payable,
}) {
  return (
    <>
      {customerAuth && myMembership && !(membershipDiscount > 0) && membershipReason && (
        <p className="mt-4 rounded-xl border bg-neutral-50 p-3 text-xs text-slate-600">
          👑 {myMembership.planName || "Membership"}: {membershipReason}.
        </p>
      )}

      {customerAuth &&
        myMembership &&
        membershipDiscount > 0 && (
          <div className="mt-4 rounded-xl border bg-neutral-50 p-3">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={useMembership}
                  onChange={(e) => setUseMembership(e.target.checked)}
                  className="h-4 w-4 accent-[var(--storefront-primary)]"
                />
                Use membership discount
              </span>

              <span className="text-sm font-bold text-emerald-700">
                −{inr(membershipDiscount)}
              </span>
            </label>

            <p className="mt-1 text-[10px] leading-snug text-slate-500">
              👑 {myMembership.planName || "Membership"}
              {Number(myMembership.remaining) > 0 &&
                ` · ${inr(myMembership.remaining)} balance left`}{" "}
              · applies to {membershipCoveredCount} of your items.
            </p>
          </div>
        )}

      {customerAuth &&
        wallet &&
        (Number(wallet.balance) > 0 || Number(wallet.points) > 0) && (
          <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            {Number(wallet.points) > 0 && (
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={usePoints}
                    onChange={(e) => setUsePoints(e.target.checked)}
                    className="h-4 w-4 accent-[var(--storefront-primary)]"
                  />
                  Redeem {wallet.points} points
                </span>
                <span className="text-sm font-bold text-green-700">
                  −{inr(pointsValue)}
                </span>
              </label>
            )}

            {Number(wallet.balance) > 0 && (
              <label className="flex cursor-pointer items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                    className="h-4 w-4 accent-[var(--storefront-primary)]"
                  />
                  {Number(wallet.couponBonus?.amount || 0) > 0
                    ? `Apply coupon bonus (${inr(wallet.couponBonus.amount)})`
                    : `Use wallet (${inr(wallet.balance)})`}
                </span>
                <span className="text-sm font-bold text-green-700">
                  −{inr(walletApplied)}
                </span>
              </label>
            )}

            {Number(wallet.couponBonus?.amount || 0) > 0 && (
              <div className="text-[11px] text-slate-500">
                {useWallet
                  ? "Your welcome bonus is covering this order."
                  : "Untick to keep your welcome bonus for your next order."}
              </div>
            )}

            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
              <span>To pay</span>
              <span>{inr(payable)}</span>
            </div>
          </div>
        )}
    </>
  );
}

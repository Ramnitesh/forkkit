"use client";

import { UserPlus, ShoppingBag, Wallet, Check } from "lucide-react";

export function CouponsPreview() {
  return (
    <div className="mt-3 space-y-2.5">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <span>
            <span className="block text-xs font-bold text-slate-800">
              Referral rewards
            </span>
            <span className="mt-0.5 block text-[9px] text-slate-500">
              Reward customers for inviting friends
            </span>
          </span>
          <span className="rounded-full bg-green-50 px-2 py-1 text-[9px] font-bold text-green-700">
            PROGRAM ON
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 p-2.5">
          {[
            ["Referrer reward", "₹50 wallet credit"],
            ["Friend reward", "₹50 wallet credit"],
            ["Qualifies on", "Completed order"],
            ["Referral window", "30 days"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-lg border border-slate-100 bg-slate-50 p-2"
            >
              <p className="text-[9px] text-slate-500">
                {label}
              </p>
              <p className="mt-1 text-[10px] font-bold text-slate-800">
                {value}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          [UserPlus, "1", "Referral shared"],
          [ShoppingBag, "1", "Order completed"],
          [Wallet, "₹50", "Paid to wallet"],
        ].map(([MetricIcon, value, label], index) => (
          <div
            key={label}
            className="rounded-xl border border-slate-200 bg-white p-2.5"
          >
            <MetricIcon
              className={`h-3.5 w-3.5 ${["text-primary", "text-violet-600", "text-green-600"][index]}`}
            />
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {value}
            </p>
            <p className="mt-0.5 text-[8px] leading-3 text-slate-500">
              {label}
            </p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 px-3 py-2.5 text-[9px] text-green-800">
        <Check className="h-3.5 w-3.5 shrink-0" />
        Wallet credit is paid only after the friend
        completes a qualifying order
      </div>
    </div>
  );
}

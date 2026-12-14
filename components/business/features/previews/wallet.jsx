"use client";

import { Wallet, Star } from "lucide-react";

export function WalletPreview() {
  return (
    <div className="mt-3 space-y-2.5">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950 p-4 text-white shadow-md">
        <span className="absolute -right-7 -top-10 h-32 w-32 rounded-full bg-orange-400/20 blur-2xl" />
        <div className="relative flex items-start justify-between">
          <span>
            <span className="block text-[9px] font-semibold uppercase tracking-widest text-primary/30">
              Customer wallet
            </span>
            <span className="mt-2 block text-2xl font-extrabold">
              ₹1,250
            </span>
            <span className="mt-1 block text-[9px] text-white/60">
              Sample customer balance
            </span>
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
            <Wallet className="h-5 w-5 text-primary/30" />
          </span>
        </div>
        <div className="relative mt-4 flex items-center justify-between border-t border-white/15 pt-3">
          <span className="flex items-center gap-1.5 text-[10px] text-white/80">
            <Star className="h-3.5 w-3.5 text-amber-300" />
            120 loyalty points
          </span>
          <span className="rounded-md bg-white/10 px-2 py-1 text-[9px] font-semibold">
            View rewards
          </span>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center justify-between">
          <span>
            <span className="block text-[10px] font-bold text-slate-800">
              Loyalty progress
            </span>
            <span className="mt-0.5 block text-[9px] text-slate-500">
              Earn points when orders are completed
            </span>
          </span>
          <span className="text-[9px] font-bold text-primary">
            120 / 200 pts
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-3/5 rounded-full bg-primary text-primary-foreground" />
        </div>
        <div className="mt-2 flex items-center justify-between text-[9px] text-slate-500">
          <span>₹1 spent = 1 point</span>
          <span>80 points to next reward</span>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b bg-slate-50 px-3 py-2 text-[10px] font-bold text-slate-700">
          Recent wallet activity
        </div>
        {[
          [
            "Order reward",
            "Points earned today",
            "+25 pts",
            Star,
          ],
          [
            "Wallet top-up",
            "Added to customer wallet",
            "+₹500",
            Wallet,
          ],
        ].map(([title, detail, amount, ActivityIcon]) => (
          <div
            key={title}
            className="flex items-center gap-2.5 border-b border-slate-100 px-3 py-2.5 last:border-0"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/5 text-primary">
              <ActivityIcon className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold text-slate-800">
                {title}
              </span>
              <span className="block text-[9px] text-slate-500">
                {detail}
              </span>
            </span>
            <span className="text-[10px] font-bold text-green-700">
              {amount}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

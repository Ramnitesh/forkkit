"use client";

import { Crown, Check, ShieldCheck } from "lucide-react";

export function MembershipPreview() {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2.5">
        <span>
          <span className="block text-xs font-bold text-slate-800">
            Membership plans
          </span>
          <span className="mt-0.5 block text-[9px] text-slate-500">
            Create paid plans and reward your regulars
          </span>
        </span>
        <span className="rounded-md bg-primary px-2 py-1.5 text-[9px] font-semibold text-white">
          + Create plan
        </span>
      </div>
      <div className="grid gap-2 p-2.5 sm:grid-cols-2">
        <div className="relative overflow-hidden rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-3">
          <span className="absolute -right-5 -top-5 h-16 w-16 rounded-full bg-amber-100/80" />
          <div className="relative flex items-center justify-between">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-white">
              <Crown className="h-4 w-4" />
            </span>
            <span className="rounded-full bg-amber-100 px-2 py-1 text-[8px] font-bold text-amber-800">
              POPULAR
            </span>
          </div>
          <p className="relative mt-3 text-xs font-extrabold text-slate-900">
            Gold membership
          </p>
          <p className="mt-1 text-[9px] text-slate-500">
            For customers who visit often
          </p>
          <p className="mt-3 text-lg font-extrabold text-slate-900">
            ₹499
            <span className="text-[9px] font-medium text-slate-500">
              {" "}
              / month
            </span>
          </p>
          <div className="mt-2 flex items-center gap-1 text-[9px] font-semibold text-green-700">
            <Check className="h-3 w-3" />
            10% off eligible orders
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Crown className="h-4 w-4" />
            </span>
            <span className="rounded-full bg-green-50 px-2 py-1 text-[8px] font-bold text-green-700">
              ACTIVE
            </span>
          </div>
          <p className="mt-3 text-xs font-extrabold text-slate-900">
            Member benefit
          </p>
          <p className="mt-1 text-[9px] text-slate-500">
            Discount applies at checkout
          </p>
          <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2">
            <span className="text-[9px] text-slate-500">
              Sample member
            </span>
            <span className="text-[10px] font-bold text-primary">
              10% off
            </span>
          </div>
        </div>
      </div>
      <div className="mx-2.5 mb-2.5 flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-[9px] text-violet-800">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        Members see their benefits when they sign in and
        shop
      </div>
    </div>
  );
}

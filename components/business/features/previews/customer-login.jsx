"use client";

import { UserRound, ArrowRight } from "lucide-react";

export function CustomerLoginPreview() {
  return (
    <div className="mt-3 rounded-xl bg-gradient-to-br from-orange-50 via-rose-50 to-violet-50 p-3 sm:p-5">
      <div className="mx-auto max-w-xs rounded-2xl border border-white bg-white p-4 shadow-lg shadow-orange-900/10 sm:p-5">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/20">
          <UserRound className="h-5 w-5" />
        </div>
        <h4 className="mt-3 text-center text-sm font-bold text-slate-900">
          Welcome back
        </h4>
        <p className="mt-1 text-center text-[10px] text-slate-500">
          Sign in to continue to the shop
        </p>
        <div className="mt-4 rounded-lg border border-slate-200 px-3 py-2.5">
          <p className="text-[9px] font-medium text-slate-400">
            Mobile number
          </p>
          <p className="mt-1 text-xs font-semibold tracking-wider text-slate-700">
            +91 ••••• ••210
          </p>
        </div>
        <div className="mt-2 rounded-lg border border-slate-200 px-3 py-2.5">
          <p className="text-[9px] font-medium text-slate-400">
            One-time password
          </p>
          <p className="mt-1 text-sm font-bold tracking-[0.3em] text-slate-700">
            ● ● ● ●
          </p>
        </div>
        <div className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 text-[10px] font-bold text-white">
          Verify &amp; sign in
          <ArrowRight className="h-3 w-3" />
        </div>
      </div>
    </div>
  );
}

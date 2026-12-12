"use client";

import { Loader2 } from "lucide-react";

export function StoreLoading() {
  return (
    <section className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
          <Loader2 className="h-5 w-5 animate-spin text-slate-600" />
        </div>

        <div className="mt-4 text-base font-bold text-slate-900">
          Getting things ready…
        </div>

        <div className="mt-1 text-sm text-slate-500">
          Loved by you, gathered by us.
        </div>
      </div>
    </section>
  );
}

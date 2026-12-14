"use client";

import { UserPlus, Contact, Wallet } from "lucide-react";
import { ICONS } from "../icons";

export function CustomersPreview({ preview }) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b bg-slate-50 p-3">
        <div>
          <p className="text-xs font-bold text-slate-800">
            Customers
          </p>
          <p className="mt-0.5 text-[9px] text-slate-500">
            Everyone who orders or books, together in one
            place
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-[9px] font-semibold text-white">
          <UserPlus className="h-3 w-3" />
          Add customer
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 p-2.5">
        {[
          ["128", "Total customers"],
          ["42", "With wallet"],
          ["16", "New this month"],
        ].map(([value, label]) => (
          <div
            key={label}
            className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
          >
            <p className="text-sm font-extrabold text-slate-900">
              {value}
            </p>
            <p className="mt-0.5 truncate text-[9px] text-slate-500">
              {label}
            </p>
          </div>
        ))}
      </div>
      <div className="mx-2.5 mb-2 overflow-hidden rounded-lg border border-slate-100">
        <div className="hidden grid-cols-[1.4fr_1fr_0.7fr_0.6fr] gap-2 bg-slate-50 px-3 py-2 text-[8px] font-bold uppercase tracking-wide text-slate-400 sm:grid">
          <span>Customer profile</span>
          <span>Recent activity</span>
          <span>Orders &amp; spend</span>
          <span>Wallet</span>
        </div>
        {preview.rows.map(
          ([name, detail, status, icon], index) => {
            const CustomerIcon = ICONS[icon] || Contact;

            return (
              <div
                key={name}
                className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-slate-100 px-3 py-2 sm:grid-cols-[1.4fr_1fr_0.7fr_0.6fr]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${["bg-sky-500", "bg-violet-500", "bg-primary/50"][index]}`}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[10px] font-bold text-slate-800">
                      {name}
                    </span>
                    <span className="block truncate text-[9px] text-slate-500">
                      +91 ••••• ••
                      {index === 0
                        ? "2410"
                        : index === 1
                          ? "5832"
                          : "9175"}
                    </span>
                  </span>
                </div>
                <span className="hidden truncate text-[9px] text-slate-500 sm:flex sm:items-center sm:gap-1">
                  <CustomerIcon className="h-3 w-3" />
                  {detail}
                </span>
                <span className="hidden text-[9px] text-slate-600 sm:block">
                  {index + 2} orders · ₹
                  {(3200 + index * 850).toLocaleString(
                    "en-IN",
                  )}
                </span>
                <span className="flex items-center justify-end gap-1 text-[9px] font-semibold text-emerald-700 sm:justify-start">
                  <Wallet className="h-3 w-3" />₹
                  {index === 1
                    ? "0"
                    : `${250 + index * 100}`}
                </span>
                <span className="col-span-2 truncate text-[9px] text-slate-500 sm:hidden">
                  {status} · {detail}
                </span>
              </div>
            );
          },
        )}
      </div>
      <div className="flex items-center justify-between border-t bg-slate-50 px-3 py-2 text-[9px] text-slate-500">
        <span>Showing sample customer records</span>
        <span>Search · Export</span>
      </div>
    </div>
  );
}

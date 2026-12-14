"use client";

import { UserPlus, Settings2, Check } from "lucide-react";

export function TeamsPreview() {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="grid grid-cols-3 border-b bg-slate-50 p-1 text-center text-[9px] font-semibold">
        <span className="rounded-md bg-slate-900 px-2 py-1.5 text-white">
          Members &amp; roles
        </span>
        <span className="px-2 py-1.5 text-slate-500">
          Shifts
        </span>
        <span className="px-2 py-1.5 text-slate-500">
          Attendance
        </span>
      </div>
      <div className="flex items-center justify-between px-3 py-2.5">
        <div>
          <p className="text-xs font-bold text-slate-800">
            Your team
          </p>
          <p className="text-[9px] text-slate-500">
            2 staff · 1 manager
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1.5 text-[9px] font-semibold text-white">
          <UserPlus className="h-3 w-3" /> Add member
        </span>
      </div>
      {[
        ["Owner", "Full business access", true],
        [
          "Team member 01",
          "Sales associate · On shift",
          false,
        ],
      ].map(([name, role, owner], index) => (
        <div
          key={name}
          className="mx-2.5 flex items-center gap-2.5 border-t border-slate-100 px-2 py-2"
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-[9px] font-bold text-white ${owner ? "bg-primary/50" : "bg-violet-500"}`}
          >
            {owner ? "O" : "T"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[10px] font-bold text-slate-800">
              {name}
            </span>
            <span className="block truncate text-[9px] text-slate-500">
              {role}
            </span>
          </span>
          <span
            className={`rounded-full px-2 py-1 text-[8px] font-semibold ${owner ? "bg-amber-50 text-amber-700" : "bg-green-50 text-green-700"}`}
          >
            {owner ? "OWNER" : "ON SHIFT"}
          </span>
          <Settings2 className="h-3.5 w-3.5 text-slate-400" />
        </div>
      ))}
      <div className="mx-2.5 mb-2.5 mt-2 overflow-hidden rounded-lg border border-slate-100">
        <div className="grid grid-cols-[1fr_repeat(3,34px)] bg-slate-50 px-2 py-1.5 text-[8px] font-bold uppercase text-slate-400">
          <span>Feature access</span>
          <span className="text-center">View</span>
          <span className="text-center">Edit</span>
          <span className="text-center">Add</span>
        </div>
        {[
          "Orders & appointments",
          "Products & categories",
          "Customers",
        ].map((item, index) => (
          <div
            key={item}
            className="grid grid-cols-[1fr_repeat(3,34px)] items-center border-t border-slate-100 px-2 py-1.5 text-[9px] text-slate-600"
          >
            <span>{item}</span>
            {[0, 1, 2].map((permission) => (
              <span
                key={permission}
                className="flex justify-center"
              >
                <span
                  className={`h-3 w-3 rounded-sm border ${permission === 0 || (index === 1 && permission === 1) ? "border-primary bg-primary/50" : "border-slate-300 bg-white"}`}
                >
                  {(permission === 0 ||
                    (index === 1 && permission === 1)) && (
                    <Check className="h-3 w-3 text-white" />
                  )}
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

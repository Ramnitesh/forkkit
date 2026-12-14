"use client";

import { LogOut } from "lucide-react";
import { toDisplayName } from "@/lib/core/display-name";
import { initialsOf } from "./notification-format";

export default function ProfileMenu({
  user,
  profileRef,
  profileOpen,
  openProfile,
  setProfileOpen,
  logout,
}) {
  return (
    <div className="relative" ref={profileRef}>
      <button
        type="button"
        onClick={openProfile}
        className={`flex items-center justify-center rounded-full p-0.5 transition ${
          profileOpen
            ? "ring-2 ring-primary/30 ring-offset-1"
            : "hover:bg-neutral-100 hover:ring-2 hover:ring-neutral-200 hover:ring-offset-1"
        }`}
        aria-label="Account"
      >
        <span className="relative rounded-full bg-primary p-[2px] text-primary-foreground">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
            {initialsOf(user?.name)}
          </span>
        </span>
      </button>

      {profileOpen && (
        <div className="fixed right-2 top-16 z-50 sm:absolute sm:right-0 sm:top-auto sm:mt-2 sm:w-64">
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl shadow-neutral-900/10">
            <div className="border-b border-neutral-100 bg-gradient-to-br from-orange-50 via-rose-50 to-fuchsia-50 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold text-white ring-2 ring-white">
                  {initialsOf(user?.name)}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-neutral-900">
                    {toDisplayName(user?.name)}
                  </p>

                  <span className="mt-0.5 inline-flex rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-neutral-600 ring-1 ring-neutral-200">
                    {user?.role}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-1.5">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100">
                  <LogOut className="h-3.5 w-3.5" />
                </span>
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

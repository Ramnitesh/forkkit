"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Wallet,
  Receipt,
  Settings,
  LogOut,
  Share2,
  X,
  ChevronRight,
} from "lucide-react";

import { partnerApi, getStoredPartner, clearPartnerSession } from "@/components/partner/partnerApi";

const ROLE_LABELS = {
  partner: "Partner",
  manager: "Team Manager",
  agent: "Sales Agent",
};

function getInitials(name) {
  if (!name) return "P";

  const parts = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PartnerLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  const [account, setAccount] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  /*
   * The login/register pages live inside this layout but must not be
   * trapped behind the auth gate - they ARE the gate.
   */
  const isAuthPage =
    pathname.startsWith("/partner/login") ||
    pathname.startsWith("/partner/register");

  const menu = [
    { label: "Dashboard", href: "/partner", icon: LayoutDashboard },
    { label: "My Referrals", href: "/partner/referrals", icon: Share2 },
    { label: "Earnings", href: "/partner/earnings", icon: Wallet },
    { label: "Payouts", href: "/partner/payouts", icon: Receipt },
    ...(account && account.accountType !== "agent"
      ? [{ label: "Team", href: "/partner/team", icon: Users }]
      : []),
    { label: "Settings", href: "/partner/settings", icon: Settings },
  ];

  const verifyAuthentication = useCallback(async () => {
    if (isAuthPage) {
      setCheckingAuth(false);
      return;
    }

    try {
      const stored = getStoredPartner();

      if (stored) setAccount(stored);

      const data = await partnerApi("me");

      setAccount(data.account);
    } catch (error) {
      /* Signed out is normal here: partnerApi already goes to sign-in. */
      if (error.status !== 401) console.error("Partner auth check failed:", error);
    } finally {
      setCheckingAuth(false);
    }
  }, [isAuthPage]);

  useEffect(() => {
    verifyAuthentication();
  }, [verifyAuthentication]);

  const logout = async () => {
    if (!(await clearPartnerSession())) {
      window.alert("Could not sign out. Check your connection and try again.");
      return;
    }
    router.replace("/partner/login");
  };

  if (isAuthPage) {
    return <>{children}</>;
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm text-slate-500">Loading partner portal…</div>
      </div>
    );
  }

  if (!account) {
    return null;
  }

  const initials = getInitials(account?.name);
  const roleLabel = ROLE_LABELS[account?.accountType] || account?.accountType;

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* SIDEBAR */}

      <aside className="hidden w-64 flex-col bg-slate-950 text-slate-200 md:flex">
        <div className="px-6 py-6">
          <Link href="/partner" className="text-lg font-black text-white">
            Indocia <span className="text-emerald-400">Partners</span>
          </Link>

          <div className="mt-4 rounded-lg bg-slate-900 px-3 py-2">
            <div className="text-sm font-semibold text-white">{account.name || "Partner"}</div>

            <div className="text-xs text-slate-400">{roleLabel}</div>

            <div className="mt-1 truncate font-mono text-[11px] text-emerald-400">
              {account.referralCode}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {menu.map((item) => {
            const active =
              item.href === "/partner"
                ? pathname === "/partner"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-primary text-primary-foreground" : "text-neutral-700 hover:bg-neutral-100"}`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3">
          <button
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* CONTENT */}

      <div className="flex-1">
        {/* MOBILE HEADER */}

        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 md:hidden">
          <Link href="/partner" className="font-black">
            Indocia <span className="text-emerald-600">Partners</span>
          </Link>

          <button
            onClick={() => setProfileOpen(true)}
            aria-label="Open profile menu"
            className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-sm font-semibold text-white shadow-sm ring-1 ring-emerald-500/40"
          >
            {initials}
          </button>
        </div>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-32 sm:px-6 sm:py-8 md:px-8 md:pb-10">
          {children}
        </main>

        {/* MOBILE PROFILE SHEET */}
        {profileOpen ? (
          <>
            <div
              className="fixed inset-0 z-50 bg-slate-900/40 md:hidden"
              onClick={() => setProfileOpen(false)}
            />

            <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xs flex-col bg-white shadow-2xl transition-transform duration-300 ease-out md:hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <div className="text-sm font-semibold text-slate-900">My Profile</div>

                <button
                  onClick={() => setProfileOpen(false)}
                  aria-label="Close profile"
                  className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex items-center gap-3 px-4 py-5">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-lg font-semibold text-white">
                  {initials}
                </div>

                <div className="min-w-0">
                  <div className="truncate text-base font-semibold text-slate-900">
                    {account?.name || "Partner"}
                  </div>

                  <div className="text-sm text-slate-500">{roleLabel}</div>

                  <div className="mt-1 truncate font-mono text-xs text-emerald-600">
                    {account?.referralCode || "-"}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                <div className="border-t border-slate-100">
                  <Link
                    href="/partner/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center justify-between px-4 py-3 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3">
                      <Settings className="h-4 w-4 text-slate-400" />
                      Settings &amp; payout details
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </Link>
                </div>
              </div>

              <div className="border-t border-slate-100 px-4 py-4">
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    logout();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </aside>
          </>
        ) : null}
      </div>

      {/*
       * MOBILE BOTTOM NAV
       *
       * A direct child of the page shell (not the scrolling content) so
       * it is never affected by content ancestors. Positioning and safe
       * area padding come from plain CSS in globals.css instead of
       * arbitrary utility classes, so they can never be purged.
       */}
      <nav className="partner-bottom-nav md:hidden" aria-label="Partner navigation">
        <div className="partner-bottom-nav__inner">
          {menu.slice(0, 5).map((item) => {
            const active =
              item.href === "/partner"
                ? pathname === "/partner"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`partner-bottom-nav__item ${ active ? "partner-bottom-nav__item--active" : "" }`}
              >
                <item.icon className="h-5 w-5" />
                <span className="partner-bottom-nav__label">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

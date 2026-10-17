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
  Menu,
  X,
  Share2,
} from "lucide-react";

import { partnerApi, getStoredPartner, clearPartnerSession } from "@/components/partner/partnerApi";

const ROLE_LABELS = {
  partner: "Partner",
  manager: "Team Manager",
  agent: "Sales Agent",
};

export default function PartnerLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [account, setAccount] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  /*
   * The login/register pages live inside this layout but must not be
   * trapped behind the auth gate — they ARE the gate.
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
      console.error("Partner auth check failed:", error);
    } finally {
      setCheckingAuth(false);
    }
  }, [isAuthPage]);

  useEffect(() => {
    verifyAuthentication();
  }, [verifyAuthentication]);

  const logout = () => {
    clearPartnerSession();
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

            <div className="text-xs text-slate-400">
              {ROLE_LABELS[account.accountType] || account.accountType}
            </div>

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
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                }`}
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
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* CONTENT */}

      <div className="flex-1">
        {/* MOBILE HEADER */}

        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <Link href="/partner" className="font-black">
            Indocia <span className="text-emerald-600">Partners</span>
          </Link>

          <button onClick={() => setMobileOpen((open) => !open)} aria-label="Menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen ? (
          <div className="border-b border-slate-200 bg-white md:hidden">
            {menu.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 px-4 py-3 text-sm text-slate-700"
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            ))}

            <button
              onClick={logout}
              className="flex w-full items-center gap-3 px-4 py-3 text-sm text-slate-700"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        ) : null}

        <main className="mx-auto max-w-6xl px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}

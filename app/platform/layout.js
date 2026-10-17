"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Store,
  Users,
  CreditCard,
  Package,
  TicketPercent,
  FileSpreadsheet,
  History,
  Sparkles,
  BadgeIndianRupee,
  Handshake,
  LogOut,
  Menu,
  X,
  UserCircle,
  BarChart3,
} from "lucide-react";

const menu = [
  {
    label: "Dashboard",
    href: "/platform",
    icon: LayoutDashboard,
    match: (pathname) => pathname === "/platform",
  },
  {
    label: "Stores",
    href: "/platform/stores",
    icon: Store,
    match: (pathname) => pathname.startsWith("/platform/stores"),
  },
  {
    label: "Users",
    href: "/platform/users",
    icon: Users,
    match: (pathname) => pathname.startsWith("/platform/users"),
  },
  {
    label: "Subscriptions",
    href: "/platform/subscriptions",
    icon: CreditCard,
    match: (pathname) => pathname.startsWith("/platform/subscriptions"),
  },
  {
    label: "Features",
    href: "/platform/features",
    icon: Sparkles,
    match: (pathname) => pathname.startsWith("/platform/features"),
  },
  {
    label: "Feature Payments",
    href: "/platform/feature-requests",
    icon: BadgeIndianRupee,
    match: (pathname) => pathname.startsWith("/platform/feature-requests"),
  },
  {
    label: "Partners",
    href: "/platform/partners",
    icon: Handshake,
    match: (pathname) => pathname.startsWith("/platform/partners"),
  },
  {
    label: "Plans",
    href: "/platform/plans",
    icon: Package,
    match: (pathname) => pathname.startsWith("/platform/plans"),
  },
  {
    label: "Coupon Codes",
    href: "/platform/coupons",
    icon: TicketPercent,
    match: (pathname) => pathname.startsWith("/platform/coupons"),
  },
  {
    label: "Activity Log",
    href: "/platform/audit-log",
    icon: History,
    match: (pathname) => pathname.startsWith("/platform/audit-log"),
  },
  {
    label: "Analytics",
    href: "/platform/analytics",
    icon: BarChart3,
    match: (pathname) => pathname.startsWith("/platform/analytics"),
  },
  {
    label: "Bulk Data",
    href: "/platform/bulk-data",
    icon: FileSpreadsheet,
    match: (pathname) => pathname.startsWith("/platform/bulk-data"),
  },
  {
    label: "My Profile",
    href: "/platform/profile",
    icon: UserCircle,
    match: (pathname) => pathname.startsWith("/platform/profile"),
  },
];

export default function PlatformLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function verifyAuthentication() {
      try {
        const token = localStorage.getItem("indocia-token");
        const storedUser = localStorage.getItem("indocia-user");

        /*
         * =====================================================
         * TOKEN CHECK
         * =====================================================
         */

        if (!token) {
          router.replace("/business/login");
          return;
        }

        /*
         * =====================================================
         * LOCAL USER CHECK
         * =====================================================
         */

        let parsedUser = null;

        try {
          parsedUser = storedUser ? JSON.parse(storedUser) : null;
        } catch (error) {
          console.error("Unable to parse stored platform user:", error);
        }

        /*
         * Only platform administrators are allowed here.
         *
         * IMPORTANT:
         * Your current platform role is "admin".
         * Business owners should NOT be allowed to access
         * /platform.
         */

        if (!parsedUser || parsedUser.role !== "admin") {
          localStorage.removeItem("indocia-token");
          localStorage.removeItem("indocia-user");
          localStorage.removeItem("indocia-tenant");

          router.replace("/business/login");
          return;
        }

        /*
         * =====================================================
         * SERVER-SIDE AUTHENTICATION CHECK
         * =====================================================
         *
         * Never rely only on localStorage.
         */

        const response = await fetch("/api/platform?action=me", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        let data = {};

        try {
          data = await response.json();
        } catch {
          data = {};
        }

        if (!response.ok) {
          throw new Error(data.error || "Platform authentication failed");
        }

        /*
         * Verify role returned by server.
         */

        if (!data.user || data.user.role !== "admin") {
          throw new Error("Platform administrator access required");
        }

        if (cancelled) return;

        setUser(data.user);
      } catch (error) {
        if (cancelled) return;

        console.error("Platform authentication failed:", error);

        localStorage.removeItem("indocia-token");
        localStorage.removeItem("indocia-user");
        localStorage.removeItem("indocia-tenant");

        router.replace("/business/login");
      } finally {
        if (!cancelled) {
          setCheckingAuth(false);
        }
      }
    }

    verifyAuthentication();

    return () => {
      cancelled = true;
    };
  }, [router]);

  /*
   * =========================================================
   * LOGOUT
   * =========================================================
   */

  function logout() {
    localStorage.removeItem("indocia-token");
    localStorage.removeItem("indocia-user");
    localStorage.removeItem("indocia-tenant");

    setUser(null);

    router.replace("/business/login");
  }

  /*
   * =========================================================
   * NAVIGATION
   * =========================================================
   */

  function navigate(href) {
    setMobileOpen(false);
    router.push(href);
  }

  /*
   * =========================================================
   * ACTIVE MENU
   * =========================================================
   */

  function isActive(item) {
    return item.match(pathname);
  }

  /*
   * =========================================================
   * AUTH LOADING
   * =========================================================
   */

  if (checkingAuth || !user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center px-6">
          <div className="h-12 w-12 rounded-xl bg-indigo-600 flex items-center justify-center mx-auto mb-4 overflow-hidden">
            <img
              src="/indocia_logo.webp"
              alt="Indocia"
              className="h-12 w-12 rounded-xl object-cover"
            />
          </div>

          <div className="text-white font-semibold">Loading platform...</div>

          <div className="text-slate-400 text-sm mt-1">
            Verifying administrator access
          </div>
        </div>
      </div>
    );
  }

  /*
   * =========================================================
   * PLATFORM LAYOUT
   * =========================================================
   */

  return (
    <div className="min-h-screen bg-slate-100">
      {/* =====================================================
          MOBILE OVERLAY
      ===================================================== */}

      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* =====================================================
          SIDEBAR
      ===================================================== */}

      <aside
        className={`
          fixed z-50 inset-y-0 left-0
          w-72 bg-slate-950 text-white
          transform transition-transform duration-300
          lg:translate-x-0
          ${mobileOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <div className="h-full flex flex-col">
          {/* =================================================
              LOGO
          ================================================= */}

          <div className="h-20 px-6 flex items-center justify-between border-b border-white/10">
            <button
              type="button"
              onClick={() => navigate("/platform")}
              className="flex items-center gap-3 min-w-0"
            >
              <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src="/indocia_logo.webp"
                  alt="Indocia"
                  className="h-10 w-10 rounded-xl object-cover"
                />
              </div>

              <div className="text-left min-w-0">
                <div className="font-bold text-lg">Indocia</div>

                <div className="text-xs text-slate-400">Platform Admin</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-2 rounded-lg hover:bg-white/10"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* =================================================
              NAVIGATION
          ================================================= */}

          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {menu.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.href)}
                  className={`
                    w-full flex items-center gap-3
                    px-4 py-3 rounded-xl
                    text-sm font-medium
                    transition-all duration-200
                    ${
                      active
                        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }
                  `}
                >
                  <Icon className="h-5 w-5 shrink-0" />

                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* =================================================
              ADMIN ACCOUNT
          ================================================= */}

          <div className="p-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => navigate("/platform/profile")}
              className={`
                w-full text-left rounded-xl p-3 mb-3
                transition
                ${
                  pathname.startsWith("/platform/profile")
                    ? "bg-indigo-600/20"
                    : "bg-white/5 hover:bg-white/10"
                }
              `}
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-indigo-600/20 flex items-center justify-center shrink-0">
                  <UserCircle className="h-5 w-5 text-indigo-400" />
                </div>

                <div className="min-w-0">
                  <div className="text-sm font-medium truncate text-white">
                    {user.name || "Platform Admin"}
                  </div>

                  <div className="text-xs text-slate-400 truncate mt-1">
                    {user.email || "No email"}
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={logout}
              className="
                w-full flex items-center gap-3
                px-4 py-3 rounded-xl
                text-sm text-slate-300
                hover:bg-red-500/10
                hover:text-red-400
                transition
              "
            >
              <LogOut className="h-5 w-5 shrink-0" />

              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* =====================================================
          MAIN CONTENT
      ===================================================== */}

      <div className="lg:pl-72">
        {/* ===================================================
            MOBILE HEADER
        =================================================== */}

        <header className="lg:hidden sticky top-0 z-30 h-16 bg-white border-b border-slate-200 flex items-center px-4">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-6 w-6 text-slate-700" />
          </button>

          <div className="ml-3 flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-lg overflow-hidden shrink-0">
              <img
                src="/indocia_logo.webp"
                alt="Indocia"
                className="h-8 w-8 object-cover"
              />
            </div>

            <div className="font-bold text-slate-900 truncate">
              Indocia Platform
            </div>
          </div>
        </header>

        {/* ===================================================
            PAGE CONTENT
        =================================================== */}

        <main>{children}</main>
      </div>
    </div>
  );
}

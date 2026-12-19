"use client";

import { useEffect, useMemo, useState } from "react";
import { useAbortableRequest, isAbortError } from "@/hooks/use-abortable-request";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { platformApi } from "@/components/platform/ui/platformApi";
import {
  LayoutDashboard,
  Store,
  Users,
  TicketPercent,
  History,
  Sparkles,
  BadgeIndianRupee,
  Handshake,
  Landmark,
  LogOut,
  Menu,
  X,
  UserCircle,
  BarChart3,
  MessageCircle,
  Shield,
} from "lucide-react";

const menu = [
  {
    label: "Dashboard",
    href: "/platform",
    icon: LayoutDashboard,
    permission: "dashboard",
    match: (pathname) => pathname === "/platform",
  },
  {
    label: "Stores",
    href: "/platform/stores",
    icon: Store,
    permission: "stores",
    match: (pathname) => pathname.startsWith("/platform/stores"),
  },
  {
    label: "Users",
    href: "/platform/users",
    icon: Users,
    permission: "users",
    match: (pathname) => pathname.startsWith("/platform/users"),
  },
  {
    label: "Team & Access",
    href: "/platform/team",
    icon: Shield,
    permission: "team",
    match: (pathname) => pathname.startsWith("/platform/team"),
  },
  {
    label: "Send WhatsApp",
    href: "/platform/whatsapp",
    icon: MessageCircle,
    permission: "whatsapp",
    match: (pathname) => pathname.startsWith("/platform/whatsapp"),
  },
  {
    label: "Features",
    href: "/platform/features",
    icon: Sparkles,
    permission: "features",
    match: (pathname) => pathname.startsWith("/platform/features"),
  },
  {
    label: "Feature Payments",
    href: "/platform/feature-requests",
    icon: BadgeIndianRupee,
    permission: "feature_requests",
    match: (pathname) => pathname.startsWith("/platform/feature-requests"),
  },
  {
    label: "Partners",
    href: "/platform/partners",
    icon: Handshake,
    permission: "partners",
    match: (pathname) => pathname.startsWith("/platform/partners"),
  },
  {
    label: "Cashfree Sign-ups",
    href: "/platform/cashfree",
    icon: Landmark,
    permission: "stores",
    match: (pathname) => pathname.startsWith("/platform/cashfree"),
  },
  {
    label: "Coupon Codes",
    href: "/platform/coupons",
    icon: TicketPercent,
    permission: "coupons",
    match: (pathname) => pathname.startsWith("/platform/coupons"),
  },
  {
    label: "Activity Log",
    href: "/platform/audit-log",
    icon: History,
    permission: "audit",
    match: (pathname) => pathname.startsWith("/platform/audit-log"),
  },
  {
    label: "Analytics",
    href: "/platform/analytics",
    icon: BarChart3,
    permission: "analytics",
    match: (pathname) => pathname.startsWith("/platform/analytics"),
  },
  {
    label: "My Profile",
    href: "/platform/profile",
    icon: UserCircle,
    permission: "profile",
    match: (pathname) => pathname.startsWith("/platform/profile"),
  },
];

function canAccessPlatformSection(user, permission) {
  if (!user || user.role !== "admin" || user.tenantId) return false;
  if (!permission) return true;
  const perms = Array.isArray(user.platformPermissions) ? user.platformPermissions : null;
  // Legacy admins / missing permissions => full access (matches server).
  if (perms === null) return true;
  if (perms.includes("platform_super_admin")) return true;
  if (perms.length === 0) return true;
  return perms.includes(permission);
}

const EXTRA_TITLES = {
  "/platform/login": "Platform Login",
  "/platform/bulk-data": "Bulk Data",
};

function platformPageTitle(pathname) {
  if (pathname === "/platform") return "Platform Dashboard";
  const entries = [
    ...menu.map((item) => [item.href, item.label]),
    ...Object.entries(EXTRA_TITLES),
  ].sort((a, b) => b[0].length - a[0].length);
  const match = entries.find(
    ([href]) => href !== "/platform" && (pathname === href || pathname.startsWith(`${href}/`)),
  );
  return match ? match[1] : "Platform";
}

export default function PlatformShell({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    document.title = `${platformPageTitle(pathname)} | Indocia`;
  }, [pathname]);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const authRequest = useAbortableRequest();

  useEffect(() => {
    if (pathname === "/platform/login") {
      localStorage.removeItem("indocia-platform-token");
      localStorage.removeItem("indocia-platform-user");
      setCheckingAuth(false);
      return;
    }

    async function verifyAuthentication() {
      try {
        const { user: verifiedUser } = await authRequest.run((signal) =>
          platformApi("me", { signal }),
        );

        if (!canAccessPlatformSection(verifiedUser, null)) {
          localStorage.removeItem("indocia-platform-user");
          router.replace("/platform/login");
          return;
        }

        setUser(verifiedUser);
      } catch (error) {
        if (isAbortError(error)) return;

        /* Signed out is normal here: just go to sign-in. */
        if (error.status !== 401 && error.status !== 403) {
          console.error("Platform authentication error:", error);
        }
        localStorage.removeItem("indocia-platform-user");
        router.replace("/platform/login");
      } finally {
        setCheckingAuth(false);
      }
    }

    verifyAuthentication();
  }, [pathname, router, authRequest.run]);
  /*
   * =========================================================
   * LOGOUT
   * =========================================================
   */

  async function logout() {
    try {
      const response = await fetch("/api/platform/logout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("The platform session could not be cleared.");
      }

      localStorage.removeItem("indocia-platform-token");
      localStorage.removeItem("indocia-platform-user");

      setUser(null);
      router.replace("/platform/login");
    } catch (error) {
      console.error("Platform logout error:", error);
      toast.error(
        error instanceof Error ? error.message : "Unable to sign out.",
      );
    }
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

  const visibleMenu = useMemo(
    () => menu.filter((item) => canAccessPlatformSection(user, item.permission)),
    [user],
  );

  const activeItem = menu.find((item) => item.match(pathname));
  const accessDenied = Boolean(
    user && activeItem && !canAccessPlatformSection(user, activeItem.permission),
  );

  if (pathname === "/platform/login") return children;

  /*
   * =========================================================
   * AUTH LOADING
   * =========================================================
   */

  if (checkingAuth || !user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center px-6">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-[#0f1a3d] p-1.5">
            <img
              src="/indocia_logo.webp"
              alt="Indocia"
              className="h-full w-full object-contain"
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
        className={`fixed z-50 inset-y-0 left-0 w-72 bg-slate-950 text-white transform transition-transform duration-300 lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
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
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0f1a3d] p-1.5">
                <img
                  src="/indocia_logo.webp"
                  alt="Indocia"
                  className="h-full w-full object-contain"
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
            {visibleMenu.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.href)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${ active ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "text-slate-300 hover:bg-white/10 hover:text-white" }`}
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
              className={`w-full text-left rounded-xl p-3 mb-3 transition ${ pathname.startsWith("/platform/profile") ? "bg-indigo-600/20" : "bg-white/5 hover:bg-white/10" }`}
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
                    {user.phone || "No mobile number"}
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition bg-primary text-primary-foreground hover:bg-primary/90"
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
            <div className="h-8 w-8 rounded-lg overflow-hidden shrink-0 bg-[#0f1a3d] p-1">
              <img
                src="/indocia_logo.webp"
                alt="Indocia"
                className="h-full w-full object-contain"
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

        <main>
          {accessDenied ? (
            <div className="p-6 lg:p-8">
              <div className="max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-6">
                <h1 className="text-lg font-semibold text-amber-900">Access not enabled</h1>
                <p className="mt-2 text-sm text-amber-800">
                  Your platform account does not have access to this section. Ask a super admin to enable it in Team &amp; Access.
                </p>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

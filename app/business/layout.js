"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  Store,
  FolderTree,
  X,
  ReceiptText,
  Users,
  Armchair,
  Boxes,
  Building2,
  Contact,
  Sparkles,
  ShieldOff,
  Gift,
  Wallet,
  Crown,
  Activity,
  RotateCcw,
  Headset,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import LoadingScreen from "@/components/loading-screen";
import { getTenantUrl } from "@/lib/navigation";
import { useTenantStore } from "@/lib/tenant-store";
import {
  useOutletStore,
  loadSavedOutletId,
  saveOutletId,
} from "@/lib/outlet-context";
import { isServiceTemplate } from "@/lib/product-types";
import { canAccess } from "@/lib/permissions";
import { canAccessBusinessRoute } from "@/lib/business-route-access";
import { resolveReturnSettings } from "@/lib/return-settings";
import ActivityTracker from "@/components/analytics/ActivityTracker";
import BusinessErrorTracker from "@/components/analytics/BusinessErrorTracker";
import MicrosoftClarity from "@/components/analytics/microsoft-clarity";
import AppHeader from "@/components/business/app-header";

export default function BusinessLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [ready, setReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [permissions, setPermissions] = useState([]);
  const [suspended, setSuspended] = useState(null);

  /* Outlet context switch state */
  const outletId = useOutletStore((s) => s.outletId);

  const outlets = useOutletStore((s) => s.outlets);

  const setOutletId = useOutletStore((s) => s.setOutletId);

  const setOutlets = useOutletStore((s) => s.setOutlets);

  useEffect(() => {
    if (!pathname || pathname == undefined) return;

    if (pathname === "/business/login") {
      /*
       * Login is public. Keep the dashboard gate unarmed and drop any stale
       * identity from a previous session, otherwise the route guard would
       * bounce an unauthenticated visitor straight back to /business.
       */
      setReady(false);
      setUser(null);
      setTenant(null);
      setPermissions([]);
      setSuspended(null);
      return;
    }
    const t =
      typeof window !== "undefined"
        ? localStorage.getItem("indocia-token")
        : null;
    const storedUser = localStorage.getItem("indocia-user");
    let currentUser = null;

    try {
      currentUser = storedUser ? JSON.parse(storedUser) : null;
    } catch {
      localStorage.removeItem("indocia-user");
    }

    const businessRoles = ["owner", "manager", "staff", "super_admin"];

    if (!t || !businessRoles.includes(currentUser?.role)) {
      router.replace("/business/login");
      return;
    } else
      fetch("/api/business/me", {
        headers: { Authorization: `Bearer ${t}` },
      }).then(async (r) => {
        if (!r.ok) {
          /*
           * A suspended business is refused by /business/me with a
           * 403 + error:"tenant_suspended". Show the reason instead of
           * bouncing to login, so the owner knows to contact support
           * rather than thinking their password broke. The token is
           * kept so restoring access brings them straight back.
           */
          if (r.status === 403) {
            const body = await r.json().catch(() => ({}));

            if (body?.error === "tenant_suspended") {
              setSuspended({
                message:
                  body.message ||
                  "This store is currently unavailable. Please contact Indocia support.",
                since: body.suspendedAt || null,
              });
              return;
            }
          }

          localStorage.removeItem("indocia-token");
          router.replace("/business/login");
          return;
        }
        const d = await r.json();
        setUser(d.user);
        setTenant(d.tenant);
        setPermissions(Array.isArray(d.user?.permissions) ? d.user.permissions : []);
        useTenantStore.getState().setTenant(d.tenant);

        /*
         * Load this tenant's outlets for the context switcher (only
         * shown when the multi-outlet module is on and there are 2+).
         */
        const modules = Array.isArray(d.tenant?.enabledModules)
          ? d.tenant.enabledModules
          : [];

        if (modules.includes("multiOutlet")) {
          fetch("/api/business/outlets", {
            headers: { Authorization: `Bearer ${t}` },
          })
            .then((res) => (res.ok ? res.json() : { outlets: [] }))
            .then((result) => {
              const list = (result.outlets || []).filter(
                (o) => o.isActive !== false,
              );

              setOutlets(list);

              const saved = loadSavedOutletId(d.tenant?.slug);

              setOutletId(
                saved === "all" || list.some((o) => o.id === saved)
                  ? saved
                  : "all",
              );
            })
            .catch(() => {});
        } else {
          setOutlets([]);

          setOutletId("all");
        }

        setReady(true);
      });
  }, [pathname]);

  // Auto-close on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  /*
   * One gate for every business page. The sidebar hides links a user cannot
   * use, but that is only cosmetic - this uses the authoritative role and
   * permissions from /business/me to bounce deep links and typed URLs before
   * the page content is rendered. See lib/business-route-access.js for the
   * route -> role/permission map (deny-by-default for unknown routes).
   */
  useEffect(() => {
    if (!ready || !pathname) return;

    /* `ready` is only set after /business/me, so a missing user is a broken session. */
    if (!user) {
      localStorage.removeItem("indocia-token");
      localStorage.removeItem("indocia-user");
      localStorage.removeItem("indocia-tenant");
      router.replace("/business/login");
      return;
    }

    if (pathname !== "/business" && !canAccessBusinessRoute(pathname, user)) {
      router.replace("/business");
    }
  }, [ready, pathname, user, router]);

  // Lock body scroll while mobile sidebar open
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = sidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  if (pathname === "/business/login") return <>{children}</>;

  /*
   * Suspended by the platform. Takes over the whole shell - there is
   * no point rendering a nav whose every link would 403. The token is
   * deliberately left in localStorage so a restore drops the owner
   * straight back into a working dashboard.
   */
  if (suspended) {
    return (
      <div className="dashboard-scope flex min-h-[100dvh] items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger-surface">
            <ShieldOff className="h-7 w-7 text-danger" />
          </div>

          <h1 className="mt-6 text-2xl font-bold text-foreground">
            This store is unavailable
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {suspended.message}
          </p>

          <p className="mt-4 text-xs text-muted-foreground">
            Your data is safe and will be here when access is restored.
          </p>

          <div className="mt-7 flex items-center justify-center gap-3">
            <Link
              href="/legal/contact"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Contact support
            </Link>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Check again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!ready)
    return (
      <LoadingScreen
        title="Loading dashboard..."
        subtitle="Fetching your account"
      />
    );

  /* Keep the page hidden while the effect above performs the redirect. */
  if (!canAccessBusinessRoute(pathname, user))
    return (
      <LoadingScreen
        title="Checking access..."
        subtitle="Taking you back to the dashboard"
      />
    );

  const logout = () => {
    localStorage.clear();
    router.replace("/business/login");
  };

  /*
   * Feature gating for nav items: only features activated on the
   * Features page appear in the sidebar. The server-resolved set
   * comes from /business/me (tenants.enabledModules mirrors the
   * feature_activations table).
   */
  const enabledModules = Array.isArray(tenant?.enabledModules)
    ? tenant.enabledModules
    : [];

  const hasModule = (key) => enabledModules.includes(key);

  const NavItem = ({ href, icon: Icon, children }) => {
    /* Belt-and-braces: never render a link this user cannot follow. */
    if (!canAccessBusinessRoute(href, user)) return null;

    const active = pathname === href;
    return (
      <Link
        href={href}
        className={`flex flex-1 items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
          active
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <Icon className="h-4 w-4" />
        {children}
      </Link>
    );
  };

  return (
    <div className="dashboard-scope min-h-[100dvh] bg-background pb-[env(safe-area-inset-bottom)] text-foreground">
      {/* Reports dashboard page views for tenant activity analytics. */}
      <ActivityTracker />
      <BusinessErrorTracker />
      <MicrosoftClarity />

      {/* Backdrop (mobile only) */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-40 animate-in fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r flex flex-col transform transition-transform duration-200 ease-out ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      >
        <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3 font-bold lg:border-b-0 lg:py-5">
          <Link href="/" className="hidden lg:flex lg:items-center">
            <span className="inline-flex h-10 w-32 items-center justify-center overflow-hidden rounded-xl bg-primary text-primary-foreground shadow-lg">
              <img
                src="/indocia.webp"
                alt="Indocia"
                className="h-12 w-28 rounded-xl object-cover"
              />
            </span>
          </Link>
          <span className="flex items-center gap-2 text-sm font-bold text-neutral-800 lg:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <LayoutDashboard className="h-3.5 w-3.5" />
            </span>
            Menu
          </span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 shadow-sm transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary active:scale-95 lg:hidden"
            aria-label="Close menu"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>
        <nav className="space-y-1 flex-1 overflow-y-auto px-4">
          {/* OUTLET CONTEXT SWITCHER */}
          {outlets.length > 1 && (
            <div className="mb-2 rounded-xl bg-muted p-2">
              <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wide text-neutral-400">
                Outlet
              </p>
              <select
                value={outletId}
                onChange={(e) => {
                  setOutletId(e.target.value);

                  saveOutletId(tenant?.slug, e.target.value);
                }}
                className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-2 text-sm font-medium"
              >
                <option value="all">All outlets</option>
                {outlets.map((outlet) => (
                  <option key={outlet.id} value={outlet.id}>
                    {outlet.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <NavItem href="/business" icon={LayoutDashboard}>
            Dashboard
          </NavItem>
          {canAccess(permissions, "products", "read") && (
            <NavItem href="/business/categories" icon={FolderTree}>
              Categories
            </NavItem>
          )}
          {canAccess(permissions, "products", "read") && (
            <NavItem href="/business/products" icon={Package}>
              {isServiceTemplate(tenant?.template) ? "Services" : "Products"}
            </NavItem>
          )}
          {canAccess(permissions, "orders", "read") && (
            <NavItem href="/business/orders" icon={ClipboardList}>
              {isServiceTemplate(tenant?.template) ? "Appointments" : "Orders"}
            </NavItem>
          )}
          {/*
            Returns appears only once the business has switched them on in
            Settings, so the menu reflects what the storefront actually offers.
            The page itself is reachable directly and can enable them too.
          */}
          {canAccess(permissions, "orders", "read") &&
            resolveReturnSettings(tenant).enabled && (
              <NavItem href="/business/returns" icon={RotateCcw}>
                Returns
              </NavItem>
            )}
          {canAccess(permissions, "resources", "read") && hasModule("resources") && (
            <NavItem href="/business/resources" icon={Armchair}>
              Resources
            </NavItem>
          )}
          {canAccess(permissions, "inventory", "read") && hasModule("inventory") && (
            <NavItem href="/business/inventory" icon={Boxes}>
              Inventory
            </NavItem>
          )}
          {canAccess(permissions, "outlets", "read") && hasModule("multiOutlet") && (
            <NavItem href="/business/outlets" icon={Building2}>
              Outlets
            </NavItem>
          )}
          {canAccess(permissions, "customers", "read") && hasModule("customers") && (
            <NavItem href="/business/customers" icon={Contact}>
              Customers
            </NavItem>
          )}
          {/*
            Activity is deliberately NOT behind hasModule("customers").
            What the badge counts (logins, failed attempts, storefront
            traffic) is what a business checks right after onboarding, and
            navs that only appear once a paid module is switched on leave the
            page unreachable for the businesses most likely to need it. The
            page itself renders the unlock prompt when the module is off, so
            the link is always safe to show.
          */}
          {canAccess(permissions, "customers", "read") && (
            <NavItem href="/business/activity" icon={Activity}>
              Activity
            </NavItem>
          )}
          {/*
            * The customer-facing modules (Wallet, Membership, Referral Rewards) get
            * sidebar entries of their own. They are also reachable from the
            * Feature page's Manage panel - that is where the activation that
            * unlocks them lives - but those pages hold live data a business
            * works from daily (balances, tiers, who has qualified), so
            * burying them behind a settings panel makes a paid feature look
            * like it did not activate.
            *
            * Note the deliberate key asymmetry: the permission key is `wallet`
            * while the feature key is `customerWallet`. hasModule() reads the
            * feature mirror; canAccess() reads the permission grant.
            */}
          {canAccess(permissions, "wallet", "read") &&
            hasModule("customerWallet") && (
              <NavItem href="/business/wallet" icon={Wallet}>
                Wallet
              </NavItem>
            )}
          {canAccess(permissions, "membership", "read") &&
            hasModule("membership") && (
              <NavItem href="/business/membership" icon={Crown}>
                Membership
              </NavItem>
            )}
          {canAccess(permissions, "coupons", "read") &&
            hasModule("coupons") && (
              <NavItem href="/business/coupons" icon={Gift}>
                Referral Rewards
              </NavItem>
            )}
          {canAccess(permissions, "invoices", "read") && hasModule("invoices") && (
            <NavItem href="/business/invoices" icon={ReceiptText}>
              Invoices
            </NavItem>
          )}
          {/*
            * "staff" is in the list on purpose: a staff member reaches
            * this page for the Attendance tab, so hiding it from them
            * would silently break their clock-in. The feature gate is
            * what hides the item from a tenant that hasn't paid.
            *
            * Staff cannot manage the team, so the label follows what they
            * can actually do here. Owners and managers keep the full name.
          */}
          {["owner", "manager", "staff", "super_admin"].includes(user?.role) &&
            hasModule("teams") && (
              <NavItem href="/business/team" icon={Users}>
                {user?.role === "staff" ? "Attendance" : "Team & Staff"}
              </NavItem>
            )}
          {/*
            * Settings moved into the header's profile dropdown; the sidebar
            * keeps the working surfaces only. Features left the nav list
            * too - billing is a destination, not a workflow step, so it
            * lives in the footer as its own banner right above Help.
            */}
        </nav>
        <div className="border-t p-4 shrink-0">
          {["owner", "manager", "super_admin"].includes(user?.role) && (
            <Link
              href="/business/features"
              className="mb-3 flex items-center gap-2.5 rounded-lg bg-primary px-2.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block">Features</span>
                <span className="block text-[10px] font-medium text-primary-foreground/80">
                  Plan &amp; add-on modules
                </span>
              </span>
            </Link>
          )}
          <Link
            href="/business/customer-support"
            className={`mb-3 flex items-center gap-3 rounded-xl border px-3 py-3 text-sm font-semibold shadow-sm transition-colors ${
              pathname === "/business/customer-support"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-slate-200 bg-white text-slate-900 hover:border-primary/40 hover:bg-primary/5"
            }`}
          >
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              pathname === "/business/customer-support"
                ? "bg-white/15 text-primary-foreground"
                : "bg-primary/10 text-primary ring-1 ring-primary/10"
            }`}>
              <Headset className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block">Help &amp; Support</span>
              <span className={`block text-[11px] font-medium ${pathname === "/business/customer-support" ? "text-primary-foreground/80" : "text-slate-500"}`}>
                Get help on WhatsApp
              </span>
            </span>
          </Link>
          {tenant?.slug && (
            <Link href={getTenantUrl(tenant.slug)} target="_blank">
              <Button variant="secondary" size="sm" className="mb-2 w-full">
                <Store className="h-3.5 w-3.5 mr-2" />
                View storefront
              </Button>
            </Link>
          )}
        </div>
      </aside>

      {/* MAIN HEADER - one merged bar for every page: hamburger (mobile),
          the page's icon + name on the left, the live notification bell and
          profile on the right. The old mobile logo bar folded into this. */}
      <div className="sticky top-0 z-30 lg:ml-64">
        <AppHeader
          user={user}
          tenant={tenant}
          onLogout={logout}
          onMenuClick={() => setSidebarOpen(true)}
        />
      </div>

      {/* Main content */}
      <main className="lg:ml-64 min-h-[calc(100dvh-3.5rem)] overflow-x-hidden bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 lg:pb-6">
        {children}
      </main>
    </div>
  );
}

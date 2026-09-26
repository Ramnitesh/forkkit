"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  Settings,
  LogOut,
  Store,
  FolderTree,
  Menu,
  X,
  Wallet,
  ReceiptText,
  Users,
  Armchair,
  Boxes,
  Building2,
  Contact,
  Crown,
  Sparkles,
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

export default function BusinessLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [ready, setReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [permissions, setPermissions] = useState([]);

  /* Outlet context switch state */
  const outletId = useOutletStore((s) => s.outletId);

  const outlets = useOutletStore((s) => s.outlets);

  const setOutletId = useOutletStore((s) => s.setOutletId);

  const setOutlets = useOutletStore((s) => s.setOutlets);

  useEffect(() => {
    if (!pathname || pathname == undefined) return;
    if (pathname === "/business/login") {
      setReady(true);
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

  // Lock body scroll while mobile sidebar open
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = sidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  if (pathname === "/business/login") return <>{children}</>;
  if (!ready)
    return (
      <LoadingScreen
        title="Loading dashboard..."
        subtitle="Fetching your account"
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

  const NavItem = ({ href, icon: Icon, children }) => (
    <Link
      href={href}
      className={`flex flex-1 items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium ${pathname === href ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}
    >
      <Icon className="h-4 w-4" />
      {children}
    </Link>
  );

  return (
    <div className="min-h-screen bg-neutral-50">
      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b flex items-center justify-between px-4 h-14">
        <button
          onClick={() => setSidebarOpen(true)}
          className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-neutral-100"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 font-bold">
          <span className="inline-flex h-10 w-32 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 text-white text-sm">
            <img
              src="/indocia.webp"
              alt="Indocia"
              className="h-12 w-28 rounded-xl object-cover"
            />
          </span>
        </div>
        <div className="w-9" />
      </header>

      {/* Backdrop (mobile only) */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-40 animate-in fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r flex flex-col transform transition-transform duration-200 ease-out
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      >
        <div className="flex items-center justify-between font-bold px-4 py-4 lg:py-5">
          <Link href="/">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-10 w-32 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-500 text-white shadow">
                <img
                  src="/indocia.webp"
                  alt="Indocia"
                  className="h-12 w-28 rounded-xl object-cover"
                />
              </span>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden h-8 w-8 flex items-center justify-center rounded-lg hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="space-y-1 flex-1 overflow-y-auto px-4">
          {/* OUTLET CONTEXT SWITCHER */}
          {outlets.length > 1 && (
            <div className="mb-2 rounded-xl bg-neutral-100 p-2">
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
          {canAccess(permissions, "membership", "read") && hasModule("membership") && (
            <NavItem href="/business/membership" icon={Crown}>
              Membership
            </NavItem>
          )}
          {canAccess(permissions, "wallet", "read") && hasModule("customerWallet") && (
            <NavItem href="/business/wallet" icon={Wallet}>
              Wallet & Loyalty
            </NavItem>
          )}
          {canAccess(permissions, "invoices", "read") && hasModule("invoices") && (
            <NavItem href="/business/invoices" icon={ReceiptText}>
              Invoices
            </NavItem>
          )}
          {["owner", "manager", "staff", "super_admin"].includes(user?.role) && (
            <NavItem href="/business/team" icon={Users}>
              Team &amp; Staff
            </NavItem>
          )}
          {/* No "settings" grant in the catalog — owner/manager area. */}
          {["owner", "manager", "super_admin"].includes(user?.role) && (
            <NavItem href="/business/settings" icon={Settings}>
              Settings
            </NavItem>
          )}
          {/* Feature activation/billing is owner/manager territory. */}
          {["owner", "manager", "super_admin"].includes(user?.role) && (
            <NavItem href="/business/features" icon={Sparkles}>
              Features
            </NavItem>
          )}
        </nav>
        <div className="border-t p-4 shrink-0">
          <div className="px-1 py-2">
            <div className="text-xs text-muted-foreground">Signed in as</div>
            <div className="text-sm font-semibold truncate">{user?.name}</div>
            <div className="text-xs text-muted-foreground capitalize truncate">
              {user?.role} · {tenant?.name}
            </div>
          </div>
          {tenant?.slug && (
            <Link href={getTenantUrl(tenant.slug)} target="_blank">
              <Button variant="outline" size="sm" className="w-full mb-2">
                <Store className="h-3.5 w-3.5 mr-2" />
                View storefront
              </Button>
            </Link>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="w-full justify-start"
          >
            <LogOut className="h-3.5 w-3.5 mr-2" />
            Log out
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="lg:ml-64 min-h-screen p-4 sm:p-6 overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Store,
  Users,
  CreditCard,
  Package,
  LogOut,
  Menu,
  X,
  ShieldCheck,
} from "lucide-react";

const menu = [
  {
    label: "Dashboard",
    href: "/platform",
    icon: LayoutDashboard,
  },
  {
    label: "Stores",
    href: "/platform?view=tenants",
    icon: Store,
  },
  {
    label: "Users",
    href: "/platform?view=users",
    icon: Users,
  },
  {
    label: "Subscriptions",
    href: "/platform?view=subscriptions",
    icon: CreditCard,
  },
  {
    label: "Plans",
    href: "/platform?view=plans",
    icon: Package,
  },
];

export default function PlatformLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeView, setActiveView] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setActiveView(params.get("view") || "");
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("indocia-token");
    const storedUser = localStorage.getItem("indocia-user");

    // No token
    if (!token) {
      router.replace("/business/login");
      return;
    }

    // Check stored user
    let parsedUser = null;

    try {
      parsedUser = storedUser ? JSON.parse(storedUser) : null;
    } catch {
      parsedUser = null;
    }

    // Only platform admin can access /platform
    if (!parsedUser || parsedUser.role !== "admin") {
      localStorage.removeItem("indocia-token");
      localStorage.removeItem("indocia-user");
      localStorage.removeItem("indocia-tenant");

      router.replace("/business/login");
      return;
    }

    fetch("/api/platform?action=me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Authentication failed");
        }

        // Verify role from server as well
        if (!data.user || data.user.role !== "admin") {
          throw new Error("Platform administrator access required");
        }

        setUser(data.user);
      })
      .catch((error) => {
        console.error("Platform authentication failed:", error);

        localStorage.removeItem("indocia-token");
        localStorage.removeItem("indocia-user");
        localStorage.removeItem("indocia-tenant");

        router.replace("/business/login");
      })
      .finally(() => {
        setCheckingAuth(false);
      });
  }, [router]);

  function logout() {
    localStorage.removeItem("indocia-token");
    localStorage.removeItem("indocia-user");
    localStorage.removeItem("indocia-tenant");

    router.replace("/business/login");
  }

  function isActive(item) {
    if (item.label === "Dashboard") {
      return pathname === "/platform" && !activeView;
    }

    if (item.label === "Stores") {
      return activeView === "tenants";
    }

    if (item.label === "Users") {
      return activeView === "users";
    }

    if (item.label === "Subscriptions") {
      return activeView === "subscriptions";
    }

    if (item.label === "Plans") {
      return activeView === "plans";
    }

    return false;
  }

  if (checkingAuth || !user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center mx-auto mb-4">
            {/* <ShieldCheck className="h-5 w-5 text-white" /> */}
            <img
              src="/indocia_logo.png"
              alt="Indocia"
              className="h-10 w-10 rounded-xl object-cover"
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

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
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
          {/* Logo */}
          <div className="h-20 px-6 flex items-center justify-between border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center">
                {/* <ShieldCheck className="h-5 w-5" /> */}
                <img
                  src="/indocia_logo.png"
                  alt="Indocia"
                  className="h-10 w-10 rounded-xl object-cover"
                />
              </div>

              <div>
                <div className="font-bold text-lg">Indocia</div>

                <div className="text-xs text-slate-400">Platform Admin</div>
              </div>
            </div>

            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-2 rounded-lg hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-1">
            {menu.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);

              return (
                <button
                  key={item.label}
                  onClick={() => {
                    const url = item.href;

                    const params = new URLSearchParams(url.split("?")[1] || "");

                    setActiveView(params.get("view") || "");

                    router.push(url);
                    setMobileOpen(false);
                  }}
                  className={`
                    w-full flex items-center gap-3
                    px-4 py-3 rounded-xl
                    text-sm font-medium
                    transition
                    ${
                      active
                        ? "bg-indigo-600 text-white"
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }
                  `}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Admin */}
          <div className="p-4 border-t border-white/10">
            <div className="rounded-xl bg-white/5 p-3 mb-3">
              <div className="text-sm font-medium truncate">
                {user.name || "Platform Admin"}
              </div>

              <div className="text-xs text-slate-400 truncate mt-1">
                {user.email}
              </div>
            </div>

            <button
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
              <LogOut className="h-5 w-5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="lg:pl-72">
        {/* Mobile header */}
        <header className="lg:hidden h-16 bg-white border-b flex items-center px-4">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg hover:bg-slate-100"
          >
            <Menu className="h-6 w-6" />
          </button>

          <div className="ml-3 font-bold text-slate-900">Indocia Platform</div>
        </header>

        {children}
      </div>
    </div>
  );
}

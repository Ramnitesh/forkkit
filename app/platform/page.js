"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Store,
  Users,
  CreditCard,
  IndianRupee,
  AlertTriangle,
  Gift,
  Search,
  RefreshCw,
  MoreVertical,
  Eye,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Crown,
} from "lucide-react";
import { motion } from "framer-motion";

export default function PlatformPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const view = searchParams.get("view") || "dashboard";

  const [dashboard, setDashboard] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [users, setUsers] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [plans, setPlans] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");

  const [selectedTenant, setSelectedTenant] = useState(null);
  const [selectedSubscription, setSelectedSubscription] = useState(null);

  const [error, setError] = useState("");

  async function api(action) {
    const token = localStorage.getItem("indocia-token");

    const response = await fetch(`/api/platform?action=${action}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Request failed");
    }

    return data;
  }

  async function loadData(showLoader = true) {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const [
        dashboardData,
        tenantsData,
        usersData,
        subscriptionsData,
        plansData,
      ] = await Promise.all([
        api("dashboard"),
        api("tenants"),
        api("users"),
        api("subscriptions"),
        api("plans"),
      ]);

      setDashboard(dashboardData.dashboard);
      setTenants(tenantsData.tenants || []);
      setUsers(usersData.users || []);
      setSubscriptions(subscriptionsData.subscriptions || []);
      setPlans(plansData.plans || []);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function navigate(nextView) {
    if (nextView === "dashboard") {
      router.push("/platform");
    } else {
      router.push(`/platform?view=${nextView}`);
    }

    setSearch("");
  }

  const filteredTenants = tenants.filter((t) => {
    const q = search.toLowerCase();

    return (
      t.name?.toLowerCase().includes(q) ||
      t.slug?.toLowerCase().includes(q) ||
      t.email?.toLowerCase().includes(q)
    );
  });

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase();

    return (
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.tenantName?.toLowerCase().includes(q)
    );
  });

  const filteredSubscriptions = subscriptions.filter((s) => {
    const q = search.toLowerCase();

    return (
      s.tenantName?.toLowerCase().includes(q) ||
      s.planName?.toLowerCase().includes(q) ||
      s.status?.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <main className="p-6 lg:p-8">
        <div className="animate-pulse space-y-6">
          <div className="h-10 bg-slate-200 rounded-xl w-64" />

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-32 bg-white rounded-2xl" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {view === "dashboard" && "Platform Dashboard"}
            {view === "tenants" && "Stores"}
            {view === "users" && "Users"}
            {view === "subscriptions" && "Subscriptions"}
            {view === "plans" && "Subscription Plans"}
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Manage your Indocia platform
          </p>
        </div>

        <button
          onClick={() => loadData(false)}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border rounded-xl text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Dashboard */}
      {view === "dashboard" && dashboard && <Dashboard dashboard={dashboard} />}

      {/* Search */}
      {view !== "dashboard" && (
        <div className="mb-6 relative max-w-xl">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${view}...`}
            className="w-full h-11 pl-11 pr-4 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>
      )}

      {/* Tenants */}
      {view === "tenants" && (
        <TenantsTable
          tenants={filteredTenants}
          onView={setSelectedTenant}
          onRefresh={() => loadData(false)}
        />
      )}

      {/* Users */}
      {view === "users" && (
        <UsersTable users={filteredUsers} onRefresh={() => loadData(false)} />
      )}

      {/* Subscriptions */}
      {view === "subscriptions" && (
        <SubscriptionsTable
          subscriptions={filteredSubscriptions}
          onChange={setSelectedSubscription}
        />
      )}

      {/* Plans */}
      {view === "plans" && (
        <PlansTable plans={plans} onRefresh={() => loadData(false)} />
      )}

      {/* Tenant modal */}
      {selectedTenant && (
        <TenantModal
          tenantId={selectedTenant.id}
          onClose={() => setSelectedTenant(null)}
          onRefresh={() => loadData(false)}
        />
      )}

      {/* Subscription modal */}
      {selectedSubscription && (
        <ChangeSubscriptionModal
          subscription={selectedSubscription}
          plans={plans}
          onClose={() => setSelectedSubscription(null)}
          onRefresh={() => loadData(false)}
        />
      )}
    </main>
  );
}

/* =========================================================
   DASHBOARD
========================================================= */

function Dashboard({ dashboard }) {
  const cards = [
    {
      label: "Total Stores",
      value: dashboard.tenants,
      icon: Store,
    },
    {
      label: "Total Users",
      value: dashboard.users,
      icon: Users,
    },
    {
      label: "Active Subscriptions",
      value: dashboard.activeSubscriptions,
      icon: CreditCard,
    },
    {
      label: "Free Stores",
      value: dashboard.freeTenants,
      icon: Gift,
    },
    {
      label: "Expired",
      value: dashboard.expiredSubscriptions,
      icon: AlertTriangle,
    },
    {
      label: "Revenue",
      value: `₹${Number(dashboard.revenue || 0).toLocaleString("en-IN")}`,
      icon: IndianRupee,
    },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {cards.map((card, index) => {
          const Icon = card.icon;

          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="bg-white rounded-2xl border border-slate-200 p-5"
            >
              <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <Icon className="h-5 w-5" />
              </div>

              <div className="text-2xl font-bold text-slate-900">
                {card.value}
              </div>

              <div className="text-xs text-slate-500 mt-1">{card.label}</div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-8 grid lg:grid-cols-2 gap-6">
        <div className="bg-white border rounded-2xl p-6">
          <h2 className="font-semibold text-slate-900">Platform Overview</h2>

          <div className="mt-5 space-y-4">
            <ProgressRow
              label="Active subscriptions"
              value={dashboard.activeSubscriptions}
              total={Math.max(dashboard.tenants, 1)}
            />

            <ProgressRow
              label="Free stores"
              value={dashboard.freeTenants}
              total={Math.max(dashboard.tenants, 1)}
            />

            <ProgressRow
              label="Expired subscriptions"
              value={dashboard.expiredSubscriptions}
              total={Math.max(dashboard.tenants, 1)}
            />
          </div>
        </div>

        <div className="bg-slate-950 text-white rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-yellow-400" />

            <div>
              <h2 className="font-semibold">Indocia Platform</h2>

              <p className="text-sm text-slate-400">
                Your shop, online in 60 seconds
              </p>
            </div>
          </div>

          <div className="mt-8 text-sm text-slate-300">
            Manage stores, users, subscriptions and plans from one place.
          </div>
        </div>
      </div>
    </div>
  );
}

function ProgressRow({ label, value, total }) {
  const percentage = Math.min(100, Math.round((value / total) * 100));

  return (
    <div>
      <div className="flex justify-between text-sm mb-2">
        <span className="text-slate-600">{label}</span>

        <span className="font-medium text-slate-900">{value}</span>
      </div>

      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full bg-indigo-600 rounded-full"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

/* =========================================================
   TENANTS
========================================================= */

function TenantsTable({ tenants, onView }) {
  return (
    <div className="bg-white border rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left px-5 py-4 font-semibold">Store</th>

              <th className="text-left px-5 py-4 font-semibold">Contact</th>

              <th className="text-left px-5 py-4 font-semibold">Plan</th>

              <th className="text-left px-5 py-4 font-semibold">Status</th>

              <th className="text-right px-5 py-4 font-semibold">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {tenants.map((tenant) => (
              <tr key={tenant.id} className="hover:bg-slate-50">
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-900">
                    {tenant.name}
                  </div>

                  <div className="text-xs text-slate-400 mt-1">
                    /{tenant.slug}
                  </div>
                </td>

                <td className="px-5 py-4">
                  <div>{tenant.email || "-"}</div>

                  <div className="text-xs text-slate-400">
                    {tenant.phone || ""}
                  </div>
                </td>

                <td className="px-5 py-4">
                  <span className="inline-flex px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium">
                    {tenant.planName || "No plan"}
                  </span>
                </td>

                <td className="px-5 py-4">
                  <StatusBadge status={tenant.subscriptionStatus} />
                </td>

                <td className="px-5 py-4 text-right">
                  <button
                    onClick={() => onView(tenant)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100"
                  >
                    <Eye className="h-4 w-4" />
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!tenants.length && <EmptyState text="No stores found." />}
    </div>
  );
}

/* =========================================================
   USERS
========================================================= */

function UsersTable({ users }) {
  return (
    <div className="bg-white border rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left px-5 py-4">User</th>

              <th className="text-left px-5 py-4">Store</th>

              <th className="text-left px-5 py-4">Role</th>

              <th className="text-right px-5 py-4">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="px-5 py-4">
                  <div className="font-medium">{user.name || "Unnamed"}</div>

                  <div className="text-xs text-slate-400">{user.email}</div>
                </td>

                <td className="px-5 py-4">
                  {user.tenantName ? (
                    <>
                      <div>{user.tenantName}</div>

                      <div className="text-xs text-slate-400">
                        /{user.tenantSlug}
                      </div>
                    </>
                  ) : (
                    <span className="text-slate-400">Platform</span>
                  )}
                </td>

                <td className="px-5 py-4">
                  <RoleBadge role={user.role} />
                </td>

                <td className="px-5 py-4 text-right">
                  <button className="p-2 rounded-lg hover:bg-slate-100">
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!users.length && <EmptyState text="No users found." />}
    </div>
  );
}

/* =========================================================
   SUBSCRIPTIONS
========================================================= */

function SubscriptionsTable({ subscriptions, onChange }) {
  return (
    <div className="bg-white border rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b">
            <tr>
              <th className="text-left px-5 py-4">Store</th>

              <th className="text-left px-5 py-4">Plan</th>

              <th className="text-left px-5 py-4">Amount</th>

              <th className="text-left px-5 py-4">Status</th>

              <th className="text-left px-5 py-4">Expiry</th>

              <th className="text-right px-5 py-4">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {subscriptions.map((subscription) => (
              <tr key={subscription.id}>
                <td className="px-5 py-4">
                  <div className="font-medium">{subscription.tenantName}</div>

                  <div className="text-xs text-slate-400">
                    /{subscription.tenantSlug}
                  </div>
                </td>

                <td className="px-5 py-4">{subscription.planName}</td>

                <td className="px-5 py-4">
                  ₹{Number(subscription.amount || 0).toLocaleString("en-IN")}
                </td>

                <td className="px-5 py-4">
                  <StatusBadge status={subscription.status} />
                </td>

                <td className="px-5 py-4">
                  {subscription.expiresAt
                    ? new Date(subscription.expiresAt).toLocaleDateString(
                        "en-IN",
                      )
                    : "No expiry"}
                </td>

                <td className="px-5 py-4 text-right">
                  <button
                    onClick={() => onChange(subscription)}
                    className="px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  >
                    Change
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!subscriptions.length && <EmptyState text="No subscriptions found." />}
    </div>
  );
}

/* =========================================================
   PLANS
========================================================= */

function PlansTable({ plans }) {
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
      {plans.map((plan) => (
        <div key={plan.id} className="bg-white border rounded-2xl p-6">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-bold text-lg">{plan.name}</h3>

              <div className="text-xs text-slate-400 mt-1">{plan.slug}</div>
            </div>

            {plan.active ? (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-green-50 text-green-700">
                <CheckCircle2 className="h-3 w-3" />
                Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-red-50 text-red-700">
                <XCircle className="h-3 w-3" />
                Inactive
              </span>
            )}
          </div>

          <div className="mt-6">
            <span className="text-3xl font-bold">
              ₹{Number(plan.price || 0).toLocaleString("en-IN")}
            </span>

            {plan.durationDays && (
              <span className="text-sm text-slate-400">
                / {plan.durationDays} days
              </span>
            )}
          </div>

          <p className="text-sm text-slate-500 mt-4 min-h-10">
            {plan.description || "No description"}
          </p>

          <div className="mt-5 space-y-2">
            {(Array.isArray(plan.features) ? plan.features : []).map(
              (feature, index) => (
                <div key={index} className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />

                  <span>{feature}</span>
                </div>
              ),
            )}
          </div>

          <button className="mt-6 w-full flex items-center justify-center gap-2 h-10 rounded-xl border hover:bg-slate-50">
            <Pencil className="h-4 w-4" />
            Edit Plan
          </button>
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   TENANT MODAL
========================================================= */

function TenantModal({ tenantId, onClose, onRefresh }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/platform?action=tenant&tenantId=${tenantId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await res.json();

      setData(result);
      setLoading(false);
    }

    load();
  }, [tenantId]);

  return (
    <Modal onClose={onClose}>
      {loading ? (
        <div className="py-12 text-center">Loading store...</div>
      ) : (
        <>
          <div className="flex items-start justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold">{data?.tenant?.name}</h2>

              <p className="text-sm text-slate-500">/{data?.tenant?.slug}</p>
            </div>

            <StatusBadge status={data?.subscriptions?.[0]?.status} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Info label="Email" value={data?.tenant?.email} />
            <Info label="Phone" value={data?.tenant?.phone} />
            <Info label="Address" value={data?.tenant?.address} />
            <Info label="Template" value={data?.tenant?.template} />
          </div>

          <div className="mt-7">
            <h3 className="font-semibold mb-3">Store Users</h3>

            <div className="border rounded-xl divide-y">
              {(data?.users || []).map((user) => (
                <div
                  key={user.id}
                  className="px-4 py-3 flex items-center justify-between"
                >
                  <div>
                    <div className="font-medium text-sm">
                      {user.name || "Unnamed"}
                    </div>

                    <div className="text-xs text-slate-400">{user.email}</div>
                  </div>

                  <RoleBadge role={user.role} />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-7">
            <h3 className="font-semibold mb-3">Subscription History</h3>

            <div className="space-y-2">
              {(data?.subscriptions || []).map((subscription) => (
                <div
                  key={subscription.id}
                  className="border rounded-xl p-4 flex justify-between"
                >
                  <div>
                    <div className="font-medium">{subscription.planName}</div>

                    <div className="text-xs text-slate-400">
                      {subscription.planSlug}
                    </div>
                  </div>

                  <StatusBadge status={subscription.status} />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-7 flex justify-end">
            <button onClick={onClose} className="px-4 py-2 rounded-xl border">
              Close
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

/* =========================================================
   CHANGE SUBSCRIPTION MODAL
========================================================= */

function ChangeSubscriptionModal({ subscription, plans, onClose, onRefresh }) {
  const [planId, setPlanId] = useState(subscription.planId);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    try {
      setSaving(true);
      setError("");

      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/platform", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "change-subscription",
          tenantId: subscription.tenantId,
          planId,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Unable to change subscription");
      }

      onRefresh();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2 className="text-xl font-bold">Change Subscription</h2>

      <p className="text-sm text-slate-500 mt-1">{subscription.tenantName}</p>

      {error && (
        <div className="mt-5 p-3 rounded-xl bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="mt-6">
        <label className="text-sm font-medium">Subscription Plan</label>

        <select
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
          className="mt-2 w-full h-11 rounded-xl border px-3 outline-none focus:ring-2 focus:ring-indigo-500/20"
        >
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id} disabled={!plan.active}>
              {plan.name} — ₹{Number(plan.price || 0).toLocaleString("en-IN")}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-7 flex justify-end gap-3">
        <button
          onClick={onClose}
          disabled={saving}
          className="px-4 py-2.5 rounded-xl border"
        >
          Cancel
        </button>

        <button
          onClick={save}
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Change Plan"}
        </button>
      </div>
    </Modal>
  );
}

/* =========================================================
   COMMON
========================================================= */

function StatusBadge({ status }) {
  if (!status) {
    return <span className="text-xs text-slate-400">—</span>;
  }

  const active = status === "active";

  return (
    <span
      className={`
        inline-flex items-center gap-1
        px-2.5 py-1 rounded-full
        text-xs font-medium
        ${
          active
            ? "bg-green-50 text-green-700"
            : status === "expired"
              ? "bg-red-50 text-red-700"
              : "bg-slate-100 text-slate-600"
        }
      `}
    >
      {active ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <XCircle className="h-3 w-3" />
      )}

      {status}
    </span>
  );
}

function RoleBadge({ role }) {
  return (
    <span
      className={`
        inline-flex px-2.5 py-1 rounded-full text-xs font-medium
        ${
          role === "admin"
            ? "bg-purple-50 text-purple-700"
            : "bg-blue-50 text-blue-700"
        }
      `}
    >
      {role}
    </span>
  );
}

function Info({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <div className="text-xs text-slate-400">{label}</div>

      <div className="text-sm font-medium mt-1 break-words">{value || "-"}</div>
    </div>
  );
}

function EmptyState({ text }) {
  return <div className="py-16 text-center text-sm text-slate-400">{text}</div>;
}

function Modal({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6"
      >
        {children}
      </motion.div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Crown,
  Loader2,
  Plus,
  Users,
  Wallet,
  BadgeCheck,
  XCircle,
  Trash2,
  Pencil,
  FolderOpen,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function formatDate(value) {
  if (!value) return "—";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const EMPTY_PLAN_FORM = {
  name: "",
  description: "",
  price: "",
  durationDays: "365",
  discountPercent: "10",
  maxUsesPerMembership: "",
  maxUsesPerItem: "",
  walletCredit: "",
  benefitsText: "",
  scopeMode: "all",
  productIds: [],
  categoryIds: [],
};

/**
 * Membership management — plans, groups, enrolments, usage and top-ups.
 *
 * Lives here rather than in `app/business/membership/page.js` because the
 * Feature page embeds it: once the `membership` feature is active, its Manage
 * panel renders this so activation and configuration live in one place. The
 * old route is kept as a thin wrapper so existing bookmarks still resolve.
 *
 * `embedded` drops the page chrome (the max-width wrapper and the marketing
 * header) because the feature card already supplies the title and the action
 * buttons are the ones this panel is opened to reach.
 */
export default function MembershipPanel({ embedded = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  /* Plan dialog */
  const [showPlan, setShowPlan] = useState(false);
  const [editPlan, setEditPlan] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);

  /* Enroll dialog */
  const [showEnroll, setShowEnroll] = useState(false);
  const [enrollPlanId, setEnrollPlanId] = useState("");
  const [enrollCustomerIds, setEnrollCustomerIds] = useState([]);
  const [enrollPayment, setEnrollPayment] = useState("manual");
  const [enrollGroupId, setEnrollGroupId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");

  /* Group dialog */
  const [showGroup, setShowGroup] = useState(false);
  const [groupForm, setGroupForm] = useState({ name: "", description: "" });

  /* Members list filters */
  const [memberSearch, setMemberSearch] = useState("");
  const [memberStatus, setMemberStatus] = useState("all");

  /* Usage detail dialog */
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(false);

  /* Shared run dialog */
  const [showShared, setShowShared] = useState(false);
  const [sharedPlanId, setSharedPlanId] = useState("");
  const [sharedGroupId, setSharedGroupId] = useState("");
  const [sharedGroupName, setSharedGroupName] = useState("");
  const [contributions, setContributions] = useState([]);
  const [sharedCustomerSearch, setSharedCustomerSearch] = useState("");

  /* Top-up dialog */
  const [topup, setTopup] = useState(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPayment, setTopupPayment] = useState("manual");

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/membership", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function post(body, successMessage) {
    setBusy(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/membership", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Action failed");

      if (successMessage) toast.success(successMessage);

      setShowPlan(false);
      setEditPlan(null);
      setShowEnroll(false);
      setShowGroup(false);
      setShowShared(false);
      setTopup(null);
      setEnrollCustomerIds([]);
      setCustomerSearch("");
      setContributions([]);
      setSharedCustomerSearch("");

      load();

      return payload;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  function openPlanDialog(plan = null) {
    if (plan) {
      const productIds = Array.isArray(plan.applicableProductIds)
        ? plan.applicableProductIds.map(String)
        : [];
      const categoryIds = Array.isArray(plan.applicableCategoryIds)
        ? plan.applicableCategoryIds.map(String)
        : [];

      setEditPlan(plan);

      setPlanForm({
        name: plan.name || "",
        description: plan.description || "",
        price: String(plan.price || ""),
        durationDays: String(plan.durationDays || 365),
        discountPercent: String(plan.discountPercent || 0),
        maxUsesPerMembership: plan.maxUsesPerMembership
          ? String(plan.maxUsesPerMembership)
          : "",
        maxUsesPerItem: plan.maxUsesPerItem ? String(plan.maxUsesPerItem) : "",
        walletCredit: plan.walletCredit ? String(plan.walletCredit) : "",
        benefitsText: Array.isArray(plan.benefits)
          ? plan.benefits.join("\n")
          : "",
        scopeMode: productIds.length || categoryIds.length ? "custom" : "all",
        productIds,
        categoryIds,
      });
    } else {
      setEditPlan(null);
      setPlanForm(EMPTY_PLAN_FORM);
    }

    setShowPlan(true);
  }

  async function savePlan(event) {
    event.preventDefault();

    const body = {
      name: planForm.name,
      description: planForm.description,
      price: planForm.price,
      durationDays: planForm.durationDays,
      discountPercent: planForm.discountPercent,
      maxUsesPerMembership: planForm.maxUsesPerMembership || 0,
      maxUsesPerItem: planForm.maxUsesPerItem || 0,
      walletCredit: planForm.walletCredit || 0,
      benefits: planForm.benefitsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      applicableProductIds:
        planForm.scopeMode === "custom" ? planForm.productIds : [],
      applicableCategoryIds:
        planForm.scopeMode === "custom" ? planForm.categoryIds : [],
    };

    const saved = editPlan
      ? await post(
          { action: "update-plan", planId: editPlan.id, ...body },
          "Plan updated",
        )
      : await post({ action: "create-plan", ...body }, "Plan created");

    if (saved) {
      setShowPlan(false);
      setEditPlan(null);
    }
  }

  async function deletePlan(planId) {
    if (!confirm("Delete this plan? Existing members stay enrolled.")) return;

    await post({ action: "delete-plan", planId }, "Plan deleted");
  }

  async function cancelMembership(membershipId) {
    if (!confirm("Cancel this membership?")) return;

    await post({ action: "cancel", membershipId }, "Membership cancelled");
  }

  async function renewMembership(membership) {
    if (
      !confirm(
        `Renew ${membership.planName} for ${membership.customerName || membership.customerPhone}? ${inr(membership.pricePaid)} will be charged the same way as before.`,
      )
    ) {
      return;
    }

    await post(
      {
        action: "enroll",
        planId: membership.planId,
        customerIds: [membership.customerId],
        paymentType: membership.paymentType || "manual",
      },
      "Membership renewed",
    );
  }

  async function enroll(event) {
    event.preventDefault();

    if (!enrollCustomerIds.length) {
      toast.error("Select at least one customer");
      return;
    }

    await post(
      {
        action: "enroll",
        planId: enrollPlanId,
        customerIds: enrollCustomerIds,
        paymentType: enrollPayment,
        groupId: enrollGroupId || undefined,
      },
      "Customer(s) enrolled",
    );
  }

  async function createGroup(event) {
    event.preventDefault();

    await post({ action: "create-group", ...groupForm }, "Group created");
  }

  function openSharedDialog(planId = "") {
    setSharedPlanId(planId);
    setSharedGroupId("");
    setSharedGroupName("");
    setContributions([]);
    setSharedCustomerSearch("");
    setShowShared(true);
  }

  function toggleContribution(customer) {
    setContributions((current) => {
      const existing = current.find((c) => c.customerId === customer.id);

      if (existing) {
        return current.filter((c) => c.customerId !== customer.id);
      }

      return [
        ...current,
        {
          customerId: customer.id,
          name: customer.name || customer.phone,
          phone: customer.phone,
          amount: "",
          paymentType: "manual",
        },
      ];
    });
  }

  function patchContribution(customerId, patch) {
    setContributions((current) =>
      current.map((c) =>
        c.customerId === customerId ? { ...c, ...patch } : c,
      ),
    );
  }

  async function createShared(event) {
    event.preventDefault();

    const rows = contributions
      .map((c) => ({
        customerId: c.customerId,
        amount: Math.max(0, Number(c.amount || 0)),
        paymentType: c.paymentType,
      }))
      .filter((c) => c.amount > 0);

    if (!sharedPlanId || !rows.length) {
      toast.error("Pick a plan and add at least one contribution");
      return;
    }

    await post(
      {
        action: "create-shared",
        planId: sharedPlanId,
        contributions: rows,
        groupId: sharedGroupId || undefined,
        groupName: sharedGroupName || undefined,
      },
      "Shared membership created",
    );
  }

  async function renewShared(runId) {
    if (
      !confirm(
        "Renew this shared membership run for the same members and contributions?",
      )
    ) {
      return;
    }

    await post({ action: "renew-shared", runId }, "Shared membership renewed");
  }

  function openTopup(membership) {
    setTopup(membership);
    setTopupAmount("");
    setTopupPayment("manual");
  }

  async function saveTopup(event) {
    event.preventDefault();

    const amount = Math.max(0, Number(topupAmount || 0));

    if (!topup || amount <= 0) {
      toast.error("Enter an amount");
      return;
    }

    await post(
      {
        action: "add-contribution",
        membershipId: topup.id,
        amount,
        paymentType: topupPayment,
      },
      "Contribution added",
    );
  }

  async function deleteGroup(groupId) {
    if (!confirm("Delete this group? Members stay enrolled.")) return;

    await post({ action: "delete-group", groupId }, "Group deleted");
  }

  async function openUsage(membershipId) {
    setUsageLoading(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/membership/usage?membershipId=${membershipId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load usage");

      setUsage(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUsageLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const plans = data?.plans || [];
  const groups = data?.groups || [];
  const memberships = data?.memberships || [];
  const products = data?.products || [];
  const categories = data?.categories || [];

  const filteredCustomers = (data?.customers || []).filter((customer) => {
    if (!customerSearch.trim()) return true;

    const q = customerSearch.toLowerCase();

    return (
      String(customer.name || "").toLowerCase().includes(q) ||
      String(customer.phone || "").includes(q)
    );
  });

  const filteredSharedCustomers = (data?.customers || []).filter((customer) => {
    if (contributions.some((c) => c.customerId === customer.id)) return true;

    if (!sharedCustomerSearch.trim()) return true;

    const q = sharedCustomerSearch.toLowerCase();

    return (
      String(customer.name || "").toLowerCase().includes(q) ||
      String(customer.phone || "").includes(q)
    );
  });

  const filteredMembers = memberships.filter((membership) => {
    if (memberStatus !== "all" && membership.status !== memberStatus) {
      return false;
    }

    if (!memberSearch.trim()) return true;

    const q = memberSearch.toLowerCase();

    return (
      String(membership.customerName || "").toLowerCase().includes(q) ||
      String(membership.customerPhone || "").includes(q) ||
      String(membership.planName || "").toLowerCase().includes(q)
    );
  });

  function toggleScope(listName, id) {
    setPlanForm((current) => {
      const list = current[listName];

      return {
        ...current,
        [listName]: list.includes(id)
          ? list.filter((value) => value !== id)
          : [...list, id],
      };
    });
  }

  return (
    <div className={embedded ? "w-full" : "mx-auto max-w-6xl px-4 py-6"}>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {embedded ? null : (
            <>
              <div className="flex items-center gap-2">
                <Crown className="h-6 w-6 text-amber-500" />
                <h1 className="text-2xl font-bold">Membership</h1>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Sell paid memberships — members get discounts and benefits on
                eligible orders, services and bookings. Every customer&apos;s
                usage is tracked separately.
              </p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowGroup(true)}>
            <FolderOpen className="mr-2 h-4 w-4" />
            New group
          </Button>
          <Button onClick={() => openPlanDialog()}>
            <Plus className="mr-2 h-4 w-4" />
            New plan
          </Button>
        </div>
      </div>

      {/* Plans */}
      <h2 className="mb-3 text-lg font-bold">Plans</h2>

      {!plans.length ? (
        <Card className="mb-8 p-8 text-center">
          <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-3 font-semibold">No membership plans yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a plan like "Gold — ₹999/year, 10% off, 12 free uses".
          </p>
        </Card>
      ) : (
        <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const scoped =
              (plan.applicableProductIds?.length || 0) > 0 ||
              (plan.applicableCategoryIds?.length || 0) > 0;

            return (
              <Card key={plan.id} className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold">{plan.name}</h3>
                      {!plan.isActive && (
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500">
                          Hidden
                        </span>
                      )}
                    </div>
                    {plan.description && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {plan.description}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => openPlanDialog(plan)}
                      className="rounded-lg p-1.5 hover:bg-neutral-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => deletePlan(plan.id)}
                      className="rounded-lg p-1.5 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </button>
                  </div>
                </div>

                <p className="mt-3 text-2xl font-extrabold">
                  {plan.price > 0 ? inr(plan.price) : "Free"}
                  <span className="text-xs font-medium text-muted-foreground">
                    {plan.durationDays ? ` / ${plan.durationDays} days` : ""}
                  </span>
                </p>

                <p className="mt-1 text-sm font-medium text-amber-600">
                  {plan.discountPercent}% off{" "}
                  {scoped ? "selected items" : "orders & bookings"}
                </p>

                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
                  {plan.maxUsesPerMembership ? (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">
                      {plan.maxUsesPerMembership} uses / member
                    </span>
                  ) : null}
                  {plan.maxUsesPerItem ? (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">
                      {plan.maxUsesPerItem}× per item
                    </span>
                  ) : null}
                  {plan.walletCredit > 0 ? (
                    <span className="rounded-full bg-green-50 px-2 py-0.5 text-green-700">
                      {inr(plan.walletCredit)} wallet credit
                    </span>
                  ) : null}
                </div>

                {Array.isArray(plan.benefits) && plan.benefits.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                    {plan.benefits.slice(0, 3).map((benefit) => (
                      <li key={benefit}>✓ {benefit}</li>
                    ))}
                    {plan.benefits.length > 3 && (
                      <li>+ {plan.benefits.length - 3} more</li>
                    )}
                  </ul>
                )}

                <div className="mt-3 flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    {plan.activeMembers} active · {plan.totalMembers} total ·{" "}
                    {inr(plan.totalRevenue)} collected
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEnrollPlanId(plan.id);
                      setEnrollPayment("manual");
                      setShowEnroll(true);
                    }}
                  >
                    <Users className="mr-1 h-3.5 w-3.5" />
                    Enroll
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openSharedDialog(plan.id)}
                  >
                    <Users className="mr-1 h-3.5 w-3.5" />
                    Share
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Groups */}
      {groups.length > 0 && (
        <>
          <h2 className="mb-3 text-lg font-bold">Groups</h2>
          <div className="mb-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {groups.map((group) => (
              <Card key={group.id} className="flex items-center justify-between p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{group.name}</p>
                    {group.isShared && (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                        Shared
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {group.memberCount} customer
                    {group.memberCount === 1 ? "" : "s"}
                    {group.planName ? ` · ${group.planName}` : ""}
                    {group.isShared
                      ? ` · funded ${inr(group.funded)} / ${inr(
                          group.planPrice || group.funded,
                        )}`
                      : ""}
                  </p>
                </div>
                <button
                  onClick={() => deleteGroup(group.id)}
                  className="rounded-lg p-1.5 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </button>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Shared memberships */}
      <div className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Shared memberships</h2>
          <Button size="sm" variant="outline" onClick={() => openSharedDialog()}>
            <Users className="mr-1 h-3.5 w-3.5" />
            New shared
          </Button>
        </div>

        {(() => {
          const shared = memberships.filter((m) => m.sharedRunId);

          if (!shared.length) {
            return (
              <Card className="p-6 text-center text-sm text-muted-foreground">
                One plan funded by several customers — each member chips in
                their own share and uses their own balance.
              </Card>
            );
          }

          const runs = [];

          const runIndex = new Map();

          for (const m of shared) {
            let run = runIndex.get(m.sharedRunId);

            if (!run) {
              run = {
                runId: m.sharedRunId,
                planName: m.planName,
                memberCount: 0,
                totalFunded: 0,
                totalUsed: 0,
                totalSaved: 0,
                members: [],
              };

              runIndex.set(m.sharedRunId, run);

              runs.push(run);
            }

            run.memberCount += 1;

            run.totalFunded += Number(m.pricePaid || 0);

            run.totalUsed += Number(m.discountReceived || 0);

            run.totalSaved += Number(m.discountSaved || 0);

            run.members.push(m);
          }

          return (
            <div className="grid gap-3 md:grid-cols-2">
              {runs.map((run) => (
                <Card key={run.runId} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{run.planName}</p>
                      <p className="text-xs text-muted-foreground">
                        Funded {inr(run.totalFunded)} · credit used{" "}
                        {inr(run.totalUsed)} · discount {inr(run.totalSaved)} ·
                        remaining {inr(run.totalFunded - run.totalUsed)} ·{" "}
                        {run.memberCount} member
                        {run.memberCount === 1 ? "" : "s"}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => renewShared(run.runId)}
                    >
                      <RefreshCw className="mr-1 h-3.5 w-3.5" />
                      Renew run
                    </Button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {run.members.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-neutral-50 px-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {m.customerName || m.customerPhone}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {inr(m.pricePaid)} contributed ·{" "}
                            {inr(m.remaining)} remaining
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openUsage(m.id)}
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                          {m.status === "active" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openTopup(m)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Top up
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Members */}
      <h2 className="mb-3 text-lg font-bold">Members</h2>

      {!memberships.length ? (
        <Card className="p-8 text-center">
          <Users className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-3 font-semibold">No members yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Enroll customers manually or let them join from your storefront
            (paid from their wallet).
          </p>
        </Card>
      ) : (
        <>
          {/* Search + status filter — the list is capped at 300 rows by the API,
              so filtering is what makes it navigable on a phone. */}
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:max-w-xs sm:flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search member, phone or plan..."
                className="pl-8"
              />
            </div>
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
              {[
                { value: "all", label: "All" },
                { value: "active", label: "Active" },
                { value: "expired", label: "Expired" },
                { value: "cancelled", label: "Cancelled" },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setMemberStatus(option.value)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                    memberStatus === option.value
                      ? "bg-neutral-900 text-white"
                      : "bg-neutral-100 text-muted-foreground hover:bg-neutral-200"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {!filteredMembers.length ? (
            <Card className="p-8 text-center">
              <Users className="mx-auto h-8 w-8 text-muted-foreground/40" />
              <h3 className="mt-3 text-sm font-semibold">No members match</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {memberSearch
                  ? `Nothing found for "${memberSearch}".`
                  : `No ${memberStatus} members.`}
              </p>
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => {
                  setMemberSearch("");
                  setMemberStatus("all");
                }}
              >
                Clear filters
              </Button>
            </Card>
          ) : (
            <Card className="divide-y">
              {filteredMembers.map((membership) => (
                <div
                  key={membership.id}
                  className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold">
                        {membership.customerName || membership.customerPhone}
                      </p>
                      <span className="max-w-[45%] truncate rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        {membership.planName}
                      </span>
                      {membership.sharedRunId && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                          Share · {inr(membership.remaining)} left
                        </span>
                      )}
                      {membership.status === "active" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
                          <BadgeCheck className="h-3 w-3" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold capitalize text-neutral-500">
                          <XCircle className="h-3 w-3" />
                          {membership.status}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {membership.customerPhone}
                    </p>

                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs sm:grid-cols-3 lg:flex lg:flex-wrap lg:gap-x-4 lg:gap-y-1">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Paid
                        </dt>
                        <dd className="font-semibold">
                          {inr(membership.amountPaid)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Used
                        </dt>
                        <dd className="font-semibold">
                          {membership.usesCount}
                          {membership.maxUsesPerMembership
                            ? `/${membership.maxUsesPerMembership}`
                            : ""}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Discount applied
                        </dt>
                        <dd className="font-semibold text-green-700">
                          {inr(membership.discountSaved)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Amount deducted
                        </dt>
                        <dd className="font-semibold">
                          {inr(membership.discountReceived)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Spent via membership
                        </dt>
                        <dd className="font-semibold">
                          {inr(membership.totalSpend)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Expires
                        </dt>
                        <dd className="font-semibold">
                          {formatDate(membership.expiresAt)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* 2-up grid on mobile so the actions sit in tidy rows and never
                      crush the content; capped so buttons don't balloon on tablets;
                      natural-width flex row again at lg. */}
                  <div className="grid grid-cols-2 gap-1.5 sm:max-w-md lg:flex lg:max-w-none lg:shrink-0 lg:items-center">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openUsage(membership.id)}
                    >
                      <History className="mr-1 h-3.5 w-3.5" />
                      Usage
                    </Button>
                    {membership.status === "active" && (
                      <>
                        {membership.sharedRunId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openTopup(membership)}
                          >
                            <Plus className="mr-1 h-3.5 w-3.5" />
                            Top up
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => renewMembership(membership)}
                        >
                          <RefreshCw className="mr-1 h-3.5 w-3.5" />
                          Renew
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => cancelMembership(membership.id)}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      {/* Usage detail dialog */}
      {(usageLoading || usage) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="max-h-[85vh] w-full max-w-lg overflow-y-auto p-6">
            {usageLoading || !usage ? (
              <div className="flex h-32 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-lg font-bold">
                      {usage.membership.customerName ||
                        usage.membership.customerPhone}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {usage.membership.planName}
                      {usage.isShared ? " · shared" : ""} ·{" "}
                      {usage.membership.status} ·{" "}
                      {formatDate(usage.membership.startedAt)} →{" "}
                      {formatDate(usage.membership.expiresAt)} ·{" "}
                      {usage.membership.usesCount} uses
                    </p>
                  </div>
                  <button
                    onClick={() => setUsage(null)}
                    className="rounded-lg p-1.5 text-sm hover:bg-neutral-100"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Contributed
                    </p>
                    <p className="font-bold">
                      {inr(usage.membership.contributed)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Credit used
                    </p>
                    <p className="font-bold">
                      {inr(usage.membership.used)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Discount applied
                    </p>
                    <p className="font-bold text-green-700">
                      {inr(usage.membership.discountSaved)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Remaining
                    </p>
                    <p className="font-bold">
                      {inr(usage.membership.remaining)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Wallet used
                    </p>
                    <p className="font-bold">
                      {inr(usage.membership.walletUsed)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Total spend
                    </p>
                    <p className="font-bold">
                      {inr(usage.membership.totalSpend)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-[11px] text-muted-foreground">Via</p>
                    <p className="font-bold">{usage.membership.paymentType}</p>
                  </div>
                </div>

                {usage.isShared && (
                  <>
                    <h3 className="mt-5 text-sm font-bold">Shares</h3>
                    <div className="mt-2 divide-y rounded-xl border">
                      {(usage.shares || []).map((share) => (
                        <div key={share.membershipId} className="p-3 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-medium">
                              {share.customerName || share.customerPhone}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {share.status}
                            </p>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            contributed {inr(share.contributed)} · used{" "}
                            {inr(share.used)} · discount {inr(share.saved)} ·
                            remaining {inr(share.remaining)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <h3 className="mt-5 text-sm font-bold">Usage history</h3>
                {!usage.usages.length ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    No benefits used yet.
                  </p>
                ) : (
                  <div className="mt-2 divide-y rounded-xl border">
                    {usage.usages.map((entry) => (
                      <div key={entry.id} className="p-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium">
                            {usage.isShared && entry.customerName
                              ? `${entry.customerName} · `
                              : ""}
                            {entry.type === "booking" ? "Booking" : "Order"}{" "}
                            <Link
                              href={`/business/orders?search=${entry.orderId?.slice(0, 8) || ""}`}
                              className="text-blue-600 hover:underline"
                            >
                              #{entry.orderId?.slice(0, 8).toUpperCase()}
                            </Link>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(entry.createdAt)}
                          </p>
                        </div>
                        {Array.isArray(entry.itemsUsed) &&
                          entry.itemsUsed.length > 0 && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {entry.itemsUsed
                                .map((item) =>
                                  item.qty > 1
                                    ? `${item.qty}× ${item.name || "item"}`
                                    : item.name || "item",
                                )
                                .join(", ")}
                            </p>
                          )}
                        <p className="mt-0.5 text-xs">
                          <span className="text-muted-foreground">
                            {inr(entry.balanceDraw)} deducted
                          </span>
                          <span className="text-green-700">
                            {" "}
                            · {inr(entry.discountAmount)} discount
                          </span>
                          {entry.walletUsed > 0 && (
                            <span className="text-muted-foreground">
                              {" "}
                              · {inr(entry.walletUsed)} from wallet
                            </span>
                          )}
                          <span className="text-muted-foreground">
                            {" "}
                            · bill {inr(entry.totalAmount)}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <h3 className="mt-5 text-sm font-bold">Payments</h3>
                {!usage.payments.length ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    No wallet payments recorded.
                  </p>
                ) : (
                  <div className="mt-2 divide-y rounded-xl border">
                    {usage.payments.map((payment, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 text-sm"
                      >
                        <div>
                          <p className="font-medium">{payment.reason}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(payment.createdAt)}
                          </p>
                        </div>
                        <p
                          className={`font-bold ${
                            payment.type === "credit"
                              ? "text-green-700"
                              : "text-red-600"
                          }`}
                        >
                          {payment.type === "credit" ? "+" : "−"}
                          {inr(payment.amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}

      {/* Plan dialog */}
      {showPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="max-h-[90vh] w-full max-w-md overflow-y-auto p-6">
            <h2 className="text-lg font-bold">
              {editPlan ? "Edit plan" : "New membership plan"}
            </h2>
            <form onSubmit={savePlan} className="mt-4 space-y-4">
              <div>
                <Label>Name *</Label>
                <Input
                  value={planForm.name}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, name: e.target.value })
                  }
                  placeholder="Gold"
                  required
                />
              </div>
              <div>
                <Label>Description</Label>
                <Input
                  value={planForm.description}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, description: e.target.value })
                  }
                  placeholder="Best value for regulars"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Price ₹ *</Label>
                  <Input
                    type="number"
                    min="0"
                    value={planForm.price}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, price: e.target.value })
                    }
                    required
                  />
                </div>
                <div>
                  <Label>Validity (days)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={planForm.durationDays}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, durationDays: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Discount %</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={planForm.discountPercent}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        discountPercent: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Max uses</Label>
                  <Input
                    type="number"
                    min="0"
                    value={planForm.maxUsesPerMembership}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        maxUsesPerMembership: e.target.value,
                      })
                    }
                    placeholder="∞"
                  />
                </div>
                <div>
                  <Label>Per item</Label>
                  <Input
                    type="number"
                    min="0"
                    value={planForm.maxUsesPerItem}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, maxUsesPerItem: e.target.value })
                    }
                    placeholder="∞"
                  />
                </div>
                <div>
                  <Label>Wallet credit ₹</Label>
                  <Input
                    type="number"
                    min="0"
                    value={planForm.walletCredit}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, walletCredit: e.target.value })
                    }
                    placeholder="0"
                  />
                </div>
              </div>
              <div>
                <Label>Benefits (one per line)</Label>
                <textarea
                  value={planForm.benefitsText}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, benefitsText: e.target.value })
                  }
                  rows={3}
                  placeholder={"Free haircut every month\nPriority booking\nBirthday dessert"}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              {/* Applicability */}
              <div>
                <Label>Discount applies to</Label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPlanForm({ ...planForm, scopeMode: "all" })
                    }
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                      planForm.scopeMode === "all"
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "hover:bg-neutral-50"
                    }`}
                  >
                    Everything
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPlanForm({ ...planForm, scopeMode: "custom" })
                    }
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                      planForm.scopeMode === "custom"
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "hover:bg-neutral-50"
                    }`}
                  >
                    Selected items
                  </button>
                </div>
              </div>

              {planForm.scopeMode === "custom" && (
                <div className="max-h-56 space-y-3 overflow-y-auto rounded-xl border p-3">
                  {categories.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs font-bold text-muted-foreground">
                        Categories
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {categories.map((category) => (
                          <button
                            key={category.id}
                            type="button"
                            onClick={() =>
                              toggleScope("categoryIds", category.id)
                            }
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              planForm.categoryIds.includes(category.id)
                                ? "bg-neutral-900 text-white"
                                : "bg-neutral-100 hover:bg-neutral-200"
                            }`}
                          >
                            {category.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="mb-1 text-xs font-bold text-muted-foreground">
                      Products / services
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {products.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => toggleScope("productIds", product.id)}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            planForm.productIds.includes(product.id)
                              ? "bg-neutral-900 text-white"
                              : "bg-neutral-100 hover:bg-neutral-200"
                          }`}
                        >
                          {product.name}
                        </button>
                      ))}
                      {!products.length && (
                        <p className="text-xs text-muted-foreground">
                          No products yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPlan(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {editPlan ? "Save changes" : "Create plan"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Enroll dialog */}
      {showEnroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="max-h-[85vh] w-full max-w-md overflow-y-auto p-6">
            <h2 className="text-lg font-bold">Enroll customers</h2>
            <form onSubmit={enroll} className="mt-4 space-y-4">
              <div>
                <Label>Plan</Label>
                <select
                  value={enrollPlanId}
                  onChange={(e) => setEnrollPlanId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  required
                >
                  <option value="">Select a plan...</option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {inr(plan.price)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>Payment</Label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEnrollPayment("manual")}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                      enrollPayment === "manual"
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "hover:bg-neutral-50"
                    }`}
                  >
                    Cash / UPI at counter
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollPayment("wallet")}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                      enrollPayment === "wallet"
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "hover:bg-neutral-50"
                    }`}
                  >
                    <Wallet className="mr-1 inline h-3.5 w-3.5" />
                    From wallet
                  </button>
                </div>
              </div>

              <div>
                <Label>Group (optional)</Label>
                <select
                  value={enrollGroupId}
                  onChange={(e) => setEnrollGroupId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">No group</option>
                  {groups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>Customers</Label>
                <Input
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customers..."
                  className="mb-2"
                />
                <div className="max-h-48 divide-y overflow-y-auto rounded-xl border">
                  {filteredCustomers.map((customer) => {
                    const checked = enrollCustomerIds.includes(customer.id);

                    return (
                      <label
                        key={customer.id}
                        className="flex cursor-pointer items-center gap-3 p-2.5 text-sm hover:bg-neutral-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setEnrollCustomerIds((current) =>
                              checked
                                ? current.filter((id) => id !== customer.id)
                                : [...current, customer.id],
                            );
                          }}
                        />
                        <span className="flex-1 truncate">
                          {customer.name || customer.phone}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {customer.phone}
                        </span>
                      </label>
                    );
                  })}
                  {!filteredCustomers.length && (
                    <p className="p-3 text-sm text-muted-foreground">
                      No customers found.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowEnroll(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Enroll {enrollCustomerIds.length || ""}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Shared run dialog */}
      {showShared && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <h2 className="text-lg font-bold">New shared membership</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              One plan funded by several customers — each chips in their own
              amount and uses their own balance.
            </p>
            <form onSubmit={createShared} className="mt-4 space-y-4">
              <div>
                <Label>Plan *</Label>
                <select
                  value={sharedPlanId}
                  onChange={(e) => setSharedPlanId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  required
                >
                  <option value="">Select a plan...</option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {inr(plan.price)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label>Existing group (optional)</Label>
                  <select
                    value={sharedGroupId}
                    onChange={(e) => {
                      setSharedGroupId(e.target.value);
                      if (e.target.value) setSharedGroupName("");
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">No group</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Or new group name</Label>
                  <Input
                    value={sharedGroupName}
                    onChange={(e) => {
                      setSharedGroupName(e.target.value);
                      if (e.target.value) setSharedGroupId("");
                    }}
                    placeholder="Family / Corporate"
                  />
                </div>
              </div>

              <div>
                <Label>Contributors</Label>
                <Input
                  value={sharedCustomerSearch}
                  onChange={(e) => setSharedCustomerSearch(e.target.value)}
                  placeholder="Search customers..."
                  className="mb-2"
                />
                <div className="max-h-40 divide-y overflow-y-auto rounded-xl border">
                  {filteredSharedCustomers.map((customer) => {
                    const picked = contributions.some(
                      (c) => c.customerId === customer.id,
                    );

                    return (
                      <label
                        key={customer.id}
                        className="flex cursor-pointer items-center gap-3 p-2.5 text-sm hover:bg-neutral-50"
                      >
                        <input
                          type="checkbox"
                          checked={picked}
                          onChange={() => toggleContribution(customer)}
                        />
                        <span className="flex-1 truncate">
                          {customer.name || customer.phone}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {customer.phone}
                        </span>
                      </label>
                    );
                  })}
                  {!filteredSharedCustomers.length && (
                    <p className="p-3 text-sm text-muted-foreground">
                      No customers found.
                    </p>
                  )}
                </div>
              </div>

              {contributions.length > 0 && (
                <div>
                  <Label>Shares</Label>
                  <div className="mt-1 space-y-2">
                    {contributions.map((contribution) => (
                      <div
                        key={contribution.customerId}
                        className="rounded-xl border p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-medium">
                            {contribution.name}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setContributions((current) =>
                                current.filter(
                                  (c) =>
                                    c.customerId !== contribution.customerId,
                                ),
                              )
                            }
                            className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <Input
                            type="number"
                            min="0"
                            placeholder="Amount ₹"
                            value={contribution.amount}
                            onChange={(e) =>
                              patchContribution(contribution.customerId, {
                                amount: e.target.value,
                              })
                            }
                          />
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                patchContribution(contribution.customerId, {
                                  paymentType: "manual",
                                })
                              }
                              className={`rounded-lg px-2 py-1.5 text-xs font-medium ${
                                contribution.paymentType === "manual"
                                  ? "bg-neutral-900 text-white"
                                  : "bg-neutral-100 hover:bg-neutral-200"
                              }`}
                            >
                              Cash/UPI
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchContribution(contribution.customerId, {
                                  paymentType: "wallet",
                                })
                              }
                              className={`rounded-lg px-2 py-1.5 text-xs font-medium ${
                                contribution.paymentType === "wallet"
                                  ? "bg-neutral-900 text-white"
                                  : "bg-neutral-100 hover:bg-neutral-200"
                              }`}
                            >
                              <Wallet className="mr-1 inline h-3 w-3" />
                              Wallet
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(() => {
                const funded = contributions.reduce(
                  (sum, c) => sum + Math.max(0, Number(c.amount || 0)),
                  0,
                );

                const plan = plans.find((p) => p.id === sharedPlanId);

                const price = Number(plan?.price || 0);

                const over = price > 0 && funded > price;

                return (
                  <div
                    className={`rounded-xl px-3 py-2 text-sm ${
                      over
                        ? "bg-red-50 text-red-700"
                        : "bg-neutral-50 text-muted-foreground"
                    }`}
                  >
                    Funded {inr(funded)}
                    {price > 0 ? ` of ${inr(price)}` : ""}
                    {over
                      ? " — contributions exceed the plan price"
                      : price > 0 && plan && funded === price
                        ? " — fully funded"
                        : price > 0 && funded > 0
                          ? " — partial funding (top ups allowed)"
                          : ""}
                  </div>
                );
              })()}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowShared(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Create shared membership
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Top-up dialog */}
      {topup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-sm p-6">
            <h2 className="text-lg font-bold">Top up contribution</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {topup.customerName || topup.customerPhone} · {topup.planName}
            </p>
            <form onSubmit={saveTopup} className="mt-4 space-y-4">
              <div>
                <Label>Amount ₹ *</Label>
                <Input
                  type="number"
                  min="0"
                  autoFocus
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="1000"
                  required
                />
              </div>
              <div>
                <Label>Payment</Label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTopupPayment("manual")}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                      topupPayment === "manual"
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "hover:bg-neutral-50"
                    }`}
                  >
                    Cash / UPI at counter
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopupPayment("wallet")}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                      topupPayment === "wallet"
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "hover:bg-neutral-50"
                    }`}
                  >
                    <Wallet className="mr-1 inline h-3.5 w-3.5" />
                    From wallet
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTopup(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Add contribution
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Group dialog */}
      {showGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-md p-6">
            <h2 className="text-lg font-bold">New customer group</h2>
            <form onSubmit={createGroup} className="mt-4 space-y-4">
              <div>
                <Label>Name *</Label>
                <Input
                  value={groupForm.name}
                  onChange={(e) =>
                    setGroupForm({ ...groupForm, name: e.target.value })
                  }
                  placeholder="Corporate / Family / Regulars"
                  required
                />
              </div>
              <div>
                <Label>Description</Label>
                <Input
                  value={groupForm.description}
                  onChange={(e) =>
                    setGroupForm({ ...groupForm, description: e.target.value })
                  }
                  placeholder="Optional"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowGroup(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Create group
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Crown,
  Loader2,
  Plus,
  User,
  Users,
  UserPlus,
  Wallet,
  BadgeCheck,
  XCircle,
  Trash2,
  Pencil,
  FolderOpen,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  ShoppingBag,
  Percent,
  Clock,
  IndianRupee,
  LayoutGrid,
} from "lucide-react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useConfirm } from "@/components/ui/use-confirm";
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { goBackWithinPage, pushBackLayer } from "@/lib/navigation";
import { createId } from "@/lib/id";

import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { ProfileCircle } from "@/components/business/ProfileCircle";
import StatCard from "@/components/business/stat-card";
import { withReturnTo } from "@/lib/invoice-share";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function makeRequestKey() {
  return createId();
}

function formatDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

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
 * Membership management - plans, groups, enrolments, usage and top-ups.
 *
 * Lives here rather than in `app/business/membership/page.js` because the
 * Feature page embeds it: once the `membership` feature is active, its Manage
 * panel renders this so activation and configuration live in one place. The
 * old route is kept as a thin wrapper so existing bookmarks still resolve.
 *
 * `embedded` drops the page chrome (the marketing header) because the feature
 * card already supplies the title and the action buttons are the ones this
 * panel is opened to reach.
 */
export default function MembershipPanel({ embedded = false }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const [confirm, confirmDialog] = useConfirm();
  const requestedMembershipId = searchParams.get("membershipId");

  function orderDetailsHref(orderId) {
    return withReturnTo(
      `/business/orders?view=pos&orderId=${encodeURIComponent(orderId)}`,
      pathname || "/business/membership",
    );
  }

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [planTabs, setPlanTabs] = useState({});
  const [groupsExpanded, setGroupsExpanded] = useState(false);

  /* Plan dialog */
  const [showPlan, setShowPlan] = useState(false);
  const [editPlan, setEditPlan] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);

  /* Confirmation dialogs */
  const [membershipAction, setMembershipAction] = useState(null);
  const [showDeletePlan, setShowDeletePlan] = useState(false);

  /* Enroll dialog */
  const [showEnroll, setShowEnroll] = useState(false);
  const [enrollPlanId, setEnrollPlanId] = useState("");
  const [enrollCustomerIds, setEnrollCustomerIds] = useState([]);
  const [enrollPayment, setEnrollPayment] = useState("manual");
  const [enrollGroupId, setEnrollGroupId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [addCustomerForm, setAddCustomerForm] = useState({
    name: "",
    phone: "",
    email: "",
  });
  const [addingCustomer, setAddingCustomer] = useState(false);
  const enrollKeyRef = useRef("");
  const actionKeyRef = useRef("");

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

  const openPlanRef = useRef(() => {});

  useEffect(() => {
    if (embedded || selectedPlanId || loading) return undefined;

    const action = {
      label: "New Plan",
      onClick: () => openPlanRef.current(),
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [embedded, selectedPlanId, loading]);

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
      setNotice({ type: "error", message: error.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!requestedMembershipId || !data) return;

    openUsage(requestedMembershipId, false);
  }, [requestedMembershipId, data]);

  function openPlanDetail(planId) {
    const id = String(planId);

    if (selectedPlanId === id) return;

    if (!selectedPlanId) {
      pushBackLayer(() => setSelectedPlanId(null), "membership-plan-detail");
    }

    setSelectedPlanId(id);
  }

  function closePlanDetail() {
    goBackWithinPage(() => setSelectedPlanId(null));
  }

  function closeUsage() {
    goBackWithinPage(() => setUsage(null));
  }

  function goToAllPlans() {
    setUsage(null);
    router.replace("/business/membership");
  }

  function openMembershipAction(action) {
    actionKeyRef.current = makeRequestKey();
    pushBackLayer(() => setMembershipAction(null), "membership-action");
    setMembershipAction(action);
  }

  function closeMembershipAction() {
    setMembershipAction(null);
  }

  async function post(body, successMessage) {
    if (busyRef.current) return null;

    busyRef.current = true;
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
      if (payload.success === false) {
        const firstFailure = payload.failures?.[0]?.error;
        throw new Error(
          firstFailure || "The membership action could not be completed.",
        );
      }

      if (successMessage) {
        setNotice({ type: "success", message: successMessage });
      }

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
      enrollKeyRef.current = "";
      actionKeyRef.current = "";

      await load();

      return payload;
    } catch (error) {
      setNotice({ type: "error", message: error.message });
      return null;
    } finally {
      busyRef.current = false;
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

  openPlanRef.current = () => openPlanDialog();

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
    await post({ action: "delete-plan", planId }, "Plan deleted");
  }

  async function cancelMembership(membershipId) {
    return post({ action: "cancel", membershipId }, "Membership cancelled");
  }

  async function deleteMembership(membershipId) {
    return post(
      { action: "delete-membership", membershipId },
      "Duplicate membership deleted",
    );
  }

  async function renewMembership(membership) {
    const idempotencyKey = actionKeyRef.current || makeRequestKey();

    actionKeyRef.current = idempotencyKey;

    return post(
      {
        action: "enroll",
        planId: membership.planId,
        customerIds: [membership.customerId],
        paymentType: membership.paymentType || "manual",
        idempotencyKey,
      },
      "Membership renewed",
    );
  }

  async function confirmMembershipAction() {
    if (!membershipAction || busy) return;

    const { type, membership } = membershipAction;
    try {
      if (type === "cancel") await cancelMembership(membership.id);
      else if (type === "delete") await deleteMembership(membership.id);
      else await renewMembership(membership);
    } finally {
      closeMembershipAction();
    }
  }

  async function enroll(event) {
    event.preventDefault();

    if (!enrollCustomerIds.length) {
      setNotice({ type: "error", message: "Select at least one customer." });
      return;
    }

    const idempotencyKey = enrollKeyRef.current || makeRequestKey();

    enrollKeyRef.current = idempotencyKey;

    await post(
      {
        action: "enroll",
        planId: enrollPlanId,
        customerIds: enrollCustomerIds,
        paymentType: enrollPayment,
        groupId: enrollGroupId || undefined,
        idempotencyKey,
      },
      "Customer(s) enrolled",
    );
  }

  async function createCustomer(event) {
    event.preventDefault();

    if (addingCustomer) return;

    setAddingCustomer(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/customers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(addCustomerForm),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to add customer");

      const customer = payload.customer;

      setData((current) =>
        current
          ? {
              ...current,
              customers: [
                ...(current.customers || []).filter(
                  (c) => c.id !== customer.id,
                ),
                { ...customer, walletBalance: 0 },
              ],
            }
          : current,
      );
      setEnrollCustomerIds((current) =>
        current.includes(customer.id) ? current : [...current, customer.id],
      );
      setCustomerSearch("");
      setAddCustomerForm({ name: "", phone: "", email: "" });
      setShowAddCustomer(false);
      setNotice({ type: "success", message: "Customer added" });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    } finally {
      setAddingCustomer(false);
    }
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
      setNotice({
        type: "error",
        message: "Choose a plan and add at least one contribution.",
      });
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
      !(await confirm({
        title: "Renew this shared membership?",
        message:
          "The same members and contributions will be renewed for another term.",
        confirmText: "Renew",
        destructive: false,
      }))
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
      setNotice({
        type: "error",
        message: "Enter an amount greater than zero.",
      });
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
    if (
      !(await confirm({
        title: "Delete this group?",
        message: "Members stay enrolled.",
        confirmText: "Delete group",
      }))
    ) {
      return;
    }

    await post({ action: "delete-group", groupId }, "Group deleted");
  }

  async function openUsage(membershipId, trackBack = true) {
    setUsageLoading(true);
    setUsage(null);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/membership/usage?membershipId=${membershipId}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load usage");

      setUsage(payload);

      if (trackBack) {
        pushBackLayer(() => setUsage(null), "membership-usage");
      }
    } catch (error) {
      setNotice({ type: "error", message: error.message });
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

  if (usageLoading || usage) {
    return (
      <MembershipUsagePage
        usage={usage}
        loading={usageLoading}
        onClose={closeUsage}
        onAllPlans={goToAllPlans}
        orderDetailsHref={orderDetailsHref}
      />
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
      String(customer.name || "")
        .toLowerCase()
        .includes(q) || String(customer.phone || "").includes(q)
    );
  });

  const filteredSharedCustomers = (data?.customers || []).filter((customer) => {
    if (contributions.some((c) => c.customerId === customer.id)) return true;

    if (!sharedCustomerSearch.trim()) return true;

    const q = sharedCustomerSearch.toLowerCase();

    return (
      String(customer.name || "")
        .toLowerCase()
        .includes(q) || String(customer.phone || "").includes(q)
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
    /*
     * Full width, like the rest of the business pages. The old non-embedded
     * branch pinned this panel to `max-w-6xl` inside the layout's already
     * padded main, which left a wide empty gutter on both sides of the page.
     */
    <div className={selectedPlanId ? "w-full min-w-0 py-3" : "w-full"}>
      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          aria-live={notice.type === "error" ? "assertive" : "polite"}
          className={`mb-5 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${notice.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
        >
          <p className="font-medium">{notice.message}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            Dismiss
          </button>
        </div>
      )}

      {!selectedPlanId && (
        <div className="mb-4 grid grid-cols-3 gap-2 sm:mb-5 sm:gap-3">
          <StatCard
            icon={Users}
            label="Active"
            value={
              memberships.filter((membership) => membership.status === "active")
                .length
            }
          />
          <StatCard
            icon={FolderOpen}
            label="Shared"
            value={
              memberships.filter((membership) => membership.sharedRunId).length
            }
          />
          <StatCard
            icon={Crown}
            label="Plans"
            value={plans.filter((plan) => plan.isActive).length}
          />
        </div>
      )}

      {/* Plans */}
      {!selectedPlanId && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold sm:text-lg">Membership plans</h2>
            <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
              Compare price, validity, discount and benefits.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAddCustomer(true)}
          >
            <UserPlus className="mr-1 h-3.5 w-3.5" />
            Add customer
          </Button>
        </div>
      )}

      {!plans.length ? (
        <Card className="mb-8 p-8 text-center">
          <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-3 font-semibold">No membership plans yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a plan like "Gold - ₹999/year, 10% off, 12 free uses".
          </p>
        </Card>
      ) : (
        <div
          className={
            selectedPlanId
              ? "mb-8 space-y-3"
              : "mb-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3"
          }
        >
          {plans
            .filter(
              (plan) => !selectedPlanId || String(plan.id) === selectedPlanId,
            )
            .map((plan) => {
              const scoped =
                (plan.applicableProductIds?.length || 0) > 0 ||
                (plan.applicableCategoryIds?.length || 0) > 0;
              const planMemberships = memberships.filter(
                (membership) => String(membership.planId) === String(plan.id),
              );
              const enrolledMemberships = planMemberships.filter(
                (membership) => !membership.sharedRunId,
              );
              const sharedRunMap = new Map();
              planMemberships
                .filter((membership) => membership.sharedRunId)
                .forEach((membership) => {
                  const runId = String(membership.sharedRunId);
                  if (!sharedRunMap.has(runId)) {
                    sharedRunMap.set(runId, {
                      runId,
                      members: [],
                      memberCount: 0,
                      totalFunded: 0,
                      totalUsed: 0,
                      totalSaved: 0,
                    });
                  }
                  const run = sharedRunMap.get(runId);
                  run.members.push(membership);
                  run.memberCount += 1;
                  run.totalFunded += Number(membership.pricePaid || 0);
                  run.totalUsed += Number(membership.discountReceived || 0);
                  run.totalSaved += Number(membership.discountSaved || 0);
                });
              const sharedRuns = [...sharedRunMap.values()];
              const activeTab = planTabs[plan.id] || "enrolled";
              const query = memberSearch.trim().toLowerCase();
              const matchesMemberFilters = (membership) =>
                (memberStatus === "all" ||
                  membership.status === memberStatus) &&
                (!query ||
                  String(membership.customerName || "")
                    .toLowerCase()
                    .includes(query) ||
                  String(membership.customerPhone || "").includes(query));
              const visibleEnrolled =
                enrolledMemberships.filter(matchesMemberFilters);
              const visibleSharedRuns = sharedRuns
                .map((run) => ({
                  ...run,
                  members: run.members.filter(matchesMemberFilters),
                }))
                .filter((run) => run.members.length > 0);

              return (
                <div key={plan.id} className="flex flex-col">
                  <Card
                    className={
                      selectedPlanId
                        ? "w-full rounded-none border-0 bg-transparent p-0 text-foreground shadow-none"
                        : "overflow-hidden border-neutral-200 p-0 shadow-sm"
                    }
                  >
                    {!selectedPlanId && (
                      <div className="h-1.5 bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400" />
                    )}
                    <div
                      className={selectedPlanId ? "w-full p-0" : "p-3 sm:p-5"}
                    >
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                              <Crown className="h-4 w-4" />
                            </span>
                            <h3 className="min-w-0 break-words font-bold">
                              {plan.name}
                            </h3>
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
                        {selectedPlanId ? null : (
                          <div className="ml-auto flex gap-1">
                            <button
                              onClick={() => openPlanDialog(plan)}
                              aria-label={`Edit ${plan.name}`}
                              className="rounded-lg p-1.5 hover:bg-neutral-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => deletePlan(plan.id)}
                              aria-label={`Delete ${plan.name}`}
                              className="rounded-lg p-1.5 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </button>
                          </div>
                        )}
                        {selectedPlanId && (
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={closePlanDetail}
                              className="h-8 shrink-0 border-neutral-200 bg-white px-2 text-xs text-foreground shadow-sm hover:bg-neutral-50 sm:h-9 sm:px-3 sm:text-sm"
                            >
                              <ChevronLeft className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                              Back
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => router.replace("/business/membership")}
                              className="h-8 shrink-0 border-rose-200 bg-rose-50 px-2 text-xs text-rose-700 hover:bg-rose-100 sm:h-9 sm:px-3 sm:text-sm"
                            >
                              <LayoutGrid className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
                              All plans
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <p className="text-2xl font-extrabold tracking-tight text-foreground">
                          {plan.price > 0 ? inr(plan.price) : "Free"}
                        </p>
                        <span className="text-xs text-muted-foreground">
                          {plan.durationDays
                            ? `${plan.durationDays} days validity`
                            : "No expiry"}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700">
                          {plan.discountPercent}% off
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Applies to{" "}
                        {scoped
                          ? "selected products or categories"
                          : "eligible orders and bookings"}
                      </p>

                      {Array.isArray(plan.benefits) &&
                        plan.benefits.length > 0 && (
                          <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                            Benefits: {plan.benefits.join(" · ")}
                          </p>
                        )}

                      {!selectedPlanId && (
                        <div className="mt-4 flex justify-between">
                          <button
                            type="button"
                            onClick={() => openPlanDetail(plan.id)}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 transition hover:gap-2 hover:text-violet-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span>More details</span>
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      )}

                      {selectedPlanId && (
                        <section className="mt-5 w-full border-t pt-4">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h4 className="text-base font-bold text-foreground">
                              {plan.name} members
                            </h4>
                            <p className="text-xs text-muted-foreground">
                              {plan.maxUsesPerMembership
                                ? `${plan.maxUsesPerMembership} benefits per member`
                                : "No overall use limit"}
                              {plan.maxUsesPerItem
                                ? ` · ${plan.maxUsesPerItem} per item`
                                : ""}
                              {plan.walletCredit > 0
                                ? ` · ${inr(plan.walletCredit)} wallet credit`
                                : ""}
                            </p>
                          </div>

                          <div
                            role="tablist"
                            aria-label={`${plan.name} membership type`}
                            className="mt-4 flex gap-5 border-b"
                          >
                            {[
                              {
                                id: "enrolled",
                                label: "Enrolled",
                                count: enrolledMemberships.length,
                              },
                              {
                                id: "shared",
                                label: "Shared",
                                count: sharedRuns.length,
                              },
                            ].map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={activeTab === tab.id}
                                onClick={() =>
                                  setPlanTabs((current) => ({
                                    ...current,
                                    [plan.id]: tab.id,
                                  }))
                                }
                                className={`border-b-2 px-1 py-2.5 text-sm font-semibold transition ${activeTab === tab.id ? "border-violet-600 text-violet-800" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                              >
                                {tab.label} ({tab.count})
                              </button>
                            ))}
                          </div>

                          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                            <div className="relative sm:max-w-xs sm:flex-1">
                              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                              <Input
                                value={memberSearch}
                                onChange={(event) =>
                                  setMemberSearch(event.target.value)
                                }
                                placeholder="Search members by name or phone"
                                className="h-9 pl-8 text-sm"
                              />
                            </div>
                            <div className="flex flex-wrap gap-1">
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
                                  className={`rounded-md px-2 py-1.5 text-[11px] font-medium sm:px-2.5 sm:text-xs ${memberStatus === option.value ? "bg-primary text-primary-foreground" : "bg-white text-muted-foreground hover:bg-neutral-100"}`}
                                >
                                  {option.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {activeTab === "enrolled" ? (
                            visibleEnrolled.length ? (
                              <div className="mt-3 w-full divide-y border-y bg-white">
                                {visibleEnrolled.map((membership) => (
                                  <div
                                    key={membership.id}
                                    className="flex cursor-pointer items-start gap-2.5 px-2.5 py-2.5 hover:bg-neutral-50 sm:items-center sm:gap-3 sm:px-3.5"
                                    onClick={() => openUsage(membership.id)}
                                    onKeyDown={(event) => {
                                      if (
                                        event.target === event.currentTarget &&
                                        (event.key === "Enter" ||
                                          event.key === " ")
                                      ) {
                                        event.preventDefault();
                                        openUsage(membership.id);
                                      }
                                    }}
                                    role="group"
                                    tabIndex={0}
                                    aria-label={`Open ${membership.customerName || "member"} details`}
                                  >
                                    <ProfileCircle
                                      name={membership.customerName}
                                      phone={membership.customerPhone}
                                      className="mt-0.5 h-8 w-8 shrink-0 text-[10px] sm:mt-0 sm:h-8 sm:w-8 sm:text-[11px]"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
                                          {membership.customerName ||
                                            "Unnamed member"}
                                        </p>
                                        <span
                                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium capitalize sm:text-[10px] ${membership.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-neutral-100 text-neutral-600"}`}
                                        >
                                          {membership.status}
                                        </span>
                                      </div>
                                      <p className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">
                                        {inr(membership.amountPaid)}
                                        {" • "}
                                        {membership.maxUsesPerMembership
                                          ? `${membership.usesCount || 0}/${membership.maxUsesPerMembership} uses`
                                          : `${membership.usesCount || 0} uses`}
                                        {" • "}
                                        {membership.expiresAt
                                          ? formatDate(membership.expiresAt)
                                          : "No expiry"}
                                        {membership.customerPhone ? (
                                          <span className="hidden sm:inline">
                                            {" "}
                                            • {membership.customerPhone}
                                          </span>
                                        ) : null}
                                      </p>
                                      {membership.lastUsage?.orderId ? (
                                        <p className="mt-0.5 truncate text-[11px] leading-4 text-violet-700">
                                          Used in{" "}
                                          <Link
                                            href={orderDetailsHref(
                                              membership.lastUsage.orderId,
                                            )}
                                            onClick={(event) =>
                                              event.stopPropagation()
                                            }
                                            className="font-semibold underline underline-offset-2"
                                            title="Open the order where this membership was used"
                                          >
                                            Order #
                                            {String(
                                              membership.lastUsage.orderId,
                                            ).slice(-8)}
                                          </Link>
                                          {" • "}
                                          {formatDate(
                                            membership.lastUsage.createdAt,
                                          )}
                                          {" • "}
                                          {inr(
                                            membership.lastUsage.discountAmount,
                                          )}{" "}
                                          saved
                                        </p>
                                      ) : (
                                        <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                                          Not used in any order yet
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-0.5 self-center sm:gap-1">
                                      {membership.status === "active" && (
                                        <>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              openMembershipAction({
                                                type: "renew",
                                                membership,
                                              });
                                            }}
                                            aria-label="Renew membership"
                                            title="Renew membership"
                                            className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                                          >
                                            <RefreshCw className="h-3.5 w-3.5 sm:hidden" />
                                            <span className="hidden text-xs sm:inline">
                                              Renew
                                            </span>
                                          </Button>
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              openMembershipAction({
                                                type: "cancel",
                                                membership,
                                              });
                                            }}
                                            aria-label="Cancel membership"
                                            title="Cancel membership"
                                            className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                                          >
                                            <XCircle className="h-3.5 w-3.5 sm:hidden" />
                                            <span className="hidden text-xs sm:inline">
                                              Cancel
                                            </span>
                                          </Button>
                                        </>
                                      )}
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        aria-label="View membership details"
                                        title="View membership details"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          openUsage(membership.id);
                                        }}
                                        className="h-8 w-8 p-0 text-violet-700 hover:text-violet-900 sm:w-auto sm:px-2"
                                      >
                                        <span className="hidden text-xs sm:inline">
                                          View
                                        </span>
                                        <ChevronRight className="h-4 w-4 sm:ml-0.5" />
                                      </Button>
                                      {!Number(membership.usesCount || 0) && (
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          aria-label="Delete duplicate membership"
                                          title="Delete unused or duplicate membership"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            openMembershipAction({
                                              type: "delete",
                                              membership,
                                            });
                                          }}
                                          className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 sm:w-auto sm:px-2"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                          <span className="hidden text-xs sm:inline">
                                            Delete
                                          </span>
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-3 rounded-lg bg-white p-4 text-sm text-muted-foreground">
                                No enrolled members match this plan and filter.
                              </p>
                            )
                          ) : visibleSharedRuns.length ? (
                            <div className="mt-3 space-y-2.5">
                              {visibleSharedRuns.map((run) => {
                                const groupName = groups.find(
                                  (group) =>
                                    group.id === run.members[0]?.groupId,
                                )?.name;
                                const poolBalance = Math.max(
                                  0,
                                  run.totalFunded - run.totalUsed,
                                );

                                return (
                                  <section
                                    key={run.runId}
                                    className="overflow-hidden rounded-xl border border-neutral-200 bg-white"
                                  >
                                    <div className="flex items-start justify-between gap-2 px-3 py-2.5 sm:items-center">
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
                                          {groupName ||
                                            `${plan.name} shared group`}
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                                          {run.memberCount} member
                                          {run.memberCount === 1 ? "" : "s"}
                                          <span className="sm:hidden">
                                            {" "}
                                            · {inr(poolBalance)} left
                                          </span>
                                          <span className="hidden sm:inline">
                                            {" "}
                                            · {inr(run.totalFunded)} funded ·{" "}
                                            {inr(run.totalUsed)} used ·{" "}
                                            {inr(poolBalance)} left
                                          </span>
                                        </p>
                                      </div>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => renewShared(run.runId)}
                                        className="h-8 shrink-0 px-2.5 text-xs"
                                      >
                                        <RefreshCw className="mr-1 h-3.5 w-3.5" />
                                        Renew
                                      </Button>
                                    </div>

                                    <div className="divide-y border-t">
                                      {run.members.map((membership) => (
                                        <div
                                          key={membership.id}
                                          className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-neutral-50 sm:items-center sm:gap-3"
                                          onClick={() =>
                                            openUsage(membership.id)
                                          }
                                          onKeyDown={(event) => {
                                            if (
                                              event.target ===
                                                event.currentTarget &&
                                              (event.key === "Enter" ||
                                                event.key === " ")
                                            ) {
                                              event.preventDefault();
                                              openUsage(membership.id);
                                            }
                                          }}
                                          role="group"
                                          tabIndex={0}
                                          aria-label={`Open ${membership.customerName || "shared member"} details`}
                                        >
                                          <ProfileCircle
                                            name={membership.customerName}
                                            phone={membership.customerPhone}
                                            className="mt-0.5 h-8 w-8 shrink-0 text-[10px] sm:mt-0 sm:text-[11px]"
                                          />
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5">
                                              <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
                                                {membership.customerName ||
                                                  "Unnamed member"}
                                              </p>
                                              <span
                                                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium capitalize sm:text-[10px] ${
                                                  membership.status === "active"
                                                    ? "bg-emerald-50 text-emerald-700"
                                                    : "bg-neutral-100 text-neutral-600"
                                                }`}
                                              >
                                                {membership.status}
                                              </span>
                                            </div>
                                            <p className="mt-0.5 truncate text-[11px] leading-4 text-muted-foreground">
                                              {inr(membership.remaining)} left
                                              {" · "}
                                              {membership.maxUsesPerMembership
                                                ? `${membership.usesCount || 0}/${membership.maxUsesPerMembership} uses`
                                                : `${membership.usesCount || 0} uses`}
                                              {" · "}
                                              {membership.expiresAt
                                                ? formatDate(
                                                    membership.expiresAt,
                                                  )
                                                : "No expiry"}
                                            </p>
                                            {membership.lastUsage?.orderId ? (
                                              <p className="mt-0.5 truncate text-[11px] leading-4 text-violet-700">
                                                Used in{" "}
                                                <Link
                                                  href={orderDetailsHref(
                                                    membership.lastUsage
                                                      .orderId,
                                                  )}
                                                  onClick={(event) =>
                                                    event.stopPropagation()
                                                  }
                                                  className="font-semibold underline underline-offset-2"
                                                  title="Open the order where this membership was used"
                                                >
                                                  Order #
                                                  {String(
                                                    membership.lastUsage
                                                      .orderId,
                                                  ).slice(-8)}
                                                </Link>
                                                {" · "}
                                                {formatDate(
                                                  membership.lastUsage
                                                    .createdAt,
                                                )}
                                              </p>
                                            ) : (
                                              <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                                                Not used in any order yet
                                              </p>
                                            )}
                                          </div>
                                          <div className="flex shrink-0 items-center gap-0.5 self-center sm:gap-1">
                                            {membership.status === "active" && (
                                              <>
                                                <Button
                                                  size="sm"
                                                  variant="outline"
                                                  aria-label="Add funds"
                                                  title="Add funds"
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    openTopup(membership);
                                                  }}
                                                  className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                                                >
                                                  <Plus className="h-3.5 w-3.5 sm:hidden" />
                                                  <span className="hidden text-xs sm:inline">
                                                    Add funds
                                                  </span>
                                                </Button>
                                                <Button
                                                  size="sm"
                                                  variant="outline"
                                                  aria-label="Cancel membership"
                                                  title="Cancel membership"
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    openMembershipAction({
                                                      type: "cancel",
                                                      membership,
                                                    });
                                                  }}
                                                  className="h-8 w-8 p-0 sm:w-auto sm:px-2.5"
                                                >
                                                  <XCircle className="h-3.5 w-3.5 sm:hidden" />
                                                  <span className="hidden text-xs sm:inline">
                                                    Cancel
                                                  </span>
                                                </Button>
                                              </>
                                            )}
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              aria-label="View shared membership details"
                                              title="View shared membership details"
                                              onClick={(event) => {
                                                event.stopPropagation();
                                                openUsage(membership.id);
                                              }}
                                              className="h-8 w-8 p-0 text-violet-700 hover:text-violet-900 sm:w-auto sm:px-2"
                                            >
                                              <span className="hidden text-xs sm:inline">
                                                View
                                              </span>
                                              <ChevronRight className="h-4 w-4 sm:ml-0.5" />
                                            </Button>
                                            {!Number(
                                              membership.usesCount || 0,
                                            ) && (
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                aria-label="Delete duplicate membership"
                                                title="Delete unused or duplicate membership"
                                                onClick={(event) => {
                                                  event.stopPropagation();
                                                  openMembershipAction({
                                                    type: "delete",
                                                    membership,
                                                  });
                                                }}
                                                className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 sm:w-auto sm:px-2"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                <span className="hidden text-xs sm:inline">
                                                  Delete
                                                </span>
                                              </Button>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </section>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="mt-3 rounded-lg bg-white p-4 text-sm text-muted-foreground">
                              No shared memberships match this plan and filter.
                            </p>
                          )}
                        </section>
                      )}

                      <div className="mt-5 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between sm:p-4">
                        <Button
                          size="sm"
                          onClick={() => {
                            setEnrollPlanId(plan.id);
                            setEnrollPayment("manual");
                            enrollKeyRef.current = "";
                            setShowEnroll(true);
                          }}
                          className="h-9 w-full"
                        >
                          <User className="mr-1 h-3.5 w-3.5" />
                          Enroll as individuals
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openSharedDialog(plan.id)}
                          className="h-9 w-full"
                        >
                          <Users className="mr-1 h-3.5 w-3.5" />
                          Enroll in sharing
                        </Button>
                      </div>
                    </div>
                  </Card>
                </div>
              );
            })}
        </div>
      )}

      {/* Groups */}
      {!selectedPlanId && (
        <section className="mb-8 border-t pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-foreground">Customer groups</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Organize members and manage shared plans.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {groups.length > 0 ? (
                <button
                  type="button"
                  aria-expanded={groupsExpanded}
                  onClick={() => setGroupsExpanded((expanded) => !expanded)}
                  className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {groupsExpanded
                    ? "Hide groups"
                    : `Show ${groups.length} groups`}
                </button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowGroup(true)}
              >
                <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
                New group
              </Button>
            </div>
          </div>
          {groups.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
              No customer groups yet.
            </p>
          ) : (
            groupsExpanded && (
              <div className="divide-y border-y">
                {groups.map((group) => (
                  <div
                    key={group.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold">
                          {group.name}
                        </p>
                        {group.isShared && (
                          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                            Shared
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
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
                      type="button"
                      onClick={() => deleteGroup(group.id)}
                      aria-label={`Delete ${group.name}`}
                      className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}
        </section>
      )}

      {/* Plan dialog */}
      {showPlan && (
        <Modal
          open={showPlan}
          onClose={() => setShowPlan(false)}
          maxWidth="max-w-md"
          title={editPlan ? "Edit plan" : "New membership plan"}
          saveType="submit"
          formId="membership-plan-form"
          saving={busy}
          saveLabel={editPlan ? "Save Changes" : "Create Plan"}
        >
          <AsyncSubmitForm
            id="membership-plan-form"
            onSubmit={savePlan}
            className="space-y-4"
          >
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
                placeholder={
                  "Free haircut every month\nPriority booking\nBirthday dessert"
                }
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            {/* Applicability */}
            <div>
              <Label>Discount applies to</Label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPlanForm({ ...planForm, scopeMode: "all" })}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${planForm.scopeMode === "all" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
                >
                  Everything
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPlanForm({ ...planForm, scopeMode: "custom" })
                  }
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${planForm.scopeMode === "custom" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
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
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${planForm.categoryIds.includes(category.id) ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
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
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${planForm.productIds.includes(product.id) ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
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
          </AsyncSubmitForm>
        </Modal>
      )}

      {/* Enroll dialog */}
      {showEnroll && (
        <Modal
          open={showEnroll}
          onClose={() => setShowEnroll(false)}
          maxWidth="max-w-md"
          title="Enroll customers"
          saveType="submit"
          formId="membership-enroll-form"
          saving={busy}
          saveLabel="Enroll"
        >
          <AsyncSubmitForm
            id="membership-enroll-form"
            onSubmit={enroll}
            className="space-y-4"
          >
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
                    {plan.name} - {inr(plan.price)}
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
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${enrollPayment === "manual" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
                >
                  Cash / UPI at counter
                </button>
                <button
                  type="button"
                  onClick={() => setEnrollPayment("wallet")}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${enrollPayment === "wallet" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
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
              <div className="flex items-center justify-between gap-2">
                <Label>Customers</Label>
                <button
                  type="button"
                  onClick={() => setShowAddCustomer(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add customer
                </button>
              </div>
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
                      <ProfileCircle
                        name={customer.name}
                        phone={customer.phone}
                        className="h-7 w-7 text-[10px]"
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
          </AsyncSubmitForm>
        </Modal>
      )}

      {/* Shared run dialog */}
      {showShared && (
        <Modal
          open={showShared}
          onClose={() => setShowShared(false)}
          maxWidth="max-w-lg"
          title="New shared membership"
          description="One plan funded by several customers - each chips in their own amount and uses their own balance."
          saveType="submit"
          formId="membership-shared-form"
          saving={busy}
          saveLabel="Create shared membership"
        >
          <AsyncSubmitForm
            id="membership-shared-form"
            onSubmit={createShared}
            className="space-y-4"
          >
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
                    {plan.name} - {inr(plan.price)}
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
                      <ProfileCircle
                        name={customer.name}
                        phone={customer.phone}
                        className="h-7 w-7 text-[10px]"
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
                        <span className="flex min-w-0 items-center gap-2">
                          <ProfileCircle
                            name={contribution.name}
                            phone={contribution.phone}
                            className="h-7 w-7 text-[10px]"
                          />
                          <p className="truncate text-sm font-medium">
                            {contribution.name}
                          </p>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setContributions((current) =>
                              current.filter(
                                (c) => c.customerId !== contribution.customerId,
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
                            className={`rounded-lg px-2 py-1.5 text-xs font-medium ${contribution.paymentType === "manual" ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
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
                            className={`rounded-lg px-2 py-1.5 text-xs font-medium ${contribution.paymentType === "wallet" ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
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
                  className={`rounded-xl px-3 py-2 text-sm ${over ? "bg-red-50 text-red-700" : "bg-neutral-50 text-muted-foreground"}`}
                >
                  Funded {inr(funded)}
                  {price > 0 ? ` of ${inr(price)}` : ""}
                  {over
                    ? " - contributions exceed the plan price"
                    : price > 0 && plan && funded === price
                      ? " - fully funded"
                      : price > 0 && funded > 0
                        ? " - partial funding (top ups allowed)"
                        : ""}
                </div>
              );
            })()}
          </AsyncSubmitForm>
        </Modal>
      )}

      {/* Top-up dialog */}
      {topup && (
        <Modal
          open={Boolean(topup)}
          onClose={() => setTopup(null)}
          maxWidth="max-w-sm"
          title="Top up contribution"
          description={`${topup.customerName || topup.customerPhone} · ${topup.planName}`}
          saveType="submit"
          formId="membership-contribution-form"
          saving={busy}
          saveLabel="Add contribution"
        >
          <AsyncSubmitForm
            id="membership-contribution-form"
            onSubmit={saveTopup}
            className="space-y-4"
          >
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
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${topupPayment === "manual" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
                >
                  Cash / UPI at counter
                </button>
                <button
                  type="button"
                  onClick={() => setTopupPayment("wallet")}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${topupPayment === "wallet" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
                >
                  <Wallet className="mr-1 inline h-3.5 w-3.5" />
                  From wallet
                </button>
              </div>
            </div>
          </AsyncSubmitForm>
        </Modal>
      )}

      {/* Group dialog */}
      {showGroup && (
        <Modal
          open={showGroup}
          onClose={() => setShowGroup(false)}
          maxWidth="max-w-md"
          title="New customer group"
          saveType="submit"
          formId="membership-group-form"
          saving={busy}
          saveLabel="Create group"
        >
          <AsyncSubmitForm
            id="membership-group-form"
            onSubmit={createGroup}
            className="space-y-4"
          >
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
          </AsyncSubmitForm>
        </Modal>
      )}

      {confirmDialog}

      {/* Add customer dialog */}
      {showAddCustomer && (
        <Modal
          open={showAddCustomer}
          onClose={() => setShowAddCustomer(false)}
          maxWidth="max-w-md"
          title="Add customer"
          description="Walk-in customers can be added manually."
          saveType="submit"
          formId="membership-customer-form"
          saving={addingCustomer}
          saveLabel="Add customer"
        >
          <AsyncSubmitForm
            id="membership-customer-form"
            onSubmit={createCustomer}
            className="space-y-4"
          >
            <div>
              <Label>Name *</Label>
              <Input
                value={addCustomerForm.name}
                onChange={(event) =>
                  setAddCustomerForm({
                    ...addCustomerForm,
                    name: event.target.value,
                  })
                }
                placeholder="Customer name"
                required
              />
            </div>
            <div>
              <Label>Phone *</Label>
              <PhoneInput
                value={addCustomerForm.phone}
                onChange={(phone) =>
                  setAddCustomerForm({ ...addCustomerForm, phone })
                }
                required
              />
            </div>
            {/* Email input removed */}
          </AsyncSubmitForm>
        </Modal>
      )}

      <ConfirmDialog
        open={Boolean(membershipAction)}
        title={
          membershipAction?.type === "delete"
            ? "Delete this membership?"
            : membershipAction?.type === "cancel"
              ? "Cancel this membership?"
              : "Renew this membership?"
        }
        message={
          membershipAction?.type === "delete"
            ? `Delete ${membershipAction.membership.customerName || membershipAction.membership.customerPhone}'s duplicate ${membershipAction.membership.planName} membership? Any wallet payment and wallet credit for this unused membership will be reversed. Memberships used by an order cannot be deleted.`
            : membershipAction?.type === "cancel"
              ? `Cancel ${membershipAction.membership.customerName || membershipAction.membership.customerPhone}'s ${membershipAction.membership.planName} membership? Their membership benefits will stop. Any unused balance is not automatically refunded.`
              : (() => {
                  const membership = membershipAction?.membership;
                  const plan = plans.find(
                    (item) => item.id === membership?.planId,
                  );
                  const amount = Number(
                    plan?.price ?? membership?.pricePaid ?? 0,
                  );
                  const paymentType =
                    membership?.paymentType === "wallet"
                      ? "charged from the customer's wallet"
                      : "recorded as a counter payment";

                  return `Renew ${membership?.customerName || membership?.customerPhone}'s ${membership?.planName} membership for ${inr(amount)}? This will be ${paymentType}.`;
                })()
        }
        confirmText={
          busy
            ? membershipAction?.type === "delete"
              ? "Deleting..."
              : membershipAction?.type === "cancel"
                ? "Cancelling..."
                : "Renewing..."
            : membershipAction?.type === "delete"
              ? "Confirm delete"
              : membershipAction?.type === "cancel"
                ? "Confirm cancellation"
                : "Confirm renewal"
        }
        cancelText="Go back"
        destructive={
          membershipAction?.type === "delete" ||
          membershipAction?.type === "cancel"
        }
        busy={busy}
        onCancel={() => {
          if (!busy) closeMembershipAction();
        }}
        onConfirm={confirmMembershipAction}
      />
    </div>
  );
}

function MembershipUsagePage({
  usage,
  loading,
  onClose,
  onAllPlans,
  orderDetailsHref,
}) {
  if (loading || !usage) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const membership = usage.membership;
  const active = membership.status === "active";
  const stats = [
    {
      label: "Contributed",
      value: inr(membership.contributed),
      icon: IndianRupee,
    },
    { label: "Credit used", value: inr(membership.used), icon: Wallet },
    {
      label: "Discount saved",
      value: inr(membership.discountSaved),
      icon: Percent,
    },
    { label: "Remaining", value: inr(membership.remaining), icon: Wallet },
    { label: "Wallet used", value: inr(membership.walletUsed), icon: Wallet },
    {
      label: "Total spend",
      value: inr(membership.totalSpend),
      icon: IndianRupee,
    },
    {
      label: "Uses",
      value: `${membership.usesCount || 0}`,
      icon: ShoppingBag,
    },
    {
      label: "Paid via",
      value: membership.paymentType || "-",
      icon: BadgeCheck,
    },
  ];

  function renderUsageEntry(entry) {
    const content = (
      <>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
              {entry.type === "booking" ? (
                <CalendarDays className="h-4 w-4" />
              ) : (
                <ShoppingBag className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {usage.isShared && entry.customerName
                  ? `${entry.customerName} · `
                  : ""}
                {entry.type === "booking" ? "Booking" : "Order"}
              </p>
              <p className="mt-0.5 text-sm font-bold text-blue-600">
                #
                {String(entry.orderId || "—")
                  .slice(-8)
                  .toUpperCase()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {formatDate(entry.createdAt)}
            </span>
            {entry.orderId && (
              <ChevronRight className="h-4 w-4 shrink-0 text-rose-600" />
            )}
          </div>
        </div>
        {Array.isArray(entry.itemsUsed) && entry.itemsUsed.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {entry.itemsUsed
              .map((item) =>
                item.qty > 1
                  ? `${item.qty}× ${item.name || "item"}`
                  : item.name || "item",
              )
              .join(", ")}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <span className="text-muted-foreground">
            {inr(entry.balanceDraw)} deducted
          </span>
          <span className="font-semibold text-green-700">
            {inr(entry.discountAmount)} discount
          </span>
          {Number(entry.walletUsed) > 0 && (
            <span className="text-muted-foreground">
              {inr(entry.walletUsed)} wallet
            </span>
          )}
          <span className="text-muted-foreground">
            {inr(entry.totalAmount)} bill
          </span>
        </div>
      </>
    );

    const className =
      "block rounded-xl border p-3.5 transition hover:border-rose-300 hover:bg-rose-50/40";

    if (!entry.orderId) {
      return (
        <div key={entry.id} className={className}>
          {content}
        </div>
      );
    }

    return (
      <Link
        key={entry.id}
        href={orderDetailsHref(entry.orderId)}
        className={className}
        title="Open order details"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="w-full min-w-0 py-3">
      <Card className="overflow-hidden rounded-xl border border-neutral-200 shadow-none">
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Button
              size="sm"
              variant="outline"
              onClick={onClose}
              className="h-8 justify-center rounded-lg border-neutral-200 bg-white px-2 text-xs text-foreground shadow-sm hover:bg-neutral-50 sm:h-9 sm:px-3 sm:text-sm"
            >
              <ChevronLeft className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
              Back
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onAllPlans}
              className="h-8 justify-center rounded-lg border-rose-200 bg-rose-50 px-2 text-xs text-rose-700 shadow-sm hover:bg-rose-100 sm:h-9 sm:px-3 sm:text-sm"
            >
              <LayoutGrid className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
              All plans
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Membership details
              </p>
              <h1 className="mt-1 break-words text-xl font-bold text-foreground sm:text-2xl">
                {membership.customerName || membership.customerPhone}
              </h1>
              <p className="mt-1 break-words text-sm font-semibold text-rose-600">
                <Crown className="mr-1.5 inline h-4 w-4 align-[-2px]" />
                {membership.planName}
                {usage.isShared ? " · shared" : ""}
              </p>
              <p className="mt-0.5 break-words text-xs text-muted-foreground">
                <CalendarDays className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" />
                {formatDate(membership.startedAt)} →{" "}
                {formatDate(membership.expiresAt)} · {membership.usesCount || 0}{" "}
                uses
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold capitalize ${active ? "bg-emerald-50 text-emerald-700" : "bg-neutral-100 text-neutral-600"}`}
            >
              {membership.status}
            </span>
          </div>
        </div>
        <div className="border-t border-neutral-200 bg-neutral-50 px-4 py-2.5 text-xs text-muted-foreground sm:px-5 sm:text-sm">
          Tap an entry to open the order.
        </div>
      </Card>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-3 shadow-none sm:p-4">
            <div className="flex min-w-0 items-center gap-1.5">
              <Icon className="h-3.5 w-3.5 shrink-0 text-rose-600 sm:h-4 sm:w-4" />
              <p className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[11px]">
                {label}
              </p>
            </div>
            <p
              className={`mt-1.5 min-w-0 break-words text-base font-bold sm:mt-2 sm:text-lg ${label === "Discount saved" ? "text-green-700" : "text-foreground"}`}
              title={value}
            >
              {value}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-4 shadow-none sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold">Usage history</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Orders and bookings where this membership was applied.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
              {usage.usages.length} entries
            </span>
          </div>
          {!usage.usages.length ? (
            <p className="mt-4 rounded-xl bg-neutral-50 p-4 text-sm text-muted-foreground">
              No benefits used yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {usage.usages.map((entry) => renderUsageEntry(entry))}
            </div>
          )}
        </Card>

        <Card className="p-4 shadow-none sm:p-5">
          <div className="flex items-start gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
              <Wallet className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold">Linked payments</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Wallet debits and credits recorded for this membership.
              </p>
            </div>
          </div>
          {!usage.payments.length ? (
            <p className="mt-4 rounded-xl bg-neutral-50 p-4 text-sm text-muted-foreground">
              No wallet payments recorded.
            </p>
          ) : (
            <div className="mt-4 divide-y rounded-xl border">
              {usage.payments.map((payment, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {payment.reason}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(payment.createdAt)}
                    </p>
                  </div>
                  <p
                    className={`shrink-0 text-sm font-bold ${payment.type === "credit" ? "text-green-700" : "text-red-600"}`}
                  >
                    {payment.type === "credit" ? "+" : "−"}
                    {inr(payment.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {usage.isShared && (
        <Card className="mt-5 p-4 shadow-none sm:p-5">
          <div className="flex items-start gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
              <Users className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold">Shares</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Contribution and usage per member in this shared plan.
              </p>
            </div>
          </div>
          <div className="mt-4 divide-y rounded-xl border">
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
                  contributed {inr(share.contributed)} · used {inr(share.used)}{" "}
                  · discount {inr(share.saved)} · remaining{" "}
                  {inr(share.remaining)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

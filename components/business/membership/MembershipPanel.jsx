"use client";

import useHeaderRefresh from "@/components/business/header/use-header-refresh";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { toast } from "sonner";
import { pushBackLayer } from "@/lib/business/navigation";
import { withReturnTo } from "@/lib/orders/invoice-share";

import MembershipOverviewScreen from "./screens/MembershipOverviewScreen";
import MembershipPlanDetailScreen from "./screens/MembershipPlanDetailScreen";
import MembershipUsageScreen from "./screens/MembershipUsageScreen";
import SharedGroupScreen from "./screens/SharedGroupScreen";
import { sharedGroups } from "./shared-groups";

import { MembershipImportDialog } from "./import/import-dialog";
import AddCustomerDialog from "./dialogs/AddCustomerDialog";
import EnrollDialog from "./dialogs/EnrollDialog";
import GroupDialog from "./dialogs/GroupDialog";
import MembershipActionDialog from "./dialogs/MembershipActionDialog";
import PlanDialog from "./dialogs/PlanDialog";
import SharedMembershipDialog from "./dialogs/SharedMembershipDialog";
import TopupDialog from "./dialogs/TopupDialog";

import { useConfirm } from "@/components/ui/use-confirm";

import { makeRequestKey } from "./utils";
import ListSkeleton from "@/components/common/list-skeleton";

/* Messages show as toasts, like the rest of the app. */
function setNotice({ type, message }) {
  if (type === "error") toast.error(message);
  else toast.success(message);
}

/**
 * Membership management - plans, groups, enrolments, usage and top-ups.
 *
 * This container owns the API state and mutations. Screens render the
 * overview, a single plan, or a membership's usage; dialogs own their own
 * form state and call back here to persist. The old route still imports this
 * file through a re-export shim so existing bookmarks keep working.
 */
export default function MembershipPanel({ embedded = false }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const [confirm, confirmDialog] = useConfirm();
  const planIdParam = searchParams.get("planId");
  const membershipIdParam = searchParams.get("membershipId");
  const groupIdParam = searchParams.get("groupId");
  const tabParam = searchParams.get("members") === "shared" ? "shared" : "enrolled";
  const renewRunParam = searchParams.get("renew");
  /* Set when another page opened a membership here; Back goes there. */
  const returnTo = searchParams.get("returnTo");
  /* How many screens this panel has pushed, so Back can step back through them. */
  const pushedRef = useRef(0);

  /* Renewal dialogs */
  const [renewing, setRenewing] = useState(null);
  const [renewingShared, setRenewingShared] = useState(null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);


  /* Plan dialog */
  const [showPlan, setShowPlan] = useState(false);
  const [editPlan, setEditPlan] = useState(null);

  /* Confirmation dialog */
  const [membershipAction, setMembershipAction] = useState(null);

  /* Enroll dialog */
  const [showEnroll, setShowEnroll] = useState(false);
  const [enrollPlanId, setEnrollPlanId] = useState("");
  const enrollKeyRef = useRef("");
  const actionKeyRef = useRef("");

  /* Group dialog */
  const [showGroup, setShowGroup] = useState(false);

  /* Usage detail screen */
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageVersion, setUsageVersion] = useState(0);

  /* Shared run dialog */
  const [showShared, setShowShared] = useState(false);
  const [sharedPlanId, setSharedPlanId] = useState("");

  /* Top-up dialog */
  const [topup, setTopup] = useState(null);

  const [showAddCustomer, setShowAddCustomer] = useState(false);
  /* Set while the import dialog is open; plan is the plan it was opened from, or null for any plan. */
  const [importFor, setImportFor] = useState(null);

  const openPlanRef = useRef(() => {});

  function updateQuery(patch, { push = false } = {}) {
    const params = new URLSearchParams(searchParams.toString());

    Object.entries(patch).forEach(([key, value]) => {
      if (value == null || value === "") params.delete(key);
      else params.set(key, String(value));
    });

    const query = params.toString();
    const target = query ? `${pathname}?${query}` : pathname;

    if (push) {
      pushedRef.current += 1;
      router.push(target, { scroll: false });
    } else router.replace(target, { scroll: false });
  }

  /* Back through a screen this panel opened; a direct link just rewrites the URL. */
  function goBack(patch) {
    if (pushedRef.current > 0) {
      pushedRef.current -= 1;
      router.back();
    } else updateQuery(patch);
  }

  function orderDetailsHref(orderId) {
    return withReturnTo(
      `/business/orders?view=pos&orderId=${encodeURIComponent(orderId)}`,
      /* The query too, so returning lands on the same screen and tab. */
      `${pathname || "/business/membership"}${searchParams.toString() ? `?${searchParams}` : ""}`,
    );
  }

  useEffect(() => {
    if (embedded || planIdParam || loading) return undefined;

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
  }, [embedded, planIdParam, loading]);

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

  useHeaderRefresh(load, !embedded);

  /* The refresh on a details screen reloads the panel, and the membership usage it may be showing. */
  const refreshScreen = async () => {
    setUsageVersion((version) => version + 1);
    await load();
  };

  // Screens are URL-driven: `?planId=` opens a plan and `?membershipId=`
  // opens its usage screen. This keeps the current screen on refresh and
  // makes the back / all-plans buttons deterministic.
  useEffect(() => {
    if (!membershipIdParam) {
      setUsage(null);
      setUsageLoading(false);
      return undefined;
    }

    let cancelled = false;

    (async () => {
      setUsageLoading(true);
      setUsage(null);

      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch(
          `/api/business/membership/usage?membershipId=${membershipIdParam}&scope=member`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const payload = await res.json();

        if (!res.ok) throw new Error(payload.error || "Failed to load usage");

        if (!cancelled) setUsage(payload);
      } catch (error) {
        if (!cancelled) setNotice({ type: "error", message: error.message });
      } finally {
        if (!cancelled) setUsageLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [membershipIdParam, usageVersion]);

  function openPlanDetail(planId) {
    const id = String(planId);

    if (planIdParam === id) return;

    updateQuery({ planId: id, membershipId: null, groupId: null, members: null }, { push: true });
  }

  function closePlanDetail() {
    goBack({ planId: null, membershipId: null, groupId: null, members: null });
  }

  function closeUsage() {
    if (returnTo?.startsWith("/business/")) router.back();
    else goBack({ membershipId: null });
  }

  function goToAllPlans() {
    pushedRef.current = 0;
    updateQuery({ planId: null, membershipId: null, groupId: null, members: null, returnTo: null });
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
      setRenewing(null);
      setRenewingShared(null);
      setTopup(null);
      enrollKeyRef.current = "";
      actionKeyRef.current = "";

      await load();
      if (body.action !== "delete-membership") setUsageVersion((version) => version + 1);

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
    setEditPlan(plan);
    setShowPlan(true);
  }

  openPlanRef.current = () => openPlanDialog();

  /* A link from another page (?edit=1) opens the plan's editor once. */
  const editRequested = searchParams.get("edit") === "1";
  const editOpenedRef = useRef(false);

  useEffect(() => {
    if (!editRequested || editOpenedRef.current) return;

    const plan = data?.plans?.find((item) => String(item.id) === planIdParam);

    if (!plan) return;

    editOpenedRef.current = true;
    setEditPlan(plan);
    setShowPlan(true);
  }, [editRequested, data, planIdParam]);

  function closePlanDialog() {
    setShowPlan(false);
    setEditPlan(null);

    if (!editRequested) return;

    if (returnTo?.startsWith("/business/")) router.back();
    else updateQuery({ edit: null });
  }

  async function savePlan(body) {
    if (editPlan) {
      const saved = await post(
        { action: "update-plan", planId: editPlan.id, ...body },
        "Plan updated",
      );

      /* Opened from another page: go back once it is saved. */
      if (saved && editRequested) closePlanDialog();
    } else {
      await post({ action: "create-plan", ...body }, "Plan created");
    }
  }

  async function deletePlan(plan) {
    if (
      !(await confirm({
        title: `Delete ${plan?.name || "this plan"}?`,
        message: "The plan will be removed. A plan that has members cannot be deleted.",
        confirmText: "Delete plan",
      }))
    ) {
      return;
    }

    const done = await post({ action: "delete-plan", planId: plan.id }, "Plan deleted");
    if (done) closePlanDetail();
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

  async function collectDue(membership, { amount, paymentType, paymentMethod }) {
    return post(
      { action: "collect-due", membershipId: membership.id, amount, paymentType, paymentMethod },
      "Payment recorded",
    );
  }

  async function confirmMembershipAction(amountPaid) {
    if (!membershipAction || busy) return;

    const { type, membership, group } = membershipAction;

    try {
      if (type === "collect-due") await collectDue(membership, amountPaid);
      else if (type === "cancel") await cancelMembership(membership.id);
      else if (type === "delete") {
        const done = await deleteMembership(membership.id);
        if (done && membershipIdParam) goBack({ membershipId: null });
      }
      else if (type === "withdraw") {
        await post({ action: "withdraw", membershipId: membership.id }, "Member withdrawn");
      } else {
        const done = await post(
          { action: type, runId: group.current.runId },
          type === "cancel-shared" ? "Shared membership cancelled" : "Shared membership deleted",
        );

        if (done && type === "delete-shared" && !group.older.length) goBack({ groupId: null });
      }
    } finally {
      closeMembershipAction();
    }
  }

  /* Renewing opens the enrolment form again, so amounts and payment are asked. */
  function handleAction(action) {
    if (action.type !== "renew") {
      openMembershipAction(action);
      return;
    }

    enrollKeyRef.current = "";
    setRenewing(action.membership);
  }

  function openEnroll(planId) {
    setEnrollPlanId(planId);
    enrollKeyRef.current = "";
    setShowEnroll(true);
  }

  async function enroll({ planId, customerIds, paymentType, paymentMethod, groupId, amountPaid }) {
    if (!customerIds?.length) {
      setNotice({ type: "error", message: "Select at least one customer." });
      return;
    }

    const idempotencyKey = enrollKeyRef.current || makeRequestKey();

    enrollKeyRef.current = idempotencyKey;

    await post(
      {
        action: "enroll",
        planId,
        customerIds,
        paymentType,
        paymentMethod,
        groupId: groupId || undefined,
        amountPaid,
        idempotencyKey,
      },
      "Customer(s) enrolled",
    );
  }

  async function createCustomer(form) {
    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/customers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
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
      setNotice({ type: "success", message: "Customer added" });

      return { ...customer, walletBalance: 0 };
    } catch (error) {
      setNotice({ type: "error", message: error.message });
      return null;
    }
  }

  async function createGroup(form) {
    await post({ action: "create-group", ...form }, "Group created");
  }

  function openSharedDialog(planId = "") {
    setSharedPlanId(planId);
    setShowShared(true);
  }

  async function createShared({ planId, contributions, groupId, groupName, renewRunId }) {
    const rows = contributions
      .map((c) => ({
        customerId: c.customerId,
        amount: Math.max(0, Number(c.amount || 0)),
        paymentType: c.paymentType,
      }))
      .filter((c) => c.amount > 0);

    if (!planId || !rows.length) {
      setNotice({
        type: "error",
        message: "Choose a plan and add at least one contribution.",
      });
      return;
    }

    await post(
      {
        action: "create-shared",
        planId,
        contributions: rows,
        groupId: groupId || undefined,
        groupName: groupName || undefined,
        renewRunId: renewRunId || undefined,
      },
      renewRunId ? "Shared membership renewed" : "Shared membership created",
    );
  }

  function renewShared(group) {
    setRenewingShared({
      runId: group.current.runId,
      name: group.name,
      planId: group.current.members[0]?.planId,
      members: group.current.members.filter((member) => member.status !== "cancelled"),
    });
  }

  /* The customer page sends a shared renewal here as ?renew=<run>. */
  useEffect(() => {
    if (!renewRunParam || !data) return;

    const group = sharedGroups(data.memberships || [], data.groups || []).find(
      (item) => [item.current, ...item.older].some((term) => term.runId === renewRunParam),
    );

    if (group) renewShared(group);
    updateQuery({ renew: null });
  }, [renewRunParam, data]);

  function openTopup(membership) {
    setTopup(membership);
  }

  async function saveTopup(amount, { paymentType, paymentMethod }) {
    const value = Math.max(0, Number(amount || 0));

    if (!topup || value <= 0) {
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
        amount: value,
        paymentType,
        paymentMethod,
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

  function openUsage(membershipId) {
    updateQuery({ membershipId: String(membershipId) }, { push: true });
  }

  if (loading) {
    return (
      <ListSkeleton />
    );
  }

  const plans = data?.plans || [];
  const groups = data?.groups || [];
  const memberships = data?.memberships || [];
  const products = data?.products || [];
  const categories = data?.categories || [];
  const customers = data?.customers || [];

  const selectedPlan = planIdParam
    ? plans.find((plan) => String(plan.id) === planIdParam)
    : null;

  const selectedGroup =
    selectedPlan && groupIdParam
      ? sharedGroups(
          memberships.filter((membership) => String(membership.planId) === planIdParam),
          groups,
        ).find((group) => group.id === groupIdParam)
      : null;

  return (
    <div className={planIdParam ? "w-full min-w-0" : "w-full"}>

      {membershipIdParam ? (
        <MembershipUsageScreen
          usage={usage}
          loading={usageLoading}
          onClose={closeUsage}
          onAllPlans={goToAllPlans}
          orderDetailsHref={orderDetailsHref}
          onAction={handleAction}
          onTopup={openTopup}
          onRefresh={refreshScreen}
        />
      ) : selectedGroup ? (
        <SharedGroupScreen
          group={selectedGroup}
          plan={selectedPlan}
          orderDetailsHref={orderDetailsHref}
          onBack={() => goBack({ groupId: null })}
          onOpenUsage={openUsage}
          onAction={handleAction}
          onRenew={renewShared}
          onTopup={openTopup}
          onRefresh={refreshScreen}
        />
      ) : selectedPlan ? (
        <MembershipPlanDetailScreen
          plan={selectedPlan}
          memberships={memberships}
          groups={groups}
          orderDetailsHref={orderDetailsHref}
          onBack={closePlanDetail}
          onRefresh={refreshScreen}
          onAllPlans={goToAllPlans}
          onOpenUsage={openUsage}
          onAction={handleAction}
          onEnroll={openEnroll}
          onImport={(plan) => setImportFor({ plan })}
          onEnrollShared={openSharedDialog}
          activeTab={tabParam}
          onTabChange={(tab) => updateQuery({ members: tab === "shared" ? "shared" : null })}
          onEdit={openPlanDialog}
          onDelete={deletePlan}
          products={products}
          categories={categories}
          onOpenGroup={(groupId) => updateQuery({ groupId, members: "shared" }, { push: true })}
        />
      ) : (
        <MembershipOverviewScreen
          plans={plans}
          memberships={memberships}
          groups={groups}
          onNewGroup={() => setShowGroup(true)}
          onDeleteGroup={deleteGroup}
          onEditPlan={openPlanDialog}
          onOpenPlanDetail={openPlanDetail}
          onAddCustomer={() => setShowAddCustomer(true)}
          onImport={() => setImportFor({ plan: null })}
        />
      )}

      {showPlan && (
        <PlanDialog
          open
          onClose={closePlanDialog}
          saving={busy}
          plan={editPlan}
          products={products}
          categories={categories}
          onSubmit={savePlan}
        />
      )}

      {showEnroll && (
        <EnrollDialog
          open
          onClose={() => setShowEnroll(false)}
          saving={busy}
          plans={plans}
          groups={groups}
          customers={customers}
          initialPlanId={enrollPlanId}
          onSubmit={enroll}
          onCustomerCreated={createCustomer}
        />
      )}

      {renewing && (
        <EnrollDialog
          open
          renewing={renewing}
          onClose={() => setRenewing(null)}
          saving={busy}
          plans={plans}
          groups={groups}
          customers={customers}
          onSubmit={enroll}
        />
      )}

      {renewingShared && (
        <SharedMembershipDialog
          open
          renewing={renewingShared}
          onClose={() => setRenewingShared(null)}
          saving={busy}
          plans={plans}
          groups={groups}
          customers={customers}
          initialPlanId={renewingShared.planId}
          onSubmit={createShared}
        />
      )}

      {showShared && (
        <SharedMembershipDialog
          open
          onClose={() => setShowShared(false)}
          saving={busy}
          plans={plans}
          groups={groups}
          customers={customers}
          initialPlanId={sharedPlanId}
          onSubmit={createShared}
        />
      )}

      {topup && (
        <TopupDialog
          topup={topup}
          onClose={() => setTopup(null)}
          saving={busy}
          onSubmit={saveTopup}
        />
      )}

      {showGroup && (
        <GroupDialog
          open
          onClose={() => setShowGroup(false)}
          saving={busy}
          onSubmit={createGroup}
        />
      )}

      <MembershipImportDialog
        open={Boolean(importFor)}
        onClose={() => setImportFor(null)}
        plans={plans.filter((plan) => plan.isActive !== false)}
        defaultPlan={importFor?.plan || null}
        onImported={load}
      />

      {showAddCustomer && (
        <AddCustomerDialog
          open
          onClose={() => setShowAddCustomer(false)}
          onCreated={createCustomer}
        />
      )}

      <MembershipActionDialog
        action={membershipAction}
        busy={busy}
        onCancel={() => {
          if (!busy) closeMembershipAction();
        }}
        onConfirm={confirmMembershipAction}
      />

      {confirmDialog}
    </div>
  );
}

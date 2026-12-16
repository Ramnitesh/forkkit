"use client";

import { ArrowLeft, Crown, ReceiptText, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createId } from "@/lib/core/id";
import { normalizePhone } from "@/lib/core/phone";
import { goBackInApp } from "@/lib/business/navigation";
import { useTenantStore } from "@/lib/business/tenant-store";
import { CustomerProfileCard } from "@/components/business/customer-detail/profile-card";
import { CustomerMetrics } from "@/components/business/customer-detail/metrics";
import { CustomerMemberships } from "@/components/business/customer-detail/memberships-card";
import { CustomerOrders } from "@/components/business/customer-detail/orders-card";
import { WalletHistory } from "@/components/business/customer-detail/wallet-history";
import { MembershipDialogs } from "@/components/business/customer-detail/membership-dialogs";
import { statusOf } from "@/components/business/customer-detail/format";
import { CustomerQrModal } from "@/components/common/customer-qr-modal";
import ListSkeleton from "@/components/common/list-skeleton";
import CollectDueDialog from "@/components/business/membership/dialogs/CollectDueDialog";
import EnrollDialog from "@/components/business/membership/dialogs/EnrollDialog";

function makeRequestKey() {
  return createId();
}

export default function CustomerDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  /*
   * Feature gates, read from the tenant the business layout already
   * stored. Until that arrives (`enabledModules` null) the modules are
   * treated as on, so a tenant that owns them never sees locked tiles
   * flash during the first render.
   */
  const enabledModules = useTenantStore((state) =>
    Array.isArray(state.tenant?.enabledModules)
      ? state.tenant.enabledModules
      : null,
  );
  const membershipEnabled = enabledModules
    ? enabledModules.includes("membership")
    : true;
  const walletEnabled = enabledModules
    ? enabledModules.includes("customerWallet")
    : true;

  const qrEnabled = enabledModules?.includes("customerQr") === true;
  const [qrOpen, setQrOpen] = useState(false);
  const business = useTenantStore((state) => state.tenant);

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [membershipBusy, setMembershipBusy] = useState("");
  const membershipBusyRef = useRef(false);
  const renewalKeyRef = useRef("");
  const [topup, setTopup] = useState(null);
  const [dueFor, setDueFor] = useState(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPayment, setTopupPayment] = useState("manual");
  const [pendingCancel, setPendingCancel] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [showCancelledMemberships, setShowCancelledMemberships] =
    useState(false);
  const [expandedCancelledMembershipId, setExpandedCancelledMembershipId] =
    useState(null);
  /* In the URL, so coming back to this page shows the same tab. */
  const tab = searchParams.get("tab") || "membership";
  const setTab = (next) => router.replace(`/business/customers/${id}?tab=${next}`, { scroll: false });
  const [renewing, setRenewing] = useState(null);
  const [pendingWithdraw, setPendingWithdraw] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch(`/api/business/customers/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to load customer");
      setDetail(payload);
      setForm({
        name: payload.customer.name || "",
        phone: payload.customer.phone || "",
        email: payload.customer.email || "",
      });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) load();
  }, [id, load]);

  useEffect(() => {
    const orderCount = Array.isArray(detail?.orders) ? detail.orders.length : 0;
    const maxPage = Math.max(1, Math.ceil(orderCount / pageSize));

    if (currentPage > maxPage) {
      setCurrentPage(maxPage);
    }
  }, [detail?.orders, currentPage, pageSize]);

  function startEditing() {
    setForm({
      name: customer.name || "",
      phone: customer.phone || "",
      email: customer.email || "",
    });
    setEditing(true);
  }

  async function save() {
    const phone = normalizePhone(form.phone);
    if (!form.name.trim() || !phone) {
      toast.error("Enter a name and valid mobile number");
      return;
    }
    setSaving(true);
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch(`/api/business/customers/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          phone,
          email: form.email.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to save customer");
      toast.success("Customer updated");
      setEditing(false);
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive() {
    try {
      const token = localStorage.getItem("indocia-token");
      const next = customer.isActive === false;
      const res = await fetch(`/api/business/customers/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: next }),
      });
      const payload = await res.json();
      if (!res.ok)
        throw new Error(payload.error || "Unable to update customer");
      toast.success(next ? "Customer activated" : "Customer deactivated");
      await load();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function membershipPost(body, message) {
    if (membershipBusyRef.current) return false;

    membershipBusyRef.current = true;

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
      if (!res.ok) throw new Error(payload.error || "Membership action failed");
      if (payload.success === false) {
        throw new Error(
          payload.failures?.[0]?.error || "Membership action failed",
        );
      }
      toast.success(message);
      await load();
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      membershipBusyRef.current = false;
    }
  }

  /* A shared term renews with its group; a solo one through the enrolment form. */
  async function renewMembership(membership) {
    if (membership.sharedRunId) {
      const query = new URLSearchParams({
        planId: membership.planId,
        members: "shared",
        groupId: membership.groupId || membership.sharedRunId,
        renew: membership.sharedRunId,
      });
      router.push(`/business/membership?${query}`);
      return;
    }

    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch("/api/business/membership", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to load plans");
      renewalKeyRef.current = makeRequestKey();
      setRenewing({ membership, plans: payload.plans || [], groups: payload.groups || [] });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function saveRenewal({ planId, paymentType, groupId, amountPaid }) {
    setMembershipBusy(renewing.membership.id);
    const succeeded = await membershipPost(
      {
        action: "enroll",
        planId,
        customerIds: [customer.id],
        paymentType,
        groupId: groupId || undefined,
        amountPaid,
        idempotencyKey: renewalKeyRef.current,
      },
      "Membership renewed",
    );
    setMembershipBusy("");
    if (succeeded) setRenewing(null);
  }

  async function confirmWithdraw() {
    const membership = pendingWithdraw;
    if (!membership) return;
    setMembershipBusy(membership.id);
    await membershipPost(
      { action: "withdraw", membershipId: membership.id },
      "Withdrawn from shared membership",
    );
    setMembershipBusy("");
    setPendingWithdraw(null);
  }

  function cancelMembership(membership) {
    setPendingCancel(membership);
  }

  function deleteMembership(membership) {
    setPendingDelete(membership);
  }

  async function saveCollectDue({ amount, paymentType }) {
    if (!dueFor) return;
    setMembershipBusy(dueFor.id);
    const succeeded = await membershipPost(
      { action: "collect-due", membershipId: dueFor.id, amount, paymentType },
      "Payment recorded",
    );
    setMembershipBusy("");
    if (succeeded) setDueFor(null);
  }

  function openTopup(membership) {
    setTopup(membership);
    setTopupAmount("");
    setTopupPayment("manual");
  }

  async function confirmCancelMembership() {
    const membership = pendingCancel;
    if (!membership) return;
    setMembershipBusy(membership.id);
    await membershipPost(
      { action: "cancel", membershipId: membership.id },
      "Membership cancelled",
    );
    setMembershipBusy("");
    setPendingCancel(null);
  }

  async function confirmDeleteMembership() {
    const membership = pendingDelete;
    if (!membership) return;
    setMembershipBusy(membership.id);
    await membershipPost(
      { action: "delete-membership", membershipId: membership.id },
      "Duplicate membership deleted",
    );
    setMembershipBusy("");
    setPendingDelete(null);
  }

  async function saveTopup(event) {
    event.preventDefault();
    const amount = Number(topupAmount || 0);
    if (!topup || amount <= 0)
      return toast.error("Enter a valid top-up amount");
    setMembershipBusy(topup.id);
    const succeeded = await membershipPost(
      {
        action: "add-contribution",
        membershipId: topup.id,
        amount,
        paymentType: topupPayment,
      },
      "Membership credit added",
    );
    setMembershipBusy("");
    if (succeeded) setTopup(null);
  }

  if (loading)
    return (
      <ListSkeleton />
    );
  if (!detail)
    return (
      <div className="p-6">
        <Button
          variant="outline"
          onClick={() => goBackInApp("/business/customers")}
        >
          Back to customers
        </Button>
      </div>
    );

  const customer = detail.customer;
  const memberships = detail.memberships || [];
  const activeMemberships = memberships.filter(
    (membership) => statusOf(membership) !== "cancelled",
  );
  const cancelledMemberships = memberships.filter(
    (membership) => statusOf(membership) === "cancelled",
  );
  const activeMembership = activeMemberships.find(
    (membership) => statusOf(membership) === "active",
  );
  const initials = (customer.name || customer.phone || "?")
    .slice(0, 1)
    .toUpperCase();
  const phone = normalizePhone(customer.phone) || "";
  const orders = detail.orders || [];
  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedOrders = orders.slice(startIndex, startIndex + pageSize);

  return (
    <div className="w-full min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/business/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Customers
        </Link>
      </div>

      <CustomerProfileCard
        customer={customer}
        editing={editing}
        setEditing={setEditing}
        form={form}
        setForm={setForm}
        initials={initials}
        phone={phone}
        membershipEnabled={membershipEnabled}
        activeMembership={activeMembership}
        saving={saving}
        save={save}
        startEditing={startEditing}
        toggleActive={toggleActive}
        onShowQr={qrEnabled ? () => setQrOpen(true) : null}
      />

      {qrEnabled && (
        <CustomerQrModal
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          customer={customer}
          business={business}
          membership={membershipEnabled ? activeMembership : null}
        />
      )}

      <CustomerMetrics
        customer={customer}
        detail={detail}
        walletEnabled={walletEnabled}
        membershipEnabled={membershipEnabled}
      />

      {(() => {
        const tabs = [
          membershipEnabled && ["membership", "Membership", Crown],
          walletEnabled && ["wallet", "Wallet", Wallet],
          ["orders", "Recent orders", ReceiptText],
        ].filter(Boolean);
        const current = tabs.some(([key]) => key === tab) ? tab : tabs[0][0];
        const trigger = "flex-1 gap-1.5 text-xs sm:flex-none sm:text-sm";

        return (
          <Tabs value={current} onValueChange={setTab} className="mt-4 sm:mt-5">
            <TabsList aria-label="Customer details" className="flex h-auto w-full justify-start overflow-x-auto sm:inline-flex sm:w-auto">
              {tabs.map(([key, label, Icon]) => (
                <TabsTrigger key={key} value={key} className={trigger}>
                  <Icon className="h-4 w-4" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>

            {membershipEnabled && (
              <TabsContent value="membership" className="mt-3">
                <CustomerMemberships
                  id={id}
                  router={router}
                  memberships={memberships}
                  activeMemberships={activeMemberships}
                  cancelledMemberships={cancelledMemberships}
                  membershipBusy={membershipBusy}
                  renewMembership={renewMembership}
                  openTopup={openTopup}
                  openCollectDue={setDueFor}
                  withdrawMembership={setPendingWithdraw}
                  cancelMembership={cancelMembership}
                  deleteMembership={deleteMembership}
                  showCancelledMemberships={showCancelledMemberships}
                  setShowCancelledMemberships={setShowCancelledMemberships}
                  expandedCancelledMembershipId={expandedCancelledMembershipId}
                  setExpandedCancelledMembershipId={setExpandedCancelledMembershipId}
                />
              </TabsContent>
            )}

            {walletEnabled && (
              <TabsContent value="wallet" className="mt-3">
                <WalletHistory detail={detail} />
              </TabsContent>
            )}

            <TabsContent value="orders" className="mt-3">
              <CustomerOrders
                id={id}
                detail={detail}
                orders={orders}
                paginatedOrders={paginatedOrders}
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                setCurrentPage={setCurrentPage}
                setPageSize={setPageSize}
              />
            </TabsContent>
          </Tabs>
        );
      })()}

      {dueFor && (
        <CollectDueDialog
          membership={{ ...dueFor, customerName: dueFor.customerName || customer?.name, customerPhone: customer?.phone }}
          busy={membershipBusy === dueFor.id}
          onCancel={() => setDueFor(null)}
          onConfirm={saveCollectDue}
        />
      )}

      {renewing && (
        <EnrollDialog
          open
          renewing={{
            ...renewing.membership,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
          }}
          onClose={() => setRenewing(null)}
          saving={membershipBusy === renewing.membership.id}
          plans={renewing.plans}
          groups={renewing.groups}
          onSubmit={saveRenewal}
        />
      )}

      <MembershipDialogs
        topup={topup}
        setTopup={setTopup}
        membershipBusy={membershipBusy}
        saveTopup={saveTopup}
        topupAmount={topupAmount}
        setTopupAmount={setTopupAmount}
        topupPayment={topupPayment}
        setTopupPayment={setTopupPayment}
        pendingCancel={pendingCancel}
        setPendingCancel={setPendingCancel}
        confirmCancelMembership={confirmCancelMembership}
        pendingWithdraw={pendingWithdraw}
        setPendingWithdraw={setPendingWithdraw}
        confirmWithdraw={confirmWithdraw}
        pendingDelete={pendingDelete}
        setPendingDelete={setPendingDelete}
        confirmDeleteMembership={confirmDeleteMembership}
      />
    </div>
  );
}

"use client";

import { BackBar, BackLink } from "@/components/common/back-link";
import { Crown, HandCoins, ReceiptText, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { normalizePhone } from "@/lib/core/phone";
import { goBackInApp } from "@/lib/business/navigation";
import { useTenantStore } from "@/lib/business/tenant-store";
import { CustomerProfileCard } from "@/components/business/customer-detail/profile-card";
import { CustomerMetrics } from "@/components/business/customer-detail/metrics";
import { OutstandingHistory } from "@/components/business/customer-detail/outstanding-history";
import { CollectOutstandingDialog } from "@/components/business/customer-detail/collect-outstanding-dialog";
import { CustomerMemberships } from "@/components/business/customer-detail/memberships-card";
import { CustomerOrders } from "@/components/business/customer-detail/orders-card";
import { WalletHistory } from "@/components/business/customer-detail/wallet-history";
import { statusOf } from "@/components/business/customer-detail/format";
import { CustomerQrModal } from "@/components/common/customer-qr-modal";
import ListSkeleton from "@/components/common/list-skeleton";
import { useConfirm } from "@/components/ui/use-confirm";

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
  const [confirm, confirmDialog] = useConfirm();
  const [qrOpen, setQrOpen] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const business = useTenantStore((state) => state.tenant);

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", gstin: "", legalName: "" });
  const [showCancelledMemberships, setShowCancelledMemberships] =
    useState(false);
  /* In the URL, so coming back to this page shows the same tab. */
  const tab = searchParams.get("tab") || "membership";
  const setTab = (next) => router.replace(`/business/customers/${id}?tab=${next}`, { scroll: false });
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
        gstin: payload.customer.gstin || "",
        legalName: payload.customer.legalName || "",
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
      gstin: customer.gstin || "",
      legalName: customer.legalName || "",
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

  async function deleteCustomer() {
    const c = detail.customer;
    const lost = [];
    if (Number(c.walletBalance) > 0) lost.push(`wallet balance of ₹${Number(c.walletBalance)}`);
    if ((detail.memberships || []).some((m) => statusOf(m) === "active")) lost.push("their active membership");
    const warning = `This permanently deletes ${c.name || c.phone} along with their wallet history, memberships, coupons and outstanding records${lost.length ? ` (including ${lost.join(" and ")})` : ""}. Past orders are kept but will no longer be linked to this customer. This cannot be undone.`;
    if (!(await confirm({ title: "Delete this customer?", message: warning, confirmText: "Delete customer" }))) return;
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch(`/api/business/customers/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Unable to delete customer");
      toast.success("Customer deleted");
      router.replace("/business/customers");
    } catch (error) {
      toast.error(error.message);
    }
  }

  if (loading)
    return (
      <ListSkeleton />
    );
  if (!detail)
    return (
      <div className="p-6">
        <BackLink onClick={() => goBackInApp("/business/customers")}>Customers</BackLink>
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
      <BackBar href="/business/customers" onRefresh={load}>Customers</BackBar>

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
        onDelete={deleteCustomer}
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
        onCollectOutstanding={() => setCollectOpen(true)}
      />

      <CollectOutstandingDialog
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        customer={customer}
        onDone={load}
      />

      {(() => {
        const tabs = [
          membershipEnabled && ["membership", "Membership", Crown],
          walletEnabled && ["wallet", "Wallet", Wallet],
          ["outstanding", "Outstanding", HandCoins],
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
                  showCancelledMemberships={showCancelledMemberships}
                  setShowCancelledMemberships={setShowCancelledMemberships}
                />
              </TabsContent>
            )}

            {walletEnabled && (
              <TabsContent value="wallet" className="mt-3">
                <WalletHistory detail={detail} />
              </TabsContent>
            )}

            <TabsContent value="outstanding" className="mt-3">
              <OutstandingHistory id={id} detail={detail} />
            </TabsContent>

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
      {confirmDialog}
    </div>
  );
}

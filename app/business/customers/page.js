"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Contact, Crown, FileUp, HandCoins, ImportIcon, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import Modal from "@/components/ui/modal";
import DataList from "@/components/common/data-list";
import FilterPanel from "@/components/common/filter-panel";
import FormField from "@/components/common/form-field";
import SearchInput from "@/components/common/search-input";
import StatCard from "@/components/common/stat-card";
import { ImportDialog } from "@/components/business/customers/import/import-dialog";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";
import { CustomerCard, customerColumns, formatDate } from "@/components/business/customers/customer-list";
import { useTenantStore } from "@/lib/business/tenant-store";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

export default function BusinessCustomersPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const term = useDebouncedValue(search);
  const [fetching, setFetching] = useState(false);
  const latest = useLatestRequest();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState("");
  const [membershipFilter, setMembershipFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [outstandingOnly, setOutstandingOnly] = useState(false);
  const walletEnabled = useWalletEnabled();
  const [walletOnly, setWalletOnly] = useState(false);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const wantsAdd = searchParams.get("add") === "1";
  const [addConsumed, setAddConsumed] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [saving, setSaving] = useState(false);

  /* Membership management inside the detail dialog */
  const [membershipBusy, setMembershipBusy] = useState("");
  const [topup, setTopup] = useState(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [topupPayment, setTopupPayment] = useState("manual");

  /* Applying a coupon code on the customer's behalf */
  const [couponCode, setCouponCode] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const enabledModules = useTenantStore((state) =>
    Array.isArray(state.tenant?.enabledModules)
      ? state.tenant.enabledModules
      : [],
  );

  const [permissions, setPermissions] = useState(null);

  const openAddRef = useRef(() => setShowAdd(true));
  openAddRef.current = () => setShowAdd(true);

  useEffect(() => {
    const action = {
      label: "New Customer",
      onClick: () => openAddRef.current(),
      disabled: loading,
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
  }, [loading]);

  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    fetch("/api/business/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!payload?.user) return;

        setPermissions(
          Array.isArray(payload.user.permissions)
            ? payload.user.permissions
            : [],
        );
      })
      .catch(() => {
        setPermissions([]);
      });
  }, []);

  /*
   * Consume ?add=1 once, then remove it from the URL.
   */
  useEffect(() => {
    if (!wantsAdd || addConsumed) return;

    setShowAdd(true);
    setAddConsumed(true);

    const params = new URLSearchParams(searchParams.toString());

    params.delete("add");

    const query = params.toString();

    router.replace(
      query ? `/business/customers?${query}` : "/business/customers",
      { scroll: false },
    );
  }, [wantsAdd, addConsumed, searchParams, router]);

  const customerQuery = useCallback(
    (withPagination = true) => {
      const params = new URLSearchParams({ q: term });

      if (withPagination) {
        params.set("page", String(page));
        params.set("limit", String(pageSize));
      }

      if (statusFilter) params.set("status", statusFilter);

      if (membershipFilter) {
        params.set("membership", membershipFilter);
      }

      if (sourceFilter) params.set("source", sourceFilter);

      if (outstandingOnly) params.set("outstanding", "1");

      if (walletOnly && walletEnabled) params.set("wallet", "1");

      return params.toString();
    },
    [term, page, pageSize, statusFilter, membershipFilter, sourceFilter, outstandingOnly, walletOnly, walletEnabled],
  );

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");
    const isCurrent = latest();
    setFetching(true);

    try {
      const res = await fetch(`/api/business/customers?${customerQuery()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) {
        throw new Error(payload.error || "Failed to load");
      }

      if (!isCurrent()) return;

      setData(payload);
      setLoadError("");
      setTotal(Number(payload.total) || 0);
      setTotalPages(Math.max(Number(payload.totalPages) || 1, 1));
    } catch (error) {
      if (!isCurrent()) return;
      setLoadError(error.message);
      toast.error(error.message);
    } finally {
      if (isCurrent()) {
        setLoading(false);
        setFetching(false);
      }
    }
  }, [customerQuery, latest]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function changePage(nextPage) {
    setPage(Math.max(1, Math.min(nextPage, totalPages)));
  }

  function filterBy(setter) {
    return (value) => {
      setter(value);
      setPage(1);
    };
  }

  /*
   * The stat cards are one choice: picking one clears the others, picking the
   * one already on (or Total) goes back to all customers.
   */
  function pickStat(stat) {
    const on =
      (stat === "wallet" && walletOnly) ||
      (stat === "member" && membershipFilter === "member") ||
      (stat === "outstanding" && outstandingOnly);

    setWalletOnly(!on && stat === "wallet");
    setOutstandingOnly(!on && stat === "outstanding");
    setMembershipFilter(!on && stat === "member" ? "member" : membershipFilter === "member" ? "" : membershipFilter);
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("");
    setMembershipFilter("");
    setSourceFilter("");
    setOutstandingOnly(false);
    setWalletOnly(false);
    setPage(1);
  }

  async function addCustomer(event) {
    event.preventDefault();

    setAdding(true);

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

      if (!res.ok) {
        throw new Error(payload.error || "Failed to add");
      }

      toast.success("Customer added");

      setForm({ name: "", phone: "", email: "" });
      setShowAdd(false);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  }

  async function exportCustomers() {
    let rows = visibleCustomers;

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/customers?${customerQuery(false)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (res.ok) {
        const payload = await res.json();

        if (Array.isArray(payload.customers)) {
          rows = payload.customers;
        }
      }
    } catch {
      rows = visibleCustomers;
    }

    const columns = [
      ["Name", (customer) => customer.name || ""],
      ["Phone", (customer) => customer.phone || ""],
      ["Email", (customer) => customer.email || ""],
      ["Membership", (customer) => customer.membershipName || ""],
      [
        "Last seen",
        (customer) => formatDate(customer.lastSeenAt || customer.createdAt),
      ],
      ["Orders", (customer) => customer.ordersCount || 0],
      ["Lifetime spend", (customer) => customer.lifetimeSpend || 0],
      ...(walletEnabled
        ? [
            ["Wallet balance", (customer) => customer.walletBalance || 0],
            ["Points", (customer) => customer.points || 0],
          ]
        : []),
    ];

    const escapeCsv = (value) => `"${String(value).replaceAll('"', '""')}"`;

    const csv = [
      columns.map(([label]) => escapeCsv(label)).join(","),
      ...rows.map((customer) =>
        columns.map(([, value]) => escapeCsv(value(customer))).join(","),
      ),
    ].join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8",
      }),
    );

    const link = document.createElement("a");

    link.href = url;
    link.download = "customers.csv";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const stats = data?.stats || {};
  const visibleCustomers = data?.customers || [];

  const hasFilters = Boolean(
    search || statusFilter || membershipFilter || sourceFilter || outstandingOnly || (walletEnabled && walletOnly),
  );

  return (
    <div className="w-full min-w-0">
      {/* Stats */}
      <div className={`mb-4 grid grid-cols-2 gap-2 sm:mb-5 sm:gap-3 ${walletEnabled ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {/* Every stat is a filter: click to list just those customers, click again to go back to all. */}
        <StatCard
          icon={UserRound}
          label="Total"
          value={stats.total || 0}
          onClick={() => pickStat(null)}
        />

        {walletEnabled && (
          <StatCard
            icon={Wallet}
            label="Wallets"
            value={stats.walletHolders || 0}
            active={walletOnly}
            onClick={() => pickStat("wallet")}
          />
        )}

        <StatCard
          icon={Crown}
          label="Membership club"
          value={stats.members || 0}
          active={membershipFilter === "member"}
          onClick={() => pickStat("member")}
        />

        <StatCard
          icon={HandCoins}
          label="Outstanding"
          value={`₹${Number(stats.outstandingTotal || 0).toLocaleString("en-IN")} (${stats.outstandingCustomers || 0})`}
          valueClassName={stats.outstandingTotal > 0 ? "text-danger" : "text-foreground"}
          active={outstandingOnly}
          onClick={() => pickStat("outstanding")}
        />
      </div>

      {/* Search, filters and export */}
      <div className="mb-4 flex items-center gap-2 sm:mb-5">
        <SearchInput
          busy={fetching || search !== term}
          value={search}
          onChange={filterBy(setSearch)}
          placeholder="Search name, phone or email..."
          label="Search customers"
        />

        <FilterPanel
          onClear={clearFilters}
          canClear={hasFilters}
          filters={[
            {
              id: "status",
              label: "Status",
              value: statusFilter,
              onChange: filterBy(setStatusFilter),
              options: [["", "All statuses"], ["active", "Active"], ["inactive", "Inactive"]],
            },
            {
              id: "membership",
              label: "Membership",
              value: membershipFilter,
              onChange: filterBy(setMembershipFilter),
              options: [["", "All memberships"], ["member", "Members"], ["none", "Non-members"]],
            },
            {
              id: "source",
              label: "Source",
              value: sourceFilter,
              onChange: filterBy(setSourceFilter),
              options: [
                ["", "All sources"],
                ["order", "Orders"],
                ["booking", "Bookings"],
                ["signup", "Signed up"],
                ["walkin", "Added manually"],
              ],
            },
          ]}
        />

        <Button
          type="button"
          variant="secondary"
          onClick={() => setImportOpen(true)}
          aria-label="Import customers"
          className="h-11 w-11 shrink-0 gap-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
        >
          <ImportIcon className="h-4 w-4" />
          <span className="hidden sm:inline">Import</span>
        </Button>

        <Button
          type="button"
          variant="secondary"
          onClick={exportCustomers}
          aria-label="Export customers"
          className="h-11 w-11 shrink-0 gap-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
        >
          <FileUp className="h-4 w-4" />
          <span className="hidden sm:inline">Export</span>
        </Button>
      </div>

      <DataList
        columns={walletEnabled ? customerColumns : customerColumns.filter((column) => column.key !== "wallet")}
        rows={visibleCustomers}
        loading={loading}
        error={loadError}
        renderCard={(customer) => <CustomerCard customer={customer} walletEnabled={walletEnabled} />}
        onRowClick={(customer) => router.push(`/business/customers/${customer.id}`)}
        itemLabel="customers"
        pagination={{
          page,
          totalPages,
          totalItems: total,
          pageSize,
          onPageChange: changePage,
          onPageSizeChange: (size) => {
            setPageSize(size);
            setPage(1);
          },
        }}
        empty={{
          icon: Contact,
          title: hasFilters ? "No matching customers" : "No customers yet",
          description: hasFilters
            ? "Try a different search or clear the filters."
            : "Customers appear here automatically with their first order or booking.",
        }}
      />

      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onImported={load} />

      {/* Add customer dialog */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        maxWidth="max-w-md"
        title="Add customer"
        description="Walk-in customers can be added manually."
        saving={adding}
        saveType="submit"
        formId="add-customer-form"
        saveLabel="Add customer"
      >
        <AsyncSubmitForm
          id="add-customer-form"
          onSubmit={addCustomer}
          className="space-y-4"
        >
          <FormField label="Name" htmlFor="customer-name" required>
            <Input
              id="customer-name"
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              placeholder="Customer name"
              required
            />
          </FormField>

          <FormField label="Phone" htmlFor="customer-phone" required>
            <PhoneInput
              id="customer-phone"
              value={form.phone}
              onChange={(phone) => setForm({ ...form, phone })}
              required
            />
          </FormField>
        </AsyncSubmitForm>
      </Modal>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ReceiptText, Search, RefreshCcw, MessageCircle, ExternalLink, XCircle, Crown, Printer } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import PrintInvoiceButton, { printInvoice } from "@/components/print/print-invoice-button";

import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import { withInvoiceReturnTo } from "@/lib/orders/invoice-share";
import { buildWhatsAppUrl } from "@/lib/core/phone";
import ListSkeleton from "@/components/common/list-skeleton";
import SearchInput from "@/components/common/search-input";
import SelectField from "@/components/common/select-field";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function BusinessInvoicesPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(
    async (q = "", status = "", nextPage = page, nextLimit = pageSize) => {
      const token = localStorage.getItem("indocia-token");

      try {
        const params = new URLSearchParams();

        if (q) params.set("q", q);
        if (status) params.set("status", status);
        params.set("page", String(nextPage));
        params.set("limit", String(nextLimit));

        const res = await fetch(`/api/business/invoices?${params}`, {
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
    },
    [],
  );

  useEffect(() => {
    load(search, statusFilter, page, pageSize);
  }, [load, search, statusFilter, page, pageSize]);

  if (loading) {
    return (
      <ListSkeleton />
    );
  }

  if (data && !data.hasInvoices) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <ReceiptText className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Invoices</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Automatic invoices are available on the Business plan and above.
        </p>
        <Link href={featureUpgradeHref("invoices")}>
          <Button className="mt-5 bg-primary text-primary-foreground">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const invoices = data?.invoices || [];

  const resolveShareUrl = async (invoice) => {
    const token = localStorage.getItem("indocia-token");

    const res = await fetch(`/api/business/invoices/${invoice.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const payload = await res.json();

    if (!res.ok) throw new Error(payload.error || "Failed");

    return { url: `${window.location.origin}${payload.shareUrl}`, tenant: payload.tenant };
  };

  const shareInvoice = async (invoice) => {
    try {
      const { url, tenant } = await resolveShareUrl(invoice);

      const message = [
        `🧾 *Invoice ${invoice.number}* from ${tenant?.name || "our store"}`,
        ``,
        `💰 Total: ${inr(invoice.total)}`,
        ``,
        `🔗 View / download: ${url}`,
      ].join("\n");

      window.open(
        buildWhatsAppUrl(invoice.customer?.phone, message),
        "_blank",
        "noopener,noreferrer",
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openInvoice = async (invoice) => {
    try {
      const { url } = await resolveShareUrl(invoice);

      window.location.assign(withInvoiceReturnTo(url));
    } catch (error) {
      toast.error(error.message);
    }
  };

  const columns = [
    {
      key: "invoice",
      header: "Invoice",
      cell: (invoice) => (
        <div className="flex flex-wrap items-center gap-2 font-semibold">
          {invoice.number}
          {invoice.status === "cancelled" && (
            <StatusBadge tone="danger">
              <XCircle className="h-3 w-3" />
              Cancelled
            </StatusBadge>
          )}
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (invoice) => (
        <>
          <div>{invoice.customer?.name || "Customer"}</div>
          <div className="text-xs text-muted-foreground">{invoice.customer?.phone || "-"}</div>
        </>
      ),
    },
    {
      key: "issued",
      header: "Issued",
      className: "text-xs text-muted-foreground",
      cell: (invoice) =>
        invoice.issuedAt
          ? new Date(invoice.issuedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
          : "-",
    },
    {
      key: "total",
      header: "Total",
      className: "text-right",
      cell: (invoice) => (
        <>
          <div className="font-semibold">{inr(invoice.total)}</div>
          <div className="text-[10px] capitalize text-muted-foreground">{invoice.mode || "order"}</div>
        </>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (invoice) => (
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => shareInvoice(invoice)}>
            <MessageCircle className="h-3.5 w-3.5" />
            Share
          </Button>
          <PrintInvoiceButton invoiceId={invoice.id} />
          <Button size="sm" variant="ghost" onClick={() => openInvoice(invoice)} aria-label="Open invoice view">
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {data?.summary?.count || 0} issued · {inr(data?.summary?.amount)}{" "}
            total billed
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => load(search, statusFilter, page, pageSize)}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* FILTERS */}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          load(search, statusFilter, 1, pageSize);
        }}
      >
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Number or phone"
          label="Search invoices"
          className="max-w-xs"
        />

        <SelectField
          ariaLabel="Filter by status"
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value);
            setPage(1);
          }}
          options={[["", "All statuses"], ["issued", "Issued"], ["cancelled", "Cancelled"]]}
        />

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setSearch("");
            setStatusFilter("");
            setPage(1);
          }}
        >
          Clear
        </Button>
      </form>

      {/* LIST */}
      <DataList
        columns={columns}
        rows={invoices}
        rowActions={(invoice) => [
          { label: "Share", icon: MessageCircle, onSelect: () => shareInvoice(invoice) },
          { label: "Print", icon: Printer, onSelect: () => printInvoice(invoice.id) },
          { label: "Open invoice", icon: ExternalLink, onSelect: () => openInvoice(invoice) },
        ]}
        itemLabel="invoices"
        empty={{
          icon: ReceiptText,
          title: search || statusFilter ? "No matching invoices" : "No invoices yet",
          description: "Invoices are created automatically when an order is marked completed.",
        }}
        pagination={{
          page: data?.page || page,
          totalPages: data?.totalPages || 1,
          totalItems: data?.total || 0,
          pageSize,
          onPageChange: setPage,
          onPageSizeChange: (size) => {
            setPageSize(size);
            setPage(1);
          },
        }}
      />
    </div>
  );
}

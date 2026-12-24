"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ReceiptText, RefreshCcw, MessageCircle, ExternalLink, XCircle, Crown, Printer, Download, Ban, FileCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { printInvoice } from "@/components/print/print-invoice-button";

import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import { buildWhatsAppUrl } from "@/lib/core/phone";
import ListSkeleton from "@/components/common/list-skeleton";
import SearchInput from "@/components/common/search-input";
import SelectField from "@/components/common/select-field";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import StatCard from "@/components/common/stat-card";
import { Input } from "@/components/ui/input";
import InvoiceActionDialog from "@/components/business/invoices/invoice-action-dialog";
import { docTitle } from "@/components/invoice/gst-sections";
import { DOC_TYPE_LABELS } from "@/lib/orders/gst/doc-type";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function BusinessInvoicesPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [dialog, setDialog] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const term = useDebouncedValue(search);
  const [fetching, setFetching] = useState(false);
  const latest = useLatestRequest();

  const load = useCallback(
    async (q = "", status = "", nextPage = page, nextLimit = pageSize, filters = {}) => {
      const token = localStorage.getItem("indocia-token");
      const isCurrent = latest();
      setFetching(true);

      try {
        const params = new URLSearchParams();

        if (q) params.set("q", q);
        if (status) params.set("status", status);
        if (filters.docType) params.set("docType", filters.docType);
        if (filters.from) params.set("from", filters.from);
        if (filters.to) params.set("to", filters.to);
        params.set("page", String(nextPage));
        params.set("limit", String(nextLimit));

        const res = await fetch(`/api/business/invoices?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const payload = await res.json();

        if (!res.ok) throw new Error(payload.error || "Failed to load");

        if (isCurrent()) setData(payload);
      } catch (error) {
        if (isCurrent()) toast.error(error.message);
      } finally {
        if (isCurrent()) {
          setLoading(false);
          setFetching(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    load(term, statusFilter, page, pageSize, { docType: typeFilter, from, to });
  }, [load, term, statusFilter, page, pageSize, typeFilter, from, to]);

  const reload = () => load(search, statusFilter, page, pageSize, { docType: typeFilter, from, to });

  const exportCsv = async (report) => {
    if (!from || !to) {
      toast.error("Choose a from and to date to export");
      return;
    }

    try {
      const res = await fetch(`/api/business/invoices/export?${new URLSearchParams({ from, to, report })}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}` },
      });

      if (!res.ok) throw new Error((await res.json()).error || "Export failed");

      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");

      link.href = url;
      link.download = `${report === "rates" ? "gst-rate-summary" : "sales-register"}-${from}-to-${to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const downloadPdf = async (invoice) => {
    try {
      const res = await fetch(`/api/business/invoices/${encodeURIComponent(invoice.id)}/pdf`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("indocia-token")}` },
      });

      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not create the PDF");

      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");

      link.href = url;
      link.download = `${String(invoice.number || invoice.id).replace(/[^A-Za-z0-9._-]+/g, "-")}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error.message);
    }
  };

  if (loading) {
    return (
      <ListSkeleton />
    );
  }

  /* The page belongs to the Invoices feature; opened by link without it, show the upgrade card. */
  if (data?.hasInvoices === false) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <ReceiptText className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Invoices</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          GST tax invoices, bills of supply, credit notes and exports are part of the Invoices feature. Receipts for each sale
          are still printed from the register.
        </p>
        <Link href={featureUpgradeHref("invoices")}>
          <Button variant="primary" className="mt-5">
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

  /* Opens in a new tab; the tab is opened from the click so pop-up blockers allow it. */
  const openInvoice = async (invoice) => {
    const tab = window.open("", "_blank");

    if (!tab) {
      toast.error("Allow pop-ups to open the invoice");
      return;
    }

    try {
      const { url } = await resolveShareUrl(invoice);

      tab.location.href = url;
    } catch (error) {
      tab.close();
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
          <StatusBadge tone={invoice.docType === "tax_invoice" ? "primary" : invoice.docType === "credit_note" ? "warning" : "neutral"}>
            {docTitle(invoice)}
          </StatusBadge>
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
          <div className="font-semibold">{invoice.docType === "credit_note" ? "-" : ""}{inr(invoice.total)}</div>
          {Number(invoice.cgst) + Number(invoice.sgst) + Number(invoice.igst) > 0 && (
            <div className="text-[10px] text-muted-foreground">
              GST {inr(Number(invoice.cgst) + Number(invoice.sgst) + Number(invoice.igst))}
            </div>
          )}
          <div className="text-[10px] capitalize text-muted-foreground">{invoice.mode || "order"}</div>
        </>
      ),
    },
    { key: "actions", header: "Actions", className: "text-right" },
  ];

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={ReceiptText} label="Documents issued" value={data?.summary?.count || 0} />
          <StatCard label="Total billed" value={inr(data?.summary?.amount)} />
          <StatCard label="Taxable value" value={inr(data?.summary?.taxable)} />
          <StatCard label="GST collected" value={inr(data?.summary?.gst)} />
        </div>

        <Button variant="outline" size="sm" onClick={reload}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>


      {/* FILTERS */}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          load(search, statusFilter, 1, pageSize, { docType: typeFilter, from, to });
        }}
      >
        <SearchInput
          busy={fetching || search !== term}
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

        <SelectField
          ariaLabel="Filter by type"
          value={typeFilter}
          onChange={(value) => {
            setTypeFilter(value);
            setPage(1);
          }}
          options={[["", "All types"], ...Object.entries(DOC_TYPE_LABELS)]}
        />

        <Input type="date" aria-label="From date" className="w-auto" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <Input type="date" aria-label="To date" className="w-auto" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setSearch("");
            setStatusFilter("");
            setTypeFilter("");
            setFrom("");
            setTo("");
            setPage(1);
          }}
        >
          Clear
        </Button>

        {data?.canExport && (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => exportCsv("register")}>
              <Download className="mr-2 h-4 w-4" />
              Sales register
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => exportCsv("rates")}>
              <Download className="mr-2 h-4 w-4" />
              GST summary
            </Button>
          </>
        )}
      </form>

      {/* LIST */}
      <DataList
        columns={columns}
        rows={invoices}
        rowActions={(invoice) => [
          { label: "Share", icon: MessageCircle, onSelect: () => shareInvoice(invoice) },
          { label: "Print", icon: Printer, onSelect: () => printInvoice(invoice.id) },
          { label: "Download PDF", icon: Download, onSelect: () => downloadPdf(invoice) },
          { label: "Open invoice", icon: ExternalLink, onSelect: () => openInvoice(invoice) },
          ...(invoice.status === "issued" && (invoice.docType === "receipt" || invoice.docType === "bill_of_supply")
            ? [{ label: "Issue tax invoice", icon: FileCheck, onSelect: () => setDialog({ action: "convert", invoice }) }]
            : []),
          ...(invoice.status === "issued" && invoice.docType !== "credit_note"
            ? [{ label: "Cancel", icon: Ban, onSelect: () => setDialog({ action: "cancel", invoice }) }]
            : []),
        ]}
        itemLabel="invoices"
        empty={{
          icon: ReceiptText,
          title: search || statusFilter ? "No matching invoices" : "No invoices yet",
          description: "Invoices, bills and receipts are created automatically when an order is marked completed.",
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

      <InvoiceActionDialog
        action={dialog?.action}
        invoice={dialog?.invoice}
        onClose={() => setDialog(null)}
        onDone={() => {
          setDialog(null);
          reload();
        }}
      />
    </div>
  );
}

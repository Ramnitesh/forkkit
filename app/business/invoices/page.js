"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ReceiptText, RefreshCcw, MessageCircle, ExternalLink, XCircle, Crown, Printer, Download, Ban, FileCheck, BellRing, Wallet, CalendarClock, Calculator } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { printInvoice } from "@/components/print/print-invoice-button";

import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import { buildWhatsAppUrl } from "@/lib/core/phone";
import ListSkeleton from "@/components/common/list-skeleton";
import SearchInput from "@/components/common/search-input";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import StatCard from "@/components/common/stat-card";
import FilterPanel from "@/components/common/filter-panel";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import DateRangeFilter from "@/components/common/date-range-filter";
import { rangeDays } from "@/components/business/orders/date-range";
import GstSummaryPanel from "@/components/business/invoices/gst-summary-panel";
import InvoiceActionDialog from "@/components/business/invoices/invoice-action-dialog";
import { docTitle } from "@/components/invoice/gst-sections";
import { DOC_TYPE_LABELS } from "@/lib/orders/gst/doc-type";
import { useTenantStore } from "@/lib/business/tenant-store";
import { useDebouncedValue, useLatestRequest } from "@/hooks/use-search";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function BusinessInvoicesPage() {
  /* A salon or other service business has no pickup or delivery to show. */
  const isServiceBusiness = useTenantStore((state) => state.isSalon);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [showMonthly, setShowMonthly] = useState(false);
  const [range, setRange] = useState({ key: "all", from: null, to: null });
  const [dialog, setDialog] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  /* The invoice API takes whole days (YYYY-MM-DD), both ends included. */
  const { from, to } = useMemo(() => rangeDays(range.from, range.to), [range]);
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
        if (filters.payment) params.set("payment", filters.payment);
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
    load(term, statusFilter, page, pageSize, { docType: typeFilter, payment: paymentFilter, from, to });
  }, [load, term, statusFilter, page, pageSize, typeFilter, paymentFilter, from, to]);

  const reload = () => load(search, statusFilter, page, pageSize, { docType: typeFilter, payment: paymentFilter, from, to });

  const exportCsv = async (report) => {
    if (!from || !to) {
      toast.error("Choose a date range above to export");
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

  /* A WhatsApp reminder with the amount still due, the due date and the invoice link. */
  const remindCustomer = async (invoice) => {
    try {
      const { url, tenant } = await resolveShareUrl(invoice);
      const due = invoice.payment?.due || 0;
      const dueDate = invoice.payment?.dueDate;
      const message = [
        `Hello ${invoice.customer?.name || ""},`.trim(),
        ``,
        `A friendly reminder from ${tenant?.name || "us"}: ${inr(due)} is pending on invoice ${invoice.number}${
          dueDate ? ` (due ${new Date(`${dueDate}T00:00:00`).toLocaleDateString("en-IN", { dateStyle: "medium" })})` : ""
        }.`,
        ``,
        `View the invoice: ${url}`,
        ``,
        `Thank you!`,
      ].join("\n");

      window.open(buildWhatsAppUrl(invoice.customer?.phone, message), "_blank", "noopener,noreferrer");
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

  const PAYMENT_STATUS_LABELS = { paid: "Paid", part: "Part paid", unpaid: "Unpaid", on_account: "On account" };
  const paymentTone = { paid: "success", part: "warning", unpaid: "danger", on_account: "warning" };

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
          {!isServiceBusiness && (
            <div className="text-[10px] capitalize text-muted-foreground">{invoice.mode || "order"}</div>
          )}
        </>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      cell: (invoice) => {
        const pay = invoice.payment;

        if (!pay || pay.status === "none") return <span className="text-xs text-muted-foreground">-</span>;

        return (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge tone={paymentTone[pay.status] || "neutral"}>{PAYMENT_STATUS_LABELS[pay.status]}</StatusBadge>
              {pay.overdue && <StatusBadge tone="danger">{pay.daysOverdue}d overdue</StatusBadge>}
            </div>
            {pay.due > 0 && <div className="text-xs font-semibold text-danger">{inr(pay.due)} due</div>}
            {pay.dueDate && pay.due > 0 && !pay.overdue && (
              <div className="text-[10px] text-muted-foreground">
                by {new Date(`${pay.dueDate}T00:00:00`).toLocaleDateString("en-IN", { dateStyle: "medium" })}
              </div>
            )}
          </div>
        );
      },
    },
    { key: "actions", header: "Actions", className: "text-right" },
  ];

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={ReceiptText} label="Documents issued" value={data?.summary?.count || 0} />
        <StatCard label="Total billed" value={inr(data?.summary?.amount)} />
        <StatCard label="Taxable value" value={inr(data?.summary?.taxable)} />
        <StatCard label="GST collected" value={inr(data?.summary?.gst)} />
        <StatCard label="To collect" value={inr(data?.summary?.outstanding)} />
        {Number(data?.summary?.overdueCount) > 0 && (
          <StatCard label="Overdue" value={`${data.summary.overdueCount} · ${inr(data.summary.overdueAmount)}`} />
        )}
      </div>

      <DateRangeFilter
        value={range}
        onChange={(next) => {
          setRange(next);
          setPage(1);
        }}
      />

      {/* SEARCH, FILTERS AND REPORTS */}
      <div className="flex items-center gap-2">
        <SearchInput
          busy={fetching || search !== term}
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Number or phone"
          label="Search invoices"
        />

        <FilterPanel
          onClear={() => {
            setStatusFilter("");
            setTypeFilter("");
            setPaymentFilter("");
            setRange({ key: "all", from: null, to: null });
            setPage(1);
          }}
          filters={[
            {
              id: "type",
              label: "Type",
              value: typeFilter,
              onChange: (value) => {
                setTypeFilter(value);
                setPage(1);
              },
              options: [["", "All types"], ...Object.entries(DOC_TYPE_LABELS)],
            },
            {
              id: "payment",
              label: "Payment",
              value: paymentFilter,
              onChange: (value) => {
                setPaymentFilter(value);
                setPage(1);
              },
              options: [["", "All payments"], ["open", "Money to collect"], ["overdue", "Overdue"]],
            },
            {
              id: "status",
              label: "Status",
              value: statusFilter,
              onChange: (value) => {
                setStatusFilter(value);
                setPage(1);
              },
              options: [["", "All statuses"], ["issued", "Issued"], ["cancelled", "Cancelled"]],
            },
          ]}
        />

        <Button type="button" variant="outline" size="icon" className="shrink-0" onClick={reload} disabled={fetching} aria-label="Refresh invoices" title="Refresh">
          <RefreshCcw className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`} />
        </Button>

        {data?.canExport && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" className="shrink-0">
                <Download className="mr-2 h-4 w-4" />
                Reports
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setShowMonthly((open) => !open)}>
                <Calculator className="mr-2 h-4 w-4" />
                {showMonthly ? "Hide monthly GST" : "Monthly GST"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => exportCsv("register")}>
                <Download className="mr-2 h-4 w-4" />
                Sales register (CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => exportCsv("rates")}>
                <Download className="mr-2 h-4 w-4" />
                Rate summary (CSV)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {showMonthly && <GstSummaryPanel />}

      {/* LIST */}
      <DataList
        columns={columns}
        rows={invoices}
        rowActions={(invoice) => [
          { label: "Share", icon: MessageCircle, onSelect: () => shareInvoice(invoice) },
          { label: "Print", icon: Printer, onSelect: () => printInvoice(invoice.id) },
          { label: "Download PDF", icon: Download, onSelect: () => downloadPdf(invoice) },
          { label: "Open invoice", icon: ExternalLink, onSelect: () => openInvoice(invoice) },
          ...(invoice.payment?.due > 0
            ? [
                { label: "Send reminder", icon: BellRing, onSelect: () => remindCustomer(invoice) },
                ...(invoice.payment.status === "on_account" && invoice.customerId
                  ? [{ label: "Record payment", icon: Wallet, onSelect: () => setDialog({ action: "collect", invoice }) }]
                  : []),
              ]
            : []),
          ...(invoice.status === "issued" && invoice.docType !== "credit_note"
            ? [{ label: "Set due date", icon: CalendarClock, onSelect: () => setDialog({ action: "dueDate", invoice }) }]
            : []),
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

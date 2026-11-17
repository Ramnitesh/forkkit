"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ReceiptText,
  Search,
  RefreshCcw,
  Loader2,
  MessageCircle,
  ExternalLink,
  XCircle,
  Crown,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import PrintInvoiceButton from "@/components/print/print-invoice-button";

import { featureUpgradeHref } from "@/lib/feature-upgrade";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function BusinessInvoicesPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const load = useCallback(
    async (q = "", status = "") => {
      const token = localStorage.getItem("indocia-token");

      try {
        const params = new URLSearchParams();

        if (q) params.set("q", q);
        if (status) params.set("status", status);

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
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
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
          <Button className="mt-5 bg-gradient-to-r from-orange-500 to-rose-500">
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

      const customerPhone = String(
        invoice.customer?.phone || "",
      ).replace(/\D/g, "");

      const message = [
        `🧾 *Invoice ${invoice.number}* from ${tenant?.name || "our store"}`,
        ``,
        `💰 Total: ${inr(invoice.total)}`,
        ``,
        `🔗 View / download: ${url}`,
      ].join("\n");

      const waBase = customerPhone
        ? `https://wa.me/91${customerPhone}`
        : `https://wa.me/`;

      window.open(`${waBase}?text=${encodeURIComponent(message)}`, "_blank");
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openInvoice = async (invoice) => {
    try {
      const { url } = await resolveShareUrl(invoice);

      window.open(url, "_blank");
    } catch (error) {
      toast.error(error.message);
    }
  };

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

        <Button variant="outline" size="sm" onClick={() => load(search, statusFilter)}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* FILTERS */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-56">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Number or phone"
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load(search, statusFilter)}
          />
        </div>

        <select
          className="h-9 rounded-lg border bg-white px-3 text-sm"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            load(search, e.target.value);
          }}
        >
          <option value="">All statuses</option>
          <option value="issued">Issued</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setSearch("");
            setStatusFilter("");
            load("", "");
          }}
        >
          Clear
        </Button>
      </div>

      {/* LIST */}
      <Card className="p-5">
        {!invoices.length ? (
          <div className="py-10 text-center">
            <ReceiptText className="mx-auto h-10 w-10 text-muted-foreground/30" />
            <p className="mt-3 text-sm text-muted-foreground">
              No invoices yet. Invoices are created automatically when an
              order is marked completed.
            </p>
          </div>
        ) : (
          <div className="divide-y">
            {invoices.map((invoice) => (
              <div
                key={invoice.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    {invoice.number}
                    {invoice.status === "cancelled" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        <XCircle className="h-3 w-3" />
                        Cancelled
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {invoice.customer?.name || "Customer"} ·{" "}
                    {invoice.customer?.phone || "-"} ·{" "}
                    {invoice.issuedAt
                      ? new Date(invoice.issuedAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : ""}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-sm font-bold">{inr(invoice.total)}</div>
                    <div className="text-[10px] capitalize text-muted-foreground">
                      {invoice.mode || "order"}
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => shareInvoice(invoice)}
                  >
                    <MessageCircle className="mr-1 h-3.5 w-3.5" />
                    Share
                  </Button>

                  <PrintInvoiceButton invoiceId={invoice.id} />

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openInvoice(invoice)}
                    aria-label="Open invoice view"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

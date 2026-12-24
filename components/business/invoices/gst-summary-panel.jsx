"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, FileArchive, FileJson, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import StatCard from "@/components/common/stat-card";
import { inr } from "@/components/pos/shared/pos-utils";

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("indocia-token")}` });

/* India's current month as YYYY-MM, so the panel opens on this month's figures. */
function thisMonth() {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

const DOWNLOADS = [
  { report: "accountant", label: "Accountant ZIP", icon: FileArchive, file: (month) => `gst-papers-${month}.zip`, hint: "Register, summaries, GSTR-1 file and every invoice PDF" },
  { report: "gstr1", label: "GSTR-1 file", icon: FileJson, file: (month) => `gstr1-${month.slice(5)}${month.slice(0, 4)}.json`, hint: "For the GST offline tool" },
];

/* One month of GST: totals by rate, business and consumer sales, credit notes, and what to fix before filing. */
export default function GstSummaryPanel() {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const load = useCallback(async (value) => {
    if (!/^\d{4}-\d{2}$/.test(value)) return;

    setLoading(true);

    try {
      const res = await fetch(`/api/business/invoices/gst-summary?month=${value}`, { headers: authHeaders() });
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
    load(month);
  }, [load, month]);

  const download = async ({ report, file }) => {
    setBusy(report);

    try {
      const res = await fetch(`/api/business/invoices/export?${new URLSearchParams({ report, month })}`, { headers: authHeaders() });

      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Download failed");

      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");

      link.href = url;
      link.download = file(month);
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy("");
    }
  };

  const summary = data?.summary;

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Monthly GST</h2>
          <p className="text-xs text-muted-foreground">Tax you collected in the month, after credit notes. Hand it to your accountant.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="month" aria-label="Month" className="w-auto" value={month} max={thisMonth()} onChange={(event) => setMonth(event.target.value)} />
          {data?.canExport &&
            DOWNLOADS.map((entry) => (
              <Button key={entry.report} type="button" size="sm" variant="outline" title={entry.hint} disabled={Boolean(busy)} onClick={() => download(entry)}>
                {busy === entry.report ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <entry.icon className="mr-2 h-4 w-4" />}
                {entry.label}
              </Button>
            ))}
        </div>
      </div>

      {loading && !summary ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading
        </p>
      ) : summary ? (
        <>
          {data.warnings?.length > 0 && (
            <div role="alert" className="space-y-1 rounded-lg border border-warning/40 bg-warning-surface p-3 text-sm text-warning-foreground">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" />
                Check before filing
              </p>
              <ul className="list-disc pl-6">
                {data.warnings.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Taxable value" value={inr(summary.net.taxable)} />
            <StatCard label="GST payable" value={inr(summary.net.tax)} />
            <StatCard label="Business (B2B) sales" value={`${summary.b2b.count} · ${inr(summary.b2b.total)}`} />
            <StatCard label="Credit notes" value={`${summary.creditNotes.count} · ${inr(summary.creditNotes.total)}`} />
          </div>

          {summary.byRate.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3">GST rate</th>
                    <th className="px-3 text-right">Taxable</th>
                    <th className="px-3 text-right">CGST</th>
                    <th className="px-3 text-right">SGST</th>
                    <th className="px-3 text-right">IGST</th>
                    <th className="pl-3 text-right">Total tax</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.byRate.map((row) => (
                    <tr key={row.rate} className="border-b border-border/60">
                      <td className="py-2 pr-3 font-semibold">{row.rate}%</td>
                      <td className="px-3 text-right">{inr(row.taxable)}</td>
                      <td className="px-3 text-right">{inr(row.cgst)}</td>
                      <td className="px-3 text-right">{inr(row.sgst)}</td>
                      <td className="px-3 text-right">{inr(row.igst)}</td>
                      <td className="pl-3 text-right font-semibold">{inr(row.tax)}</td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td className="py-2 pr-3">Total</td>
                    <td className="px-3 text-right">{inr(summary.net.taxable)}</td>
                    <td className="px-3 text-right">{inr(summary.net.cgst)}</td>
                    <td className="px-3 text-right">{inr(summary.net.sgst)}</td>
                    <td className="px-3 text-right">{inr(summary.net.igst)}</td>
                    <td className="pl-3 text-right">{inr(summary.net.tax)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No tax invoices in this month.</p>
          )}

          <p className="text-xs text-muted-foreground">
            {summary.documents.issued} documents issued, {summary.documents.cancelled} cancelled. Receipts ({summary.nonGst.receipts.count}) and bills of supply (
            {summary.nonGst.billsOfSupply.count}) carry no GST and are not in the figures above.
          </p>
        </>
      ) : null}
    </Card>
  );
}

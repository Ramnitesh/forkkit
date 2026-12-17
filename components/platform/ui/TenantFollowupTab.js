"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock } from "lucide-react";

import DataList from "@/components/common/data-list";
import ErrorAlert from "@/components/common/error-alert";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { platformApi } from "./platformApi";

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

const noteColumns = [
  {
    key: "note",
    header: "Note",
    cell: (n) => <div className="whitespace-pre-wrap text-foreground">{n.note}</div>,
  },
  {
    key: "by",
    header: "By",
    className: "text-right",
    cell: (n) => (
      <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
        <Clock className="h-3.5 w-3.5" />
        {n.createdByName || "Admin"} · {fmtDate(n.createdAt)}
      </div>
    ),
  },
];

const interestColumns = [
  {
    key: "event",
    header: "Event",
    cell: (ev) => (
      <>
        <div className="font-medium text-foreground capitalize">{String(ev.eventType || "").replace(/_/g, " ")}</div>
        {ev?.detail?.featureKey && <div className="mt-1 text-xs text-primary">Feature: {ev.detail.featureKey}</div>}
        {ev?.pagePath && <div className="mt-1 text-xs text-muted-foreground">Page: {ev.pagePath}</div>}
      </>
    ),
  },
  {
    key: "when",
    header: "When",
    className: "text-right",
    cell: (ev) => <span className="text-xs text-muted-foreground">{fmtDate(ev.createdAt)}</span>,
  },
];

export default function TenantFollowupTab({ tenantId }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      setDetail(await platformApi("followup-detail", { query: { tenantId } }));
    } catch (err) {
      setError(err?.message || "Unable to load follow-up details.");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const notes = detail?.notes || [];
  const interest = detail?.interest || [];
  const notesPage = useClientPagination(notes, String(notes.length));
  const interestPage = useClientPagination(interest, String(interest.length));

  async function submitNote() {
    if (!note.trim()) {
      setError("Note is required.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      await platformApi("add-followup-note", { method: "POST", body: { tenantId, note: note.trim(), status: "open" } });
      setNote("");
      await load();
    } catch (err) {
      setError(err?.message || "Unable to save note.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="py-10 text-center text-sm text-muted-foreground">Loading follow-up details...</div>;
  }

  const t = detail?.tenant;

  return (
    <div className="space-y-6">
      <ErrorAlert>{error}</ErrorAlert>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-muted p-4">
          <div className="text-xs text-muted-foreground">Contact</div>
          <div className="mt-2 space-y-1 text-sm text-foreground">
            <div>{t?.whatsappNumber || t?.phone || "-"}</div>
            {t?.email && <div className="text-muted-foreground">{t.email}</div>}
          </div>
        </div>
        <div className="rounded-xl bg-muted p-4">
          <div className="text-xs text-muted-foreground">Usage / limits</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge tone={t?.productsExhausted ? "danger" : "neutral"}>Products {t?.productCount ?? 0}/{t?.productLimit ?? "∞"}</StatusBadge>
            <StatusBadge tone={t?.categoriesExhausted ? "danger" : "neutral"}>Categories {t?.categoryCount ?? 0}/{t?.categoryLimit ?? "∞"}</StatusBadge>
          </div>
          <div className="mt-2 text-xs text-muted-foreground">Exhausted means the limit is reached and the store may need to purchase/upgrade.</div>
        </div>
      </div>

      <div className="rounded-xl border border-border p-4">
        <h3 className="mb-3 font-semibold text-foreground">Add discussion / call note</h3>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} aria-label="Discussion note" placeholder="What did you discuss? e.g. Called owner, they want WhatsApp ordering, asked to call tomorrow..." />
        <div className="mt-3 flex justify-end">
          <Button type="button" onClick={submitNote} disabled={saving || !note.trim()}>{saving ? "Saving..." : "Save discussion"}</Button>
        </div>
      </div>

      <div>
        <h3 className="mb-3 font-semibold text-foreground">Discussion log</h3>
        <DataList
          columns={noteColumns}
          rows={notesPage.pageRows}
          pagination={notesPage.pagination}
          itemLabel="notes"
          empty={{ title: "No discussions yet", description: "Saved call and discussion notes appear here." }}
        />
      </div>

      <div>
        <h3 className="mb-3 font-semibold text-foreground">Feature interest / activity</h3>
        <DataList
          columns={interestColumns}
          rows={interestPage.pageRows}
          pagination={interestPage.pagination}
          itemLabel="events"
          empty={{ title: "No feature-interest activity", description: "Nothing recorded for this store yet." }}
        />
      </div>
    </div>
  );
}

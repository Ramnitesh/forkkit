"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Phone, MessageCircle, Clock, AlertTriangle, Sparkles, Plus } from "lucide-react";

import PageHeader from "@/components/common/page-header";
import SearchInput from "@/components/common/search-input";
import DataList from "@/components/common/data-list";
import ErrorAlert from "@/components/common/error-alert";
import SelectField from "@/components/common/select-field";
import StatCard from "@/components/common/stat-card";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import Modal from "@/components/ui/modal";
import { platformApi } from "@/components/platform/ui/platformApi";
import StoreSlugLink from "@/components/ui/store-slug-link";

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function PlatformFollowupsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("open");

  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState("");

  const load = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true); else setRefreshing(true);
      setError("");
      const data = await platformApi("followups", { query: { q: search, filter, limit: 300 } });
      setItems(data.items || []);
    } catch (err) {
      setError(err?.message || "Unable to load follow-ups.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, filter]);

  useEffect(() => { load(); }, [load]);

  const openDetail = useCallback(async (tenant) => {
    setSelected(tenant);
    setDetail(null);
    setNote("");
    setNoteError("");
    setDetailLoading(true);
    try {
      const data = await platformApi("followup-detail", { query: { tenantId: tenant.id } });
      setDetail(data);
    } catch (err) {
      setNoteError(err?.message || "Unable to load follow-up details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  async function submitNote() {
    // Client-side validation matching server-side checks exactly:
    // Server checks: if (!tenantId) && if (!note || !String(note).trim())
    // - tenantId must be truthy (not null, undefined, empty string, 0, etc.)
    // - note must be truthy AND non-empty after converting to string and trimming
    if (!selected?.id || !note || !String(note).trim()) {
      setNoteError("Tenant and note are required.");
      return;
    }
    try {
      setSavingNote(true);
      setNoteError("");
      await platformApi("add-followup-note", { method: "POST", body: { tenantId: selected.id, note: note.trim(), status: "open" } });
      setNote("");
      await openDetail(selected);
      await load(false);
    } catch (err) {
      setNoteError(err?.message || "Unable to save note.");
    } finally {
      setSavingNote(false);
    }
  }

  const counts = useMemo(() => ({
    total: items.length,
    exhausted: items.filter((i) => i.limitExhausted).length,
    interested: items.filter((i) => i.interestCount > 0).length,
  }), [items]);

  const { pageRows, pagination } = useClientPagination(items, `${search}|${filter}`);

  const columns = [
    {
      key: "store",
      header: "Store",
      cell: (item) => (
<>
                    <div className="font-medium text-foreground">{item.name || "Unnamed Store"}</div>
                    <div className="text-xs text-muted-foreground mt-1"><StoreSlugLink slug={item.slug} /></div>
                    <div className="text-xs text-muted-foreground mt-1">Plan: {item.planTier}</div>
                  
</>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (item) => (
<div className="text-xs text-muted-foreground">
                    {item.whatsappNumber && <div className="flex items-center gap-1 text-success"><MessageCircle className="h-3.5 w-3.5" />{item.whatsappNumber}</div>}
                    {item.phone && <div className="flex items-center gap-1 mt-1"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{item.phone}</div>}
                    {!item.whatsappNumber && !item.phone && <span className="text-muted-foreground">-</span>}
                  
</div>
      ),
    },
    {
      key: "signals",
      header: "Signals",
      cell: (item) => (
<>
                    <div className="flex flex-wrap gap-1.5">
                      {item.productsExhausted && <StatusBadge tone="danger"><AlertTriangle className="h-3 w-3" />Products {item.productCount}/{item.productLimit}</StatusBadge>}
                      {item.categoriesExhausted && <StatusBadge tone="danger"><AlertTriangle className="h-3 w-3" />Categories {item.categoryCount}/{item.categoryLimit}</StatusBadge>}
                      {!item.limitExhausted && item.productLimit !== null && <StatusBadge tone="neutral">Products {item.productCount}/{item.productLimit}</StatusBadge>}
                      {!item.limitExhausted && item.categoryLimit !== null && <StatusBadge tone="neutral">Categories {item.categoryCount}/{item.categoryLimit}</StatusBadge>}
                      {item.pendingPaymentCount > 0 && <StatusBadge tone="warning">Payment pending</StatusBadge>}
                      {item.interestCount > 0 && <StatusBadge tone="primary"><Sparkles className="h-3 w-3" />Interest ({item.interestCount})</StatusBadge>}
                      {item.noteCount === 0 && (item.limitExhausted || item.interestCount > 0) && <StatusBadge tone="warning">No follow-up yet</StatusBadge>}
                    </div>
                  
</>
      ),
    },
    {
      key: "interest",
      header: "Last interest",
      cell: (item) => (
<div className="text-xs text-muted-foreground">
                    {item.lastInterest ? (
                      <>
                        <div className="font-medium text-foreground">{String(item.lastInterest.eventType || "").replace(/_/g, " ")}</div>
                        {item.lastInterest?.detail?.featureKey && <div className="text-primary mt-1">Feature: {item.lastInterest.detail.featureKey}</div>}
                        <div className="text-muted-foreground mt-1">{fmtDate(item.lastInterest.createdAt)}</div>
                      </>
                    ) : <span className="text-muted-foreground">-</span>}
                  
</div>
      ),
    },
    {
      key: "discussion",
      header: "Last discussion",
      cell: (item) => (
<div className="text-xs text-muted-foreground">
                    {item.lastNote ? (
                      <>
                        <div className="line-clamp-2 text-foreground">{item.lastNote.note}</div>
                        <div className="text-muted-foreground mt-1">{item.lastNote.createdByName || "Admin"} · {fmtDate(item.lastNote.createdAt)}</div>
                      </>
                    ) : <span className="text-muted-foreground">No discussion yet</span>}
                  
</div>
      ),
    },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      cell: (item) => (
<>
                    <Button type="button" size="sm" onClick={() => openDetail(item)}>
                      <Plus className="h-3.5 w-3.5" /> Follow up
                    </Button>
                  
</>
      ),
    },
  ];

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Follow-ups"
        description="Stores that need attention: exhausted limits, feature interest, and call/discussion logs."
        onRefresh={() => load(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard large label="In queue" value={counts.total} />
        <StatCard large label="Limit exhausted / needs purchase" value={counts.exhausted} />
        <StatCard large label="Showed feature interest" value={counts.interested} />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput value={search} onChange={setSearch} placeholder="Search store, slug, phone..." label="Search follow-ups" className="w-full max-w-xl" />
        <SelectField
          ariaLabel="Show"
          value={filter}
          onChange={setFilter}
          className="sm:w-64"
          options={[
            ["open", "Needs attention"],
            ["needs_purchase", "Needs purchase / exhausted"],
            ["exhausted", "Limit exhausted"],
            ["interested", "Showed interest"],
            ["no_followup", "No follow-up yet"],
            ["all", "All stores"],
          ]}
        />
      </div>

      <DataList
        columns={columns}
        rows={pageRows}
        rowActions={(item) => [{ label: "Follow up", icon: Plus, onSelect: () => openDetail(item) }]}
        loading={loading}
        pagination={pagination}
        itemLabel="stores"
        empty={{ title: "No follow-ups found", description: "Nothing matches this search and filter." }}
      />

      {selected && (
        <Modal
          title={`Follow-up: ${selected.name || "Store"}`}
          description={selected.slug ? <StoreSlugLink slug={selected.slug} /> : "Store follow-up and discussion log"}
          onClose={() => { if (!savingNote) { setSelected(null); setDetail(null); } }}
          maxWidth="max-w-4xl"
          footer={<Button type="button" variant="secondary" onClick={() => setSelected(null)}>Close</Button>}
        >
          {detailLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">Loading follow-up details...</div>
          ) : (
            <div className="space-y-6">
              <ErrorAlert>{noteError}</ErrorAlert>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-muted p-4">
                  <div className="text-xs text-muted-foreground">Contact</div>
                  <div className="mt-2 text-sm text-foreground space-y-1">
                    <div>{detail?.tenant?.whatsappNumber || detail?.tenant?.phone || selected.whatsappNumber || selected.phone || "-"}</div>
                    {detail?.tenant?.email && <div className="text-muted-foreground">{detail.tenant.email}</div>}
                  </div>
                </div>
                <div className="rounded-xl bg-muted p-4">
                  <div className="text-xs text-muted-foreground">Usage / limits</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge tone={detail?.tenant?.productsExhausted ? "danger" : "neutral"}>Products {detail?.tenant?.productCount ?? selected.productCount}/{detail?.tenant?.productLimit ?? selected.productLimit ?? "∞"}</StatusBadge>
                    <StatusBadge tone={detail?.tenant?.categoriesExhausted ? "danger" : "neutral"}>Categories {detail?.tenant?.categoryCount ?? selected.categoryCount}/{detail?.tenant?.categoryLimit ?? selected.categoryLimit ?? "∞"}</StatusBadge>
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground">Exhausted feature means this limit is reached and the store may need to purchase/upgrade.</div>
                </div>
              </div>

              <div className="rounded-xl border border-border p-4">
                <h3 className="font-semibold text-foreground mb-3">Add discussion / call note</h3>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} aria-label="Discussion note" placeholder="What did you discuss? e.g. Called owner, they want WhatsApp ordering, asked to call tomorrow..." />
                <div className="mt-3 flex justify-end">
                  <Button type="button" onClick={submitNote} disabled={savingNote || !note.trim()}>{savingNote ? "Saving..." : "Save discussion"}</Button>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-semibold text-foreground mb-3">Discussion log</h3>
                  <div className="space-y-3">
                    {(detail?.notes || []).map((n) => (
                      <div key={n.id} className="rounded-xl border border-border p-4">
                        <div className="text-sm text-foreground whitespace-pre-wrap">{n.note}</div>
                        <div className="mt-2 text-xs text-muted-foreground flex items-center gap-2"><Clock className="h-3.5 w-3.5" />{n.createdByName || "Admin"} · {fmtDate(n.createdAt)}</div>
                      </div>
                    ))}
                    {!(detail?.notes || []).length && <div className="text-sm text-muted-foreground">No discussions yet.</div>}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-foreground mb-3">Feature interest / activity</h3>
                  <div className="space-y-3">
                    {(detail?.interest || []).map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-border p-4">
                        <div className="text-sm font-medium text-foreground">{String(ev.eventType || "").replace(/_/g, " ")}</div>
                        {ev?.detail?.featureKey && <div className="text-xs text-primary mt-1">Feature: {ev.detail.featureKey}</div>}
                        {ev?.pagePath && <div className="text-xs text-muted-foreground mt-1">Page: {ev.pagePath}</div>}
                        <div className="mt-2 text-xs text-muted-foreground">{fmtDate(ev.createdAt)}</div>
                      </div>
                    ))}
                    {!(detail?.interest || []).length && <div className="text-sm text-muted-foreground">No feature-interest activity recorded yet.</div>}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}
    </main>
  );
}

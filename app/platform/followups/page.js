"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Phone, MessageCircle, Clock, AlertTriangle, Sparkles, Plus } from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import EmptyState from "@/components/platform/ui/EmptyState";
import Modal from "@/components/platform/ui/Modal";
import { platformApi } from "@/components/platform/ui/platformApi";
import StoreSlugLink from "@/components/ui/store-slug-link";

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function Badge({ children, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    indigo: "bg-indigo-50 text-indigo-700",
  };
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${tones[tone] || tones.slate}`}>{children}</span>;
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

  if (loading) return <LoadingState />;

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Follow-ups"
        description="Stores that need attention: exhausted limits, feature interest, and call/discussion logs."
        onRefresh={() => load(false)}
        refreshing={refreshing}
      />

      {error && <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-3 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="text-xs text-slate-500">In queue</div><div className="text-2xl font-semibold text-slate-900 mt-1">{counts.total}</div></div>
        <div className="rounded-xl border border-red-200 bg-red-50/40 p-4"><div className="text-xs text-red-600">Limit exhausted / needs purchase</div><div className="text-2xl font-semibold text-red-700 mt-1">{counts.exhausted}</div></div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4"><div className="text-xs text-indigo-600">Showed feature interest</div><div className="text-2xl font-semibold text-indigo-700 mt-1">{counts.interested}</div></div>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PlatformSearch value={search} onChange={setSearch} placeholder="Search store, slug, phone..." className="relative max-w-xl w-full" />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none">
          <option value="open">Needs attention</option>
          <option value="needs_purchase">Needs purchase / exhausted</option>
          <option value="exhausted">Limit exhausted</option>
          <option value="interested">Showed interest</option>
          <option value="no_followup">No follow-up yet</option>
          <option value="all">All stores</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="text-left px-5 py-4 font-semibold">Store</th>
                <th className="text-left px-5 py-4 font-semibold">Contact</th>
                <th className="text-left px-5 py-4 font-semibold">Signals</th>
                <th className="text-left px-5 py-4 font-semibold">Last interest</th>
                <th className="text-left px-5 py-4 font-semibold">Last discussion</th>
                <th className="text-right px-5 py-4 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 align-top">
                  <td className="px-5 py-4">
                    <div className="font-medium text-slate-900">{item.name || "Unnamed Store"}</div>
                    <div className="text-xs text-slate-400 mt-1"><StoreSlugLink slug={item.slug} /></div>
                    <div className="text-xs text-slate-400 mt-1">Plan: {item.planTier}</div>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {item.whatsappNumber && <div className="flex items-center gap-1 text-green-700"><MessageCircle className="h-3.5 w-3.5" />{item.whatsappNumber}</div>}
                    {item.phone && <div className="flex items-center gap-1 mt-1"><Phone className="h-3.5 w-3.5 text-slate-400" />{item.phone}</div>}
                    {!item.whatsappNumber && !item.phone && <span className="text-slate-400">-</span>}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-1.5">
                      {item.productsExhausted && <Badge tone="red"><AlertTriangle className="h-3 w-3" />Products {item.productCount}/{item.productLimit}</Badge>}
                      {item.categoriesExhausted && <Badge tone="red"><AlertTriangle className="h-3 w-3" />Categories {item.categoryCount}/{item.categoryLimit}</Badge>}
                      {!item.limitExhausted && item.productLimit !== null && <Badge tone="slate">Products {item.productCount}/{item.productLimit}</Badge>}
                      {!item.limitExhausted && item.categoryLimit !== null && <Badge tone="slate">Categories {item.categoryCount}/{item.categoryLimit}</Badge>}
                      {item.pendingPaymentCount > 0 && <Badge tone="amber">Payment pending</Badge>}
                      {item.interestCount > 0 && <Badge tone="indigo"><Sparkles className="h-3 w-3" />Interest ({item.interestCount})</Badge>}
                      {item.noteCount === 0 && (item.limitExhausted || item.interestCount > 0) && <Badge tone="amber">No follow-up yet</Badge>}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {item.lastInterest ? (
                      <>
                        <div className="font-medium text-slate-800">{String(item.lastInterest.eventType || "").replace(/_/g, " ")}</div>
                        {item.lastInterest?.detail?.featureKey && <div className="text-indigo-600 mt-1">Feature: {item.lastInterest.detail.featureKey}</div>}
                        <div className="text-slate-400 mt-1">{fmtDate(item.lastInterest.createdAt)}</div>
                      </>
                    ) : <span className="text-slate-400">-</span>}
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-600">
                    {item.lastNote ? (
                      <>
                        <div className="line-clamp-2 text-slate-800">{item.lastNote.note}</div>
                        <div className="text-slate-400 mt-1">{item.lastNote.createdByName || "Admin"} · {fmtDate(item.lastNote.createdAt)}</div>
                      </>
                    ) : <span className="text-slate-400">No discussion yet</span>}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button type="button" onClick={() => openDetail(item)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700">
                      <Plus className="h-3.5 w-3.5" /> Follow up
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!items.length && <EmptyState text="No follow-ups found for this filter." />}
      </div>

      {selected && (
        <Modal
          title={`Follow-up: ${selected.name || "Store"}`}
          description={selected.slug ? <StoreSlugLink slug={selected.slug} /> : "Store follow-up and discussion log"}
          onClose={() => { if (!savingNote) { setSelected(null); setDetail(null); } }}
          maxWidth="max-w-4xl"
          footer={<button type="button" onClick={() => setSelected(null)} className="px-4 py-2 rounded-xl border text-sm bg-secondary text-secondary-foreground">Close</button>}
        >
          {detailLoading ? (
            <div className="py-10 text-center text-sm text-slate-500">Loading follow-up details...</div>
          ) : (
            <div className="space-y-6">
              {noteError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{noteError}</div>}

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs text-slate-400">Contact</div>
                  <div className="mt-2 text-sm text-slate-900 space-y-1">
                    <div>{detail?.tenant?.whatsappNumber || detail?.tenant?.phone || selected.whatsappNumber || selected.phone || "-"}</div>
                    {detail?.tenant?.email && <div className="text-slate-500">{detail.tenant.email}</div>}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs text-slate-400">Usage / limits</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge tone={detail?.tenant?.productsExhausted ? "red" : "slate"}>Products {detail?.tenant?.productCount ?? selected.productCount}/{detail?.tenant?.productLimit ?? selected.productLimit ?? "∞"}</Badge>
                    <Badge tone={detail?.tenant?.categoriesExhausted ? "red" : "slate"}>Categories {detail?.tenant?.categoryCount ?? selected.categoryCount}/{detail?.tenant?.categoryLimit ?? selected.categoryLimit ?? "∞"}</Badge>
                  </div>
                  <div className="mt-2 text-xs text-slate-500">Exhausted feature means this limit is reached and the store may need to purchase/upgrade.</div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900 mb-3">Add discussion / call note</h3>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} placeholder="What did you discuss? e.g. Called owner, they want WhatsApp ordering, asked to call tomorrow..." className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500" />
                <div className="mt-3 flex justify-end">
                  <button type="button" onClick={submitNote} disabled={savingNote || !note.trim()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50">{savingNote ? "Saving..." : "Save discussion"}</button>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-semibold text-slate-900 mb-3">Discussion log</h3>
                  <div className="space-y-3">
                    {(detail?.notes || []).map((n) => (
                      <div key={n.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="text-sm text-slate-800 whitespace-pre-wrap">{n.note}</div>
                        <div className="mt-2 text-xs text-slate-400 flex items-center gap-2"><Clock className="h-3.5 w-3.5" />{n.createdByName || "Admin"} · {fmtDate(n.createdAt)}</div>
                      </div>
                    ))}
                    {!(detail?.notes || []).length && <div className="text-sm text-slate-400">No discussions yet.</div>}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-slate-900 mb-3">Feature interest / activity</h3>
                  <div className="space-y-3">
                    {(detail?.interest || []).map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="text-sm font-medium text-slate-800">{String(ev.eventType || "").replace(/_/g, " ")}</div>
                        {ev?.detail?.featureKey && <div className="text-xs text-indigo-600 mt-1">Feature: {ev.detail.featureKey}</div>}
                        {ev?.pagePath && <div className="text-xs text-slate-500 mt-1">Page: {ev.pagePath}</div>}
                        <div className="mt-2 text-xs text-slate-400">{fmtDate(ev.createdAt)}</div>
                      </div>
                    ))}
                    {!(detail?.interest || []).length && <div className="text-sm text-slate-400">No feature-interest activity recorded yet.</div>}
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

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import {
  Loader2,
  RotateCcw,
  Check,
  X,
  PackageCheck,
  Phone,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import AppPagination from "@/components/ui/app-pagination";
import FilterChips from "@/components/common/filter-chips";
import ListSkeleton from "@/components/common/list-skeleton";
import EmptyState from "@/components/common/empty-state";
import StatusBadge from "@/components/common/status-badge";
import RowActions from "@/components/common/row-actions";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "-";

const STATUS_TONES = {
  requested: "warning",
  approved: "info",
  rejected: "danger",
  completed: "success",
};

const STATUS_LABELS = {
  requested: "Requested",
  approved: "Approved",
  rejected: "Rejected",
  completed: "Completed",
};

const FILTERS = [
  { key: "", label: "All" },
  { key: "requested", label: "Requested" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "completed", label: "Completed" },
];

/**
 * Return requests from customers.
 *
 * Only reachable once returns are switched on in Settings, but the page is
 * also a place to work a request through: approve, reject or mark completed,
 * with an optional note the customer sees on their order. Requests carry
 * their own customer + item snapshot, so a row stays readable even if the
 * order or account later changes.
 */
export default function BusinessReturnsPage() {
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  // Open requests across every page, for the "Requested" chip.
  const [pendingCount, setPendingCount] = useState(0);

  // The request currently being resolved, and the note typed for it.
  const [resolving, setResolving] = useState("");
  const [noteDraft, setNoteDraft] = useState({});

  const loadPending = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");
    if (!token) return;

    try {
      const res = await fetch("/api/business/returns?status=requested&limit=1", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setPendingCount(Number(data.total || 0));
    } catch {
      // The chip just shows no count.
    }
  }, []);

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const params = new URLSearchParams();
      if (filter) params.set("status", filter);
      params.set("page", String(page));
      params.set("limit", String(pageSize));

      const res = await fetch(`/api/business/returns?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Failed to load return requests");
      }

      setReturns(Array.isArray(data.returns) ? data.returns : []);
      setTotal(Number(data.total || 0));
      setTotalPages(Math.max(Number(data.totalPages || 1), 1));
    } catch (e) {
      toast.error(e.message || "Failed to load return requests");
    } finally {
      setLoading(false);
    }
  }, [filter, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const resolve = async (request, status) => {
    const token = localStorage.getItem("indocia-token");

    if (!token) {
      toast.error("Please sign in again");
      return;
    }

    setResolving(request.id);

    try {
      const res = await fetch(
        `/api/business/returns/${encodeURIComponent(request.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status,
            resolutionNote: noteDraft[request.id] || "",
          }),
        },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Could not update the request");
      }

      toast.success(`Return ${STATUS_LABELS[status]?.toLowerCase() || "updated"}`);

      setReturns((prev) =>
        prev.map((row) =>
          row.id === request.id
            ? { ...row, status, resolutionNote: noteDraft[request.id] || "" }
            : row,
        ),
      );
      loadPending();
    } catch (e) {
      toast.error(e.message || "Could not update the request");
    } finally {
      setResolving("");
    }
  };

  return (
    <div className="mx-auto max-w-4xl pb-10">
      <div className="mb-6">
        <p className="text-sm text-muted-foreground">
          Requests from customers to send an order back. Approve, reject or mark
          them completed.
        </p>
      </div>

      <FilterChips
        label="Status"
        className="mb-5"
        value={filter}
        onChange={(key) => {
          setFilter(key);
          setPage(1);
        }}
        options={FILTERS.map((entry) => [
          entry.key,
          entry.key === "requested" && pendingCount > 0 ? `${entry.label} (${pendingCount})` : entry.label,
        ])}
      />

      {loading ? (
        <ListSkeleton />
      ) : returns.length === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title="No return requests"
          description="When a customer asks to return an order it will show up here."
          action={
            <Button asChild variant="secondary">
              <Link href="/business/settings?tab=orders">Return settings</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {returns.map((request) => {
            const customer = request.customer || {};
            const busy = resolving === request.id;

            return (
              <Card key={request.id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        Order #{String(request.orderId).slice(0, 8)}
                      </span>

                      <StatusBadge tone={STATUS_TONES[request.status]}>
                        {STATUS_LABELS[request.status] || request.status}
                      </StatusBadge>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="h-3.5 w-3.5" />
                        {customer.name || "Customer"}
                      </span>

                      {customer.phone && (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" />
                          {customer.phone}
                        </span>
                      )}

                      <span>Requested {formatDateTime(request.createdAt)}</span>
                    </div>
                  </div>

                  {request.orderTotal != null && (
                    <div className="text-sm font-medium">
                      {inr(request.orderTotal)}
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-1 text-sm">
                  <p>
                    <span className="text-muted-foreground">Reason: </span>
                    {request.reason || "-"}
                  </p>

                  {request.note && (
                    <p className="text-muted-foreground">{request.note}</p>
                  )}
                </div>

                {Array.isArray(request.items) && request.items.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t pt-3 text-sm text-muted-foreground">
                    {request.items.map((item, index) => (
                      <li
                        key={`${item.productId || item.name}-${index}`}
                        className="flex justify-between gap-3"
                      >
                        <span className="min-w-0 truncate">
                          {item.qty || 1} × {item.name}
                        </span>

                        <span>{inr(Number(item.unitPrice || 0) * (item.qty || 1))}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {request.resolutionNote && (
                  <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">
                    <span className="font-medium">Your note: </span>
                    {request.resolutionNote}
                  </p>
                )}

                {request.status === "requested" && (
                  <div className="mt-4 space-y-3 border-t pt-3">
                    <div className="flex items-center gap-2">
                      <Input
                        value={noteDraft[request.id] || ""}
                        maxLength={1000}
                        disabled={busy}
                        onChange={(e) =>
                          setNoteDraft((prev) => ({
                            ...prev,
                            [request.id]: e.target.value,
                          }))
                        }
                        placeholder="Optional note shown to the customer"
                      />
                      <RowActions
                        label="Answer this request"
                        actions={[
                          { label: "Approve", icon: Check, onSelect: () => resolve(request, "approved"), disabled: busy },
                          { label: "Reject", icon: X, onSelect: () => resolve(request, "rejected"), disabled: busy, destructive: true },
                        ]}
                      />
                    </div>
                  </div>
                )}

                {request.status === "approved" && (
                  <div className="mt-4 border-t pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => resolve(request, "completed")}
                    >
                      {busy ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <PackageCheck className="mr-2 h-4 w-4" />
                      )}
                      Mark completed
                    </Button>
                  </div>
                )}

                {request.status === "rejected" && (
                  <div className="mt-4 border-t pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => resolve(request, "approved")}
                    >
                      <Check className="mr-2 h-4 w-4" />
                      Approve anyway
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {total > 0 && (
        <Card className="mt-4 overflow-hidden shadow-none">
          <AppPagination
            page={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            itemLabel="requests"
          />
        </Card>
      )}
    </div>
  );
}

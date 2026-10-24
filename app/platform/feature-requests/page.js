"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeIndianRupee, Image as ImageIcon, X } from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import FeaturePaymentRequests from "@/components/platform/ui/FeaturePaymentRequests";
import { platformApi } from "@/components/platform/ui/platformApi";
import StoreSlugLink from "@/components/ui/store-slug-link";

const FILTERS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function PlatformFeatureRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [status, setStatus] = useState("pending");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [reviewing, setReviewing] = useState(null);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");

  const load = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) setLoading(true);
        else setRefreshing(true);

        setError("");

        const data = await platformApi("feature-requests", {
          query: { status },
        });

        setRequests(data.requests || []);
        setPendingCount(Number(data.pendingCount || 0));
      } catch (err) {
        console.error("Feature requests load error:", err);

        setError(err?.message || "Unable to load feature payment requests.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [status],
  );

  useEffect(() => {
    load();
  }, [load]);

  function openReview(request) {
    setReviewing(request);
    setNote("");
    setReason("");
    setModalError("");
  }

  async function decide(decision) {
    if (!reviewing) return;

    if (decision === "reject" && !reason.trim()) {
      setModalError("Give the tenant a reason so they know what to fix.");
      return;
    }

    setBusy(true);
    setModalError("");

    try {
      const data = await platformApi("review-feature-request", {
        method: "PUT",
        body: {
          requestId: reviewing.id,
          decision,
          note: note.trim(),
          reason: reason.trim(),
        },
      });

      setReviewing(null);

      load(false);
    } catch (err) {
      setModalError(err?.message || "Could not review the request.");
    } finally {
      setBusy(false);
    }
  }

  const isPendingReview = reviewing && reviewing.status === "pending";

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Feature Payments"
        description="Money submitted by businesses for features. Approving switches the features on."
        onRefresh={() => load(false)}
        refreshing={refreshing}
      />

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {pendingCount > 0 && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <strong className="font-semibold">{pendingCount}</strong> payment
          {pendingCount === 1 ? "" : "s"} waiting for verification. Features
          stay switched off until you approve.
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setStatus(filter.value)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              status === filter.value
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <FeaturePaymentRequests requests={requests} onView={openReview} />

      {/* =====================================================
          REVIEW MODAL
      ===================================================== */}

      {reviewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">
                  {isPendingReview ? "Verify payment" : "Request details"}
                </h2>

                <p className="mt-0.5 text-sm text-slate-500">
                  {reviewing.tenantName}
                  {reviewing.tenantSlug ? (
                    <>
                      {" · "}
                      <StoreSlugLink slug={reviewing.tenantSlug} />
                    </>
                  ) : (
                    ""
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setReviewing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Amount + features */}

            <div className="mt-4 rounded-xl border bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm text-slate-600">
                  <BadgeIndianRupee className="h-4 w-4" />
                  Amount collected
                </span>

                <span className="text-lg font-extrabold">
                  {inr(reviewing.amount)}
                </span>
              </div>

              {/* A coupon code is why the collected amount can sit below
                  the catalog total - show it so the figure being verified
                  reconciles against the transfer in the bank. */}
              {reviewing.couponCode && (
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Coupon{" "}
                    <span className="font-mono">{reviewing.couponCode}</span>
                  </span>

                  <span className="font-semibold text-emerald-600">
                    −{inr(reviewing.discountAmount)}
                  </span>
                </div>
              )}

              <div className="mt-3">
                <p className="text-xs font-medium text-slate-500">
                  Features to switch on
                </p>

                <ul className="mt-1.5 space-y-1">
                  {(reviewing.featureLabels?.length
                    ? reviewing.featureLabels
                    : reviewing.featureKeys || []
                  ).map((label, index) => (
                    <li key={index} className="text-sm text-slate-800">
                      • {label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Proof */}

            <div className="mt-4 space-y-3 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  UPI Transaction ID / UTR
                </p>

                <p className="mt-0.5 font-mono text-sm">
                  {reviewing.upiTransactionId || (
                    <span className="text-amber-600">
                      Not provided - screenshot only
                    </span>
                  )}
                </p>
              </div>

              {reviewing.paymentScreenshot && (
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <ImageIcon className="h-3.5 w-3.5" />
                    Payment evidence
                  </p>

                  {/* Data URL from the tenant's upload */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={reviewing.paymentScreenshot}
                    alt="Payment evidence"
                    className="max-h-64 w-full rounded-xl border object-contain"
                  />
                </div>
              )}
            </div>

            {isPendingReview && (
              <>
                <div className="mt-4">
                  <label className="mb-1.5 block text-sm font-medium">
                    Note (optional)
                  </label>

                  <input
                    type="text"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="e.g. confirmed in bank statement"
                    className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="mt-3">
                  <label className="mb-1.5 block text-sm font-medium">
                    Rejection reason (only if rejecting)
                  </label>

                  <input
                    type="text"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="e.g. UTR not found in our account"
                    className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                {modalError && (
                  <p className="mt-3 text-sm font-medium text-red-600">
                    {modalError}
                  </p>
                )}

                <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Approving turns these features on immediately and books the
                  amount against each one. Check the UTR in your bank first.
                </p>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide("approve")}
                    className="h-11 flex-1 rounded-xl bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {busy ? "Working..." : `Approve ${inr(reviewing.amount)}`}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide("reject")}
                    className="h-11 flex-1 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </>
            )}

            {!isPendingReview && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                Reviewed{" "}
                {reviewing.reviewedAt
                  ? new Date(reviewing.reviewedAt).toLocaleString("en-IN")
                  : "-"}

                {reviewing.adminNote ? ` - ${reviewing.adminNote}` : ""}

                {reviewing.rejectionReason
                  ? ` - ${reviewing.rejectionReason}`
                  : ""}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

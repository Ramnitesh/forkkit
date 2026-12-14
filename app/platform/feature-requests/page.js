"use client";

import ErrorAlert from "@/components/common/error-alert";
import FilterChips from "@/components/common/filter-chips";
import FormField from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Modal from "@/components/ui/modal";
import { useCallback, useEffect, useState } from "react";
import { BadgeIndianRupee, Image as ImageIcon } from "lucide-react";

import PageHeader from "@/components/common/page-header";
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
      <PageHeader
        title="Feature Payments"
        description="Money submitted by businesses for features. Approving switches the features on."
        onRefresh={() => load(false)}
        refreshing={refreshing}
      />

      <ErrorAlert>{error}</ErrorAlert>

      {pendingCount > 0 && (
        <div className="mb-5 rounded-xl border border-warning/20 bg-warning-surface px-4 py-3 text-sm text-warning">
          <strong className="font-semibold">{pendingCount}</strong> payment
          {pendingCount === 1 ? "" : "s"} waiting for verification. Features
          stay switched off until you approve.
        </div>
      )}

      <FilterChips
        label="Request status"
        className="mb-4"
        value={status}
        onChange={setStatus}
        options={FILTERS.map((filter) => [filter.value, filter.label])}
      />

      <FeaturePaymentRequests requests={requests} loading={loading} onView={openReview} />

      {/* =====================================================
          REVIEW MODAL
      ===================================================== */}

      {reviewing && (
        <Modal
          maxWidth="max-w-lg"
          title={isPendingReview ? "Verify payment" : "Request details"}
          description={
            <>
              {reviewing.tenantName}
              {reviewing.tenantSlug ? (
                <>
                  {" · "}
                  <StoreSlugLink slug={reviewing.tenantSlug} />
                </>
              ) : null}
            </>
          }
          onClose={() => setReviewing(null)}
          footer={
            isPendingReview ? (
              <>
                <Button type="button" variant="outline" className="text-danger" disabled={busy} onClick={() => decide("reject")}>
                  Reject
                </Button>
                <Button type="button" disabled={busy} onClick={() => decide("approve")}>
                  {busy ? "Working..." : `Approve ${inr(reviewing.amount)}`}
                </Button>
              </>
            ) : (
              <Button type="button" variant="secondary" onClick={() => setReviewing(null)}>
                Close
              </Button>
            )
          }
        >
            {/* Amount + features */}

            <div className="mt-4 rounded-xl border bg-muted p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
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
                  <span className="text-muted-foreground">
                    Coupon{" "}
                    <span className="font-mono">{reviewing.couponCode}</span>
                  </span>

                  <span className="font-semibold text-success">
                    −{inr(reviewing.discountAmount)}
                  </span>
                </div>
              )}

              <div className="mt-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Features to switch on
                </p>

                <ul className="mt-1.5 space-y-1">
                  {(reviewing.featureLabels?.length
                    ? reviewing.featureLabels
                    : reviewing.featureKeys || []
                  ).map((label, index) => (
                    <li key={index} className="text-sm text-foreground">
                      • {label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Proof */}

            <div className="mt-4 space-y-3 text-sm">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  UPI Transaction ID / UTR
                </p>

                <p className="mt-0.5 font-mono text-sm">
                  {reviewing.upiTransactionId || (
                    <span className="text-warning">
                      Not provided - screenshot only
                    </span>
                  )}
                </p>
              </div>

              {reviewing.paymentScreenshot && (
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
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
                <FormField label="Note (optional)" htmlFor="review-note" className="mt-4">
                  <Input id="review-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. confirmed in bank statement" />
                </FormField>

                <FormField label="Rejection reason (only if rejecting)" htmlFor="review-reason" className="mt-3">
                  <Input id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. UTR not found in our account" />
                </FormField>

                {modalError && (
                  <p className="mt-3 text-sm font-medium text-danger">
                    {modalError}
                  </p>
                )}

                <p className="mt-4 rounded-lg bg-warning-surface px-3 py-2 text-xs text-warning">
                  Approving turns these features on immediately and books the
                  amount against each one. Check the UTR in your bank first.
                </p>

              </>
            )}

            {!isPendingReview && (
              <div className="mt-4 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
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
        </Modal>
      )}
    </main>
  );
}

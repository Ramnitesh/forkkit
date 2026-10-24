"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import PlatformSearch from "@/components/platform/ui/PlatformSearch";
import LoadingState from "@/components/platform/ui/LoadingState";
import SubscriptionsTable from "@/components/platform/ui/SubscriptionsTable";
import ChangeSubscriptionModal from "@/components/platform/ui/ChangeSubscriptionModal";
import SubscriptionPaymentRequests from "@/components/platform/ui/SubscriptionPaymentRequests";
import { platformApi } from "@/components/platform/ui/platformApi";
import StoreSlugLink from "@/components/ui/store-slug-link";

export default function PlatformSubscriptionsPage() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [paymentRequests, setPaymentRequests] = useState([]);
  const [plans, setPlans] = useState([]);

  const [selectedSubscription, setSelectedSubscription] = useState(null);
  const [selectedPaymentRequest, setSelectedPaymentRequest] = useState(null);

  const [search, setSearch] = useState("");

  const [activeTab, setActiveTab] = useState("subscriptions");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  /*
   * =========================================================
   * LOAD DATA
   * =========================================================
   */

  const loadData = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      const [subscriptionsData, plansData, paymentRequestsData] =
        await Promise.all([
          platformApi("subscriptions"),
          platformApi("plans"),
          platformApi("subscription-payment-requests"),
        ]);

      setSubscriptions(subscriptionsData?.subscriptions || []);

      setPlans(plansData?.plans || []);

      setPaymentRequests(
        paymentRequestsData?.paymentRequests ||
          paymentRequestsData?.requests ||
          [],
      );
    } catch (err) {
      console.error("Subscriptions/payment requests load error:", err);

      setError(err?.message || "Unable to load subscriptions.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  /*
   * =========================================================
   * INITIAL LOAD
   * =========================================================
   */

  useEffect(() => {
    loadData();
  }, [loadData]);

  /*
   * =========================================================
   * FILTER SUBSCRIPTIONS
   * =========================================================
   */

  const filteredSubscriptions = useMemo(() => {
    const q = search.toLowerCase().trim();

    if (!q) return subscriptions;

    return subscriptions.filter((subscription) => {
      return (
        String(subscription.tenantName || "")
          .toLowerCase()
          .includes(q) ||
        String(subscription.tenantSlug || "")
          .toLowerCase()
          .includes(q) ||
        String(subscription.planName || "")
          .toLowerCase()
          .includes(q) ||
        String(subscription.planSlug || "")
          .toLowerCase()
          .includes(q) ||
        String(subscription.status || "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [subscriptions, search]);

  /*
   * =========================================================
   * FILTER PAYMENT REQUESTS
   * =========================================================
   */

  const filteredPaymentRequests = useMemo(() => {
    const q = search.toLowerCase().trim();

    if (!q) return paymentRequests;

    return paymentRequests.filter((request) => {
      return (
        String(request.tenantName || "")
          .toLowerCase()
          .includes(q) ||
        String(request.tenantSlug || "")
          .toLowerCase()
          .includes(q) ||
        String(request.planName || "")
          .toLowerCase()
          .includes(q) ||
        String(request.planSlug || "")
          .toLowerCase()
          .includes(q) ||
        String(request.upiTransactionId || "")
          .toLowerCase()
          .includes(q) ||
        String(request.transactionId || "")
          .toLowerCase()
          .includes(q) ||
        String(request.paymentReference || "")
          .toLowerCase()
          .includes(q) ||
        String(request.approvalStatus || "")
          .toLowerCase()
          .includes(q) ||
        String(request.status || "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [paymentRequests, search]);

  /*
   * =========================================================
   * PENDING PAYMENT COUNT
   * =========================================================
   */

  const pendingPaymentRequests = useMemo(() => {
    return paymentRequests.filter((request) => {
      const status = String(
        request.approvalStatus || request.status || "pending",
      ).toLowerCase();

      return status === "pending";
    }).length;
  }, [paymentRequests]);

  /*
   * =========================================================
   * LOADING
   * =========================================================
   */

  if (loading) {
    return <LoadingState />;
  }

  /*
   * =========================================================
   * PAGE
   * =========================================================
   */

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Subscriptions"
        description="Manage subscriptions and approve payment requests"
        onRefresh={() => loadData(false)}
        refreshing={refreshing}
      />

      {/* =====================================================
          ERROR
      ===================================================== */}

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* =====================================================
          TABS
      ===================================================== */}

      <div className="mb-6">
        <div className="inline-flex w-full sm:w-auto rounded-xl bg-slate-100 p-1">
          {/* SUBSCRIPTIONS TAB */}

          <button
            type="button"
            onClick={() => {
              setActiveTab("subscriptions");
              setSearch("");
            }}
            className={`
              flex-1 sm:flex-none
              px-5 py-2.5
              rounded-lg
              text-sm font-semibold
              transition
              ${
                activeTab === "subscriptions"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }
            `}
          >
            Subscriptions
          </button>

          {/* PAYMENT REQUESTS TAB */}

          <button
            type="button"
            onClick={() => {
              setActiveTab("payments");
              setSearch("");
            }}
            className={`
              flex-1 sm:flex-none
              px-5 py-2.5
              rounded-lg
              text-sm font-semibold
              transition
              flex items-center justify-center gap-2
              ${
                activeTab === "payments"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }
            `}
          >
            Payment Requests
            {pendingPaymentRequests > 0 && (
              <span className="inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-red-500 text-white text-[11px] font-bold">
                {pendingPaymentRequests}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* =====================================================
          SEARCH
      ===================================================== */}

      <PlatformSearch
        value={search}
        onChange={setSearch}
        placeholder={
          activeTab === "payments"
            ? "Search store, plan, UTR or payment..."
            : "Search store, plan or status..."
        }
      />

      {/* =====================================================
          SUBSCRIPTIONS
      ===================================================== */}

      {activeTab === "subscriptions" && (
        <SubscriptionsTable
          subscriptions={filteredSubscriptions}
          onChange={setSelectedSubscription}
        />
      )}

      {/* =====================================================
          PAYMENT REQUESTS
      ===================================================== */}

      {activeTab === "payments" && (
        <SubscriptionPaymentRequests
          requests={filteredPaymentRequests}
          onView={setSelectedPaymentRequest}
          onRefresh={() => loadData(false)}
        />
      )}

      {/* =====================================================
          CHANGE SUBSCRIPTION MODAL
      ===================================================== */}

      {selectedSubscription && (
        <ChangeSubscriptionModal
          subscription={selectedSubscription}
          plans={plans}
          onClose={() => setSelectedSubscription(null)}
          onRefresh={() => loadData(false)}
        />
      )}

      {/* =====================================================
          PAYMENT REQUEST REVIEW MODAL
      ===================================================== */}

      {selectedPaymentRequest && (
        <PaymentRequestModal
          request={selectedPaymentRequest}
          onClose={() => setSelectedPaymentRequest(null)}
          onRefresh={async () => {
            setSelectedPaymentRequest(null);
            await loadData(false);
          }}
        />
      )}
    </main>
  );
}

/* =========================================================
   PAYMENT REQUEST MODAL
========================================================= */

function PaymentRequestModal({ request, onClose, onRefresh }) {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  /*
   * Confirmation modal state
   *
   * null       = closed
   * approved   = approve confirmation
   * rejected   = reject confirmation
   */

  const [confirmationStatus, setConfirmationStatus] = useState(null);

  const approvalStatus = String(
    request?.approvalStatus || request?.status || "pending",
  ).toLowerCase();

  const isPending = approvalStatus === "pending";

  /*
   * =========================================================
   * OPEN CONFIRMATION
   * =========================================================
   */

  function askForConfirmation(status) {
    if (!isPending || processing) return;

    setError("");

    setConfirmationStatus(status);
  }

  /*
   * =========================================================
   * CLOSE CONFIRMATION
   * =========================================================
   */

  function closeConfirmation() {
    if (processing) return;

    setConfirmationStatus(null);
  }

  /*
   * =========================================================
   * APPROVE / REJECT
   * =========================================================
   */

  async function updateApproval(status) {
    if (!isPending || processing) return;

    const action =
      status === "approved"
        ? "approve-subscription-payment-request"
        : "reject-subscription-payment-request";

    try {
      setProcessing(true);
      setError("");

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        throw new Error("Authentication token not found.");
      }

      const paymentRequestId = request?.id || request?.paymentRequestId || null;

      if (!paymentRequestId) {
        throw new Error("Payment request ID is missing.");
      }

      const response = await fetch("/api/platform", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,

          paymentRequestId,

          requestId: paymentRequestId,

          tenantId: request?.tenantId || null,

          planId: request?.planId || null,

          approvalStatus: status,
        }),
      });

      let data = {};

      try {
        data = await response.json();
      } catch {
        data = {};
      }

      if (!response.ok) {
        throw new Error(data?.error || `Unable to ${status} payment request.`);
      }

      /*
       * Close confirmation first.
       */

      setConfirmationStatus(null);

      /*
       * Refresh subscriptions + payment requests.
       */

      await onRefresh();
    } catch (err) {
      console.error("Payment request approval error:", err);

      setError(err?.message || `Unable to ${status} payment request.`);

      /*
       * Keep confirmation closed if API failed.
       */

      setConfirmationStatus(null);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <>
      {/* =====================================================
          MAIN PAYMENT REQUEST MODAL
      ===================================================== */}

      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        {/* Overlay */}

        <div
          className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          onClick={() => {
            if (!processing && !confirmationStatus) {
              onClose();
            }
          }}
        />

        {/* Modal */}

        <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
          {/* =================================================
              HEADER
          ================================================= */}

          <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Payment Request
              </h2>

              <p className="text-sm text-slate-500 mt-1">
                Review payment before approving the subscription.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="
                h-9 w-9
                rounded-lg
                hover:bg-slate-100
                text-slate-500
                text-xl
                disabled:opacity-50
                transition
              "
              aria-label="Close"
            >
              ×
            </button>
          </div>

          {/* =================================================
              CONTENT
          ================================================= */}

          <div className="p-6">
            {/* ERROR */}

            {error && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* =================================================
                STATUS
            ================================================= */}

            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <div className="text-xs text-slate-400">Approval Status</div>

                <PaymentStatusBadge status={approvalStatus} />
              </div>

              {request?.submittedAt && (
                <div className="text-right">
                  <div className="text-xs text-slate-400">Submitted</div>

                  <div className="text-sm font-medium text-slate-700">
                    {formatDateTime(request.submittedAt)}
                  </div>
                </div>
              )}

              {!request?.submittedAt && request?.createdAt && (
                <div className="text-right">
                  <div className="text-xs text-slate-400">Submitted</div>

                  <div className="text-sm font-medium text-slate-700">
                    {formatDateTime(request.createdAt)}
                  </div>
                </div>
              )}
            </div>

            {/* =================================================
                BUSINESS
            ================================================= */}

            <section>
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Business
              </h3>

              <div className="grid sm:grid-cols-2 gap-3">
                <Info label="Business" value={request?.tenantName} />

                <Info
                  label="Store Slug"
                  value={
                    request?.tenantSlug ? (
                      <StoreSlugLink slug={request.tenantSlug} />
                    ) : null
                  }
                />

                <Info label="Business Email" value={request?.tenantEmail} />

                <Info
                  label="WhatsApp"
                  value={
                    request?.whatsappNumber ||
                    request?.tenantWhatsapp ||
                    request?.tenantWhatsApp
                  }
                />
              </div>
            </section>

            {/* =================================================
                SUBSCRIPTION
            ================================================= */}

            <section className="mt-6">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Subscription
              </h3>

              <div className="grid sm:grid-cols-2 gap-3">
                <Info
                  label="Plan"
                  value={request?.planName || request?.planSlug}
                />

                <Info
                  label="Amount"
                  value={
                    request?.amount !== undefined && request?.amount !== null
                      ? `₹${Number(request.amount).toLocaleString("en-IN")}`
                      : null
                  }
                />

                <Info
                  label="Original Plan Price"
                  value={
                    request?.planPrice !== undefined &&
                    request?.planPrice !== null
                      ? `₹${Number(request.planPrice).toLocaleString("en-IN")}`
                      : null
                  }
                />

                <Info label="Coupon Code" value={request?.couponCode} />

                <Info
                  label="Coupon Discount"
                  value={
                    request?.discountAmount !== undefined &&
                    request?.discountAmount !== null
                      ? `₹${Number(request.discountAmount).toLocaleString("en-IN")}`
                      : null
                  }
                />

                <Info
                  label="Duration"
                  value={
                    request?.durationDays
                      ? `${request.durationDays} days`
                      : null
                  }
                />

                <Info label="Subscription ID" value={request?.subscriptionId} />
              </div>
            </section>

            {/* =================================================
                PAYMENT DETAILS
            ================================================= */}

            <section className="mt-6">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Payment Details
              </h3>

              <div className="grid sm:grid-cols-2 gap-3">
                {/* IMPORTANT:
                    Database column is upiTransactionId.
                 */}

                <Info
                  label="UTR / Transaction ID"
                  value={
                    request?.upiTransactionId ||
                    request?.transactionId ||
                    request?.paymentReference
                  }
                />

                <Info
                  label="Payment Method"
                  value={request?.paymentMethod || "Manual / UPI"}
                />

                <Info
                  label="Payer Name"
                  value={request?.payerName || request?.paidByName}
                />

                <Info
                  label="Payment Date"
                  value={
                    request?.paymentDate
                      ? formatDateTime(request.paymentDate)
                      : null
                  }
                />
              </div>
            </section>

            {/* =================================================
                ADMIN / CUSTOMER NOTE
            ================================================= */}

            {(request?.note ||
              request?.message ||
              request?.notes ||
              request?.adminNote) && (
              <section className="mt-6">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Note</h3>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 whitespace-pre-wrap">
                  {request?.note ||
                    request?.message ||
                    request?.notes ||
                    request?.adminNote}
                </div>
              </section>
            )}

            {/* =================================================
                PAYMENT SCREENSHOT
            ================================================= */}

            {request?.paymentScreenshot ||
            request?.paymentScreenshotUrl ||
            request?.screenshotUrl ||
            request?.paymentProofUrl ? (
              <section className="mt-6">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Payment Proof
                </h3>

                <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                  <img
                    src={
                      request?.paymentScreenshotUrl ||
                      request?.screenshotUrl ||
                      request?.paymentProofUrl ||
                      request?.paymentScreenshot
                    }
                    alt="Payment proof"
                    className="w-full max-h-[500px] object-contain"
                  />
                </div>
              </section>
            ) : null}

            {/* =================================================
                REVIEW INFORMATION
            ================================================= */}

            {(request?.reviewedAt ||
              request?.reviewedBy ||
              request?.approvalUpdatedAt ||
              request?.approvalUpdatedBy) && (
              <section className="mt-6">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <div className="text-xs text-slate-400">
                    Last approval update
                  </div>

                  <div className="text-sm font-medium text-slate-800 mt-1">
                    {formatDateTime(
                      request?.reviewedAt || request?.approvalUpdatedAt,
                    )}
                  </div>

                  {(request?.reviewedBy || request?.approvalUpdatedBy) && (
                    <div className="text-xs text-slate-500 mt-1">
                      By: {request?.reviewedBy || request?.approvalUpdatedBy}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* =================================================
              FOOTER
          ================================================= */}

          <div className="sticky bottom-0 z-10 bg-white border-t border-slate-200 px-6 py-4 flex flex-col sm:flex-row justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="
                px-4 py-2.5
                rounded-xl
                border border-slate-200
                text-sm font-medium
                hover:bg-slate-50
                disabled:opacity-50
                transition
              "
            >
              Close
            </button>

            {isPending && (
              <>
                {/* REJECT */}

                <button
                  type="button"
                  onClick={() => askForConfirmation("rejected")}
                  disabled={processing}
                  className="
                    px-5 py-2.5
                    rounded-xl
                    border border-red-200
                    bg-red-50
                    text-red-700
                    text-sm font-semibold
                    hover:bg-red-100
                    disabled:opacity-50
                    transition
                  "
                >
                  Reject Payment
                </button>

                {/* APPROVE */}

                <button
                  type="button"
                  onClick={() => askForConfirmation("approved")}
                  disabled={processing}
                  className="
                    px-5 py-2.5
                    rounded-xl
                    bg-green-600
                    text-white
                    text-sm font-semibold
                    hover:bg-green-700
                    disabled:opacity-50
                    transition
                  "
                >
                  Approve Payment
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================
          CUSTOM CONFIRMATION MODAL
      ===================================================== */}

      {confirmationStatus && (
        <SubscriptionPaymentReviewConfirmationModal
          status={confirmationStatus}
          request={request}
          processing={processing}
          onCancel={closeConfirmation}
          onConfirm={() => updateApproval(confirmationStatus)}
        />
      )}
    </>
  );
}

/* =========================================================
   SUBSCRIPTION PAYMENT REVIEW CONFIRMATION MODAL
========================================================= */

function SubscriptionPaymentReviewConfirmationModal({
  status,
  request,
  processing,
  onCancel,
  onConfirm,
}) {
  const isApprove = status === "approved";

  const businessName =
    request?.tenantName ||
    (request?.tenantSlug ? (
      <StoreSlugLink slug={request.tenantSlug} prefix="" />
    ) : (
      "this business"
    ));

  const amount =
    request?.amount !== undefined && request?.amount !== null
      ? `₹${Number(request.amount).toLocaleString("en-IN")}`
      : null;

  const utr =
    request?.upiTransactionId ||
    request?.transactionId ||
    request?.paymentReference ||
    null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      {/* Overlay */}

      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => {
          if (!processing) {
            onCancel();
          }
        }}
      />

      {/* Confirmation */}

      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* Icon / Header */}

        <div className="px-6 pt-6">
          <div
            className={`
              h-12 w-12
              rounded-full
              flex items-center justify-center
              ${
                isApprove
                  ? "bg-green-100 text-green-600"
                  : "bg-red-100 text-red-600"
              }
            `}
          >
            {isApprove ? (
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 13l4 4L19 7"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 6l12 12M18 6L6 18"
                />
              </svg>
            )}
          </div>

          <h3 className="mt-4 text-lg font-bold text-slate-900">
            {isApprove ? "Approve Payment?" : "Reject Payment?"}
          </h3>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {isApprove
              ? "Are you sure you want to approve this payment request and activate the subscription?"
              : "Are you sure you want to reject this payment request?"}
          </p>
        </div>

        {/* Details */}

        <div className="px-6 py-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <span className="text-xs text-slate-500">Business</span>

              <span className="text-sm font-semibold text-slate-900 text-right break-words">
                {businessName}
              </span>
            </div>

            {request?.planName && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs text-slate-500">Plan</span>

                <span className="text-sm font-semibold text-slate-900 text-right">
                  {request.planName}
                </span>
              </div>
            )}

            {amount && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs text-slate-500">Amount</span>

                <span className="text-sm font-bold text-slate-900">
                  {amount}
                </span>
              </div>
            )}

            {utr && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs text-slate-500">UTR</span>

                <span className="text-sm font-semibold text-slate-900 text-right break-all">
                  {utr}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Buttons */}

        <div className="px-6 pb-6 flex flex-col-reverse sm:flex-row gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="
              flex-1
              px-4 py-2.5
              rounded-xl
              border border-slate-200
              bg-white
              text-slate-700
              text-sm font-semibold
              hover:bg-slate-50
              disabled:opacity-50
              transition
            "
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={processing}
            className={`
              flex-1
              px-4 py-2.5
              rounded-xl
              text-white
              text-sm font-semibold
              disabled:opacity-50
              transition
              ${
                isApprove
                  ? "bg-green-600 hover:bg-green-700"
                  : "bg-red-600 hover:bg-red-700"
              }
            `}
          >
            {processing
              ? "Processing..."
              : isApprove
                ? "Yes, Approve"
                : "Yes, Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   PAYMENT STATUS BADGE
========================================================= */

function PaymentStatusBadge({ status }) {
  const normalized = String(status || "pending").toLowerCase();

  if (normalized === "approved") {
    return (
      <span className="mt-1 inline-flex items-center px-2.5 py-1 rounded-full bg-green-50 text-green-700 text-xs font-semibold">
        Approved
      </span>
    );
  }

  if (normalized === "rejected") {
    return (
      <span className="mt-1 inline-flex items-center px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-xs font-semibold">
        Rejected
      </span>
    );
  }

  return (
    <span className="mt-1 inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
      Pending
    </span>
  );
}

/* =========================================================
   INFO
========================================================= */

function Info({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-100 p-4">
      <div className="text-xs text-slate-400">{label}</div>

      <div className="text-sm font-semibold text-slate-900 mt-1 break-words">
        {value || "-"}
      </div>
    </div>
  );
}

/* =========================================================
   DATE
========================================================= */

function formatDateTime(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

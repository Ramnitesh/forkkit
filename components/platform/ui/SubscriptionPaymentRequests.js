"use client";

import { CheckCircle2, Clock3, Eye, XCircle } from "lucide-react";

import StoreSlugLink from "@/components/ui/store-slug-link";

export default function SubscriptionPaymentRequests({ requests = [], onView }) {
  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted border-b border-border">
            <tr>
              <th className="text-left px-5 py-4 font-semibold text-foreground">
                Store
              </th>

              <th className="text-left px-5 py-4 font-semibold text-foreground">
                Plan
              </th>

              <th className="text-left px-5 py-4 font-semibold text-foreground">
                Amount
              </th>

              <th className="text-left px-5 py-4 font-semibold text-foreground">
                UTR / Transaction
              </th>

              <th className="text-left px-5 py-4 font-semibold text-foreground">
                Status
              </th>

              <th className="text-left px-5 py-4 font-semibold text-foreground">
                Submitted
              </th>

              <th className="text-right px-5 py-4 font-semibold text-foreground">
                Action
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border">
            {requests.map((request) => {
              const status = String(
                request.approvalStatus || request.status || "pending",
              ).toLowerCase();

              return (
                <tr
                  key={request.id || request.paymentRequestId}
                  className="hover:bg-muted"
                >
                  {/* Store */}

                  <td className="px-5 py-4">
                    <div className="font-semibold text-foreground">
                      {request.tenantName || "Unnamed Store"}
                    </div>

                    {request.tenantSlug && (
                      <div className="text-xs text-muted-foreground mt-1">
                        <StoreSlugLink slug={request.tenantSlug} />
                      </div>
                    )}
                  </td>

                  {/* Plan */}

                  <td className="px-5 py-4">
                    <div className="font-medium text-foreground">
                      {request.planName || request.planSlug || "-"}
                    </div>

                    {request.couponCode && (
                      <div className="mt-1 text-xs text-success">
                        Coupon: {request.couponCode}
                      </div>
                    )}
                  </td>

                  {/* Amount */}

                  <td className="px-5 py-4">
                    <div className="font-semibold">
                      ₹{Number(request.amount || 0).toLocaleString("en-IN")}
                    </div>

                    {request.couponCode && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        Discount: ₹
                        {Number(request.discountAmount || 0).toLocaleString(
                          "en-IN",
                        )}
                      </div>
                    )}
                  </td>

                  {/* UTR */}

                  <td className="px-5 py-4">
                    <div className="font-mono text-xs text-foreground">
                      {request.upiTransactionId ||
                        request.transactionId ||
                        request.paymentReference ||
                        "-"}
                    </div>
                  </td>

                  {/* Status */}

                  <td className="px-5 py-4">
                    <Status status={status} />
                  </td>

                  {/* Date */}

                  <td className="px-5 py-4">
                    <div className="text-sm text-muted-foreground">
                      {formatDate(request.createdAt)}
                    </div>
                  </td>

                  {/* Action */}

                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => onView(request)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/10 font-medium"
                    >
                      <Eye className="h-4 w-4" />
                      Review
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!requests.length && (
        <div className="py-16 text-center">
          <Clock3 className="h-10 w-10 text-muted-foreground/50 mx-auto" />

          <div className="mt-3 text-sm font-medium text-muted-foreground">
            No payment requests found.
          </div>

          <div className="mt-1 text-xs text-muted-foreground">
            Payment requests submitted by businesses will appear here.
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   STATUS
========================================================= */

function Status({ status }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-surface text-success text-xs font-semibold">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Approved
      </span>
    );
  }

  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-danger-surface text-danger text-xs font-semibold">
        <XCircle className="h-3.5 w-3.5" />
        Rejected
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-surface text-warning text-xs font-semibold">
      <Clock3 className="h-3.5 w-3.5" />
      Pending
    </span>
  );
}

/* =========================================================
   DATE
========================================================= */

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

"use client";

import { CheckCircle2, Clock3, Eye, XCircle, Sparkles } from "lucide-react";

import DataList from "@/components/common/data-list";
import StatusBadge, { statusTone } from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { Button } from "@/components/ui/button";
import StoreSlugLink from "@/components/ui/store-slug-link";

const statusOf = (request) => String(request.status || "pending").toLowerCase();

function columnsFor(onView) {
  return [
    {
      key: "store",
      header: "Store",
      cell: (request) => (
<>
                    <div className="font-semibold text-foreground">
                      {request.tenantName || "Unnamed Store"}
                    </div>

                    {request.tenantSlug && (
                      <div className="text-xs text-muted-foreground mt-1">
                        <StoreSlugLink slug={request.tenantSlug} />
                      </div>
                    )}
                  
</>
      ),
    },
    {
      key: "features",
      header: "Features",
      cell: (request) => (
<>
                    <div className="flex flex-wrap gap-1">
                      {(request.featureLabels?.length
                        ? request.featureLabels
                        : request.featureKeys || []
                      ).map((label, index) => (
                        <span
                          key={`${request.id}-${index}`}
                          className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                        >
                          <Sparkles className="h-3 w-3" />
                          {label}
                        </span>
                      ))}
                    </div>
                  
</>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      cell: (request) => (
<>
                    <div className="font-semibold">
                      ₹{Number(request.amount || 0).toLocaleString("en-IN")}
                    </div>

                    {request.couponCode && (
                      <div className="mt-0.5 text-[11px] text-success">
                        {request.couponCode}
                        {Number(request.discountAmount) > 0
                          ? ` −₹${Number(request.discountAmount).toLocaleString("en-IN")}`
                          : ""}
                      </div>
                    )}

                    <div className="mt-1 text-xs text-muted-foreground">
                      {(
                        request.featureKeys?.length || 0
                      ).toString()}{" "}
                      yr
                    </div>
                  
</>
      ),
    },
    {
      key: "evidence",
      header: "UTR / Evidence",
      cell: (request) => (
<>
                    {request.upiTransactionId ? (
                      <div className="font-mono text-xs text-foreground">
                        {request.upiTransactionId}
                      </div>
                    ) : (
                      <div className="text-xs text-warning">
                        Screenshot only
                      </div>
                    )}

                    {request.paymentScreenshot && (
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        Screenshot attached
                      </div>
                    )}
                  
</>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (request) => (
<>
<Status status={statusOf(request)} />
{statusOf(request) === "rejected" && request.rejectionReason && (
  <div className="mt-1 max-w-[180px] text-[11px] text-muted-foreground">{request.rejectionReason}</div>
)}
</>
      ),
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (request) => (
<>
                    <div className="text-sm text-muted-foreground">
                      {formatDate(request.submittedAt)}
                    </div>
                  
</>
      ),
    },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      cell: (request) => (
<>
<Button type="button" size="sm" variant={statusOf(request) === "pending" ? "default" : "secondary"} onClick={() => onView(request)}>
  <Eye className="h-4 w-4" />
  {statusOf(request) === "pending" ? "Review" : "Details"}
</Button>
</>
      ),
    },
  ];
}

export default function FeaturePaymentRequests({ requests = [], loading, onView }) {
  const { pageRows, pagination } = useClientPagination(requests);

  return (
    <DataList
      columns={columnsFor(onView)}
      rows={pageRows}
      rowActions={(request) => [
        { label: statusOf(request) === "pending" ? "Review" : "Details", icon: Eye, onSelect: () => onView(request) },
      ]}
      pagination={pagination}
      loading={loading}
      itemLabel="requests"
      empty={{
        icon: Clock3,
        title: "No feature payment requests",
        description: "When a business pays for features, the request lands here for verification before anything is switched on.",
      }}
    />
  );
}

const STATUS_ICONS = { approved: CheckCircle2, rejected: XCircle };

function Status({ status }) {
  const Icon = STATUS_ICONS[status] || Clock3;
  const known = STATUS_ICONS[status] ? status : "pending";

  return (
    <StatusBadge tone={statusTone(known)} className="capitalize">
      <Icon className="h-3.5 w-3.5" />
      {known}
    </StatusBadge>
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

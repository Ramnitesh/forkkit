"use client";

/* The customer's orders, a page at a time. */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { date, inr, onAccountKind, orderStatusTone, paymentSourceLabel } from "./format";
import DataList from "@/components/common/data-list";
import { useTenantStore } from "@/lib/business/tenant-store";
import StatusBadge from "@/components/common/status-badge";

const paymentTone = (order) =>
  onAccountKind(order) === "part"
    ? "warning"
    : String(order.paymentStatus).toLowerCase() === "paid"
      ? "success"
      : "danger";

/* A part paid bill (some of it on the customer's account) says so. */
const paymentStatusText = (order) =>
  onAccountKind(order) === "part" ? "Part paid" : order.paymentStatus;

function itemsSummary(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (!items.length) return "-";
  const shown = items.slice(0, 4).map((item) => `${item.qty || 1}× ${item.name || "Item"}`).join(", ");
  return items.length > 4 ? `${shown} +${items.length - 4} more` : shown;
}

export function CustomerOrders({
  id,
  detail,
  orders,
  paginatedOrders,
  currentPage,
  totalPages,
  pageSize,
  setCurrentPage,
  setPageSize,
}) {
  const router = useRouter();
  /* A salon or other service business has no pickup or delivery to show. */
  const isServiceBusiness = useTenantStore((state) => state.isSalon);
  const orderHref = (order) =>
    withReturnTo(
      `/business/orders?view=pos&orderId=${encodeURIComponent(order.id)}`,
      `/business/customers/${encodeURIComponent(id)}?tab=orders`,
    );
  const columns = [
    { key: "id", header: "Order", cell: (o) => <span className="font-bold text-foreground">#{String(o.id).slice(0, 8)}</span> },
    { key: "date", header: "Date", cell: (o) => <span className="text-muted-foreground">{date(o.createdAt)}</span> },
    ...(isServiceBusiness
      ? []
      : [{ key: "mode", header: "Type", cell: (o) => <span className="capitalize">{o.mode || "order"}</span> }]),
    { key: "items", header: "Items", cell: (o) => <span className="text-muted-foreground">{itemsSummary(o)}</span> },
    {
      key: "status",
      header: "Status",
      cell: (o) => (
        <StatusBadge tone={orderStatusTone(o.status)} className="capitalize">
          {o.status || "pending"}
        </StatusBadge>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      cell: (o) => {
        if (!o.paymentStatus) return "-";

        return (
          <div className="inline-flex flex-col items-center text-center">
            <StatusBadge tone={paymentTone(o)} className="capitalize">
              {paymentStatusText(o)}
            </StatusBadge>
            {paymentSourceLabel(o) && (
              <p className="mt-1 text-xs text-muted-foreground">{paymentSourceLabel(o)}</p>
            )}
          </div>
        );
      },
    },
    { key: "total", header: "Total", className: "text-right", cell: (o) => <span className="font-bold tabular-nums">{inr(o.total)}</span> },
  ];

  return (
    <DataList
      columns={columns}
      rows={paginatedOrders}
      rowKey="id"
      itemLabel="orders"
      empty={{ title: "No orders have been placed yet." }}
      onRowClick={(order) => router.push(orderHref(order))}
      renderCard={(order) => (
        <Link href={orderHref(order)} className="block" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold tracking-tight text-foreground">#{String(order.id).slice(0, 8)}</p>
                <StatusBadge tone={orderStatusTone(order.status)} className="capitalize">
                  {order.status || "pending"}
                </StatusBadge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {!isServiceBusiness && (
                  <>
                    <span className="capitalize">{order.mode || "order"}</span>
                    {" · "}
                  </>
                )}
                {date(order.createdAt)}
                {order.scheduledAt && ` · Scheduled ${date(order.scheduledAt)}`}
              </p>
              <div className="mt-2 text-xs text-muted-foreground">{itemsSummary(order)}</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex flex-col items-end text-right">
                <p className="text-sm font-bold tabular-nums text-foreground">{inr(order.total)}</p>
                {order.paymentStatus && (
                  <div className="mt-1 inline-flex flex-col items-center text-center">
                    <StatusBadge tone={paymentTone(order)} className="capitalize">
                      {paymentStatusText(order)}
                    </StatusBadge>
                    {paymentSourceLabel(order) && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{paymentSourceLabel(order)}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </Link>
      )}
      pagination={{
        page: currentPage,
        totalPages,
        totalItems: orders.length,
        pageSize,
        onPageChange: (nextPage) => setCurrentPage(Math.max(1, Math.min(nextPage, totalPages))),
        onPageSizeChange: (size) => {
          setPageSize(size);
          setCurrentPage(1);
        },
      }}
    />
  );
}

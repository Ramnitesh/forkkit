"use client";

/* The customer's orders, a page at a time. */

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import AppPagination from "@/components/ui/app-pagination";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { date, inr, orderStatusTone } from "./format";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";

const paymentTone = (order) => (String(order.paymentStatus).toLowerCase() === "paid" ? "success" : "danger");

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
  const orderHref = (order) =>
    withReturnTo(
      `/business/orders?view=pos&orderId=${encodeURIComponent(order.id)}`,
      `/business/customers/${encodeURIComponent(id)}`,
    );
  const columns = [
    { key: "id", header: "Order", cell: (o) => <span className="font-bold text-foreground">#{String(o.id).slice(0, 8)}</span> },
    { key: "date", header: "Date", cell: (o) => <span className="text-muted-foreground">{date(o.createdAt)}</span> },
    { key: "mode", header: "Type", cell: (o) => <span className="capitalize">{o.mode || "order"}</span> },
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
      cell: (o) =>
        o.paymentStatus ? (
          <StatusBadge tone={paymentTone(o)} className="capitalize">
            {o.paymentStatus}
          </StatusBadge>
        ) : (
          "-"
        ),
    },
    { key: "total", header: "Total", className: "text-right", cell: (o) => <span className="font-bold tabular-nums">{inr(o.total)}</span> },
  ];

  return (
    <Card className="border-border p-4 shadow-none sm:p-5">
      <div>
        <h2 className="font-semibold text-foreground">Recent orders</h2>
      </div>
      <div className="mt-3">
        <DataList
          bare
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
                    <span className="capitalize">{order.mode || "order"}</span>
                    {" · "}
                    {date(order.createdAt)}
                    {order.scheduledAt && ` · Scheduled ${date(order.scheduledAt)}`}
                  </p>
                  <div className="mt-2 text-xs text-muted-foreground">{itemsSummary(order)}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="flex flex-col items-end text-right">
                    <p className="text-sm font-bold tabular-nums text-foreground">{inr(order.total)}</p>
                    {order.paymentStatus && (
                      <StatusBadge tone={paymentTone(order)} className="mt-1 capitalize">
                        {order.paymentStatus}
                      </StatusBadge>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                </div>
              </div>
            </Link>
          )}
        />
      </div>

      {/* Pagination - shared customer-list pagination component */}
      {orders.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <AppPagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={orders.length}
            pageSize={pageSize}
            onPageChange={(nextPage) => {
              setCurrentPage(Math.max(1, Math.min(nextPage, totalPages)));
            }}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="orders"
          />
        </div>
      )}
    </Card>
  );
}

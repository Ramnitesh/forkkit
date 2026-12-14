"use client";

/* The customer's orders, a page at a time. */

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import AppPagination from "@/components/ui/app-pagination";
import { withReturnTo } from "@/lib/orders/invoice-share";
import { orderBalanceDue } from "@/lib/payments/order-payments";
import { date, inr, orderStatusTone } from "./format";
import { Empty } from "./membership-detail";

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
  return (
    <Card className="border-border p-4 shadow-none sm:p-5">
      <div>
        <h2 className="font-semibold text-foreground">Recent orders</h2>
      </div>
      {detail.orders?.length ? (
        <div className="mt-3 divide-y border-t border-border">
          {paginatedOrders.map((order) => {
            const items = Array.isArray(order.items) ? order.items : [];
            const status = String(order.status || "").toLowerCase();
            /*
             * A cancelled or refunded record owes nothing - showing a
             * due badge on it would read as money the customer still
             * has to pay. Everything else gets the shared settle
             * rule (wallet draws + collected cash/UPI/card), the same
             * one the register uses.
             */
            const balanceDue = [
              "cancelled",
              "canceled",
              "refunded",
            ].includes(status)
              ? null
              : orderBalanceDue(order);

            return (
              <Link
                key={order.id}
                href={withReturnTo(
                  `/business/orders?view=pos&orderId=${encodeURIComponent(order.id)}`,
                  `/business/customers/${encodeURIComponent(id)}`,
                )}
                className="group block border-b border-border/60 py-3.5 transition-colors last:border-0 hover:bg-muted/40"
              >
                <div className="flex items-center gap-3">
                  {/* Left: Order details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold tracking-tight text-foreground">
                        #{String(order.id).slice(0, 8)}
                      </p>

                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${orderStatusTone(order.status)}`}
                      >
                        {order.status || "pending"}
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-muted-foreground">
                      <span className="capitalize">
                        {order.mode || "order"}
                      </span>
                      {" · "}
                      {date(order.createdAt)}
                      {order.scheduledAt &&
                        ` · Scheduled ${date(order.scheduledAt)}`}
                    </p>

                    {items.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
                        {items.slice(0, 4).map((item, index) => (
                          <span
                            key={`${item.name || "item"}-${index}`}
                            className="text-xs text-muted-foreground"
                          >
                            <b className="font-semibold text-foreground">
                              {item.qty || 1}×
                            </b>{" "}
                            {item.name || "Item"}
                          </span>
                        ))}

                        {items.length > 4 && (
                          <span className="text-xs font-semibold text-primary">
                            +{items.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: Amounts and arrow */}
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="flex flex-col items-end text-right">
                      <p className="text-sm font-bold tabular-nums text-foreground">
                        {inr(order.total)}
                      </p>

                      {order.paymentStatus && (
                        <span
                          className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                            String(order.paymentStatus).toLowerCase() ===
                            "paid"
                              ? "bg-success-surface text-success-foreground"
                              : "bg-danger-surface text-danger-foreground"
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      )}

                      <div className="mt-2 space-y-1 text-[10px] text-muted-foreground">
                        <p className="tabular-nums">
                          Subtotal: {inr(order.subtotal)}{" "}
                          {Number(order.deliveryFee) > 0 && (
                            <> + Delivery: {inr(order.deliveryFee)}</>
                          )}
                        </p>
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty text="No orders have been placed yet." />
      )}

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

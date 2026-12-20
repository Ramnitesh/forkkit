"use client";

import { useState } from "react";
import DataList from "@/components/common/data-list";
import { STAGE_THEMES, DEFAULT_STAGE_THEME, STAGE_HINTS } from "./stage-theme";
import { OrderCard, orderColumns } from "./order-columns";
import { orderRowActions } from "./order-row-actions";
import { stageKeyForStatus } from "@/lib/orders/order-status-config";
import { OrderPayDialog } from "./order-pay-dialog";
import { getUpiPaymentForOrder } from "@/lib/payments/payment-settings";

export function OrderList({
  activeStageDef,
  stageOrders,
  total,
  stageCounts,
  page,
  totalPages,
  pageSize,
  setPage,
  setPageSize,
  getRecordType,
  stages,
  tenantInfo,
  getTimeAgo,
  openOrder,
  isSalon,
  openInvoice,
  me,
  setConfirmDelete,
  workflowStages,
}) {
  const [payOrder, setPayOrder] = useState(null);

  const ctx = { getRecordType, getTimeAgo, stages, workflowStages, isSalon };
  const columns = orderColumns(ctx);
  const rowActions = (order) =>
    orderRowActions({
      order,
      upiPayment: getUpiPaymentForOrder(tenantInfo, order),
      completed: stageKeyForStatus(stages, order.status) === "completed",
      me,
      onPay: setPayOrder,
      openInvoice,
      setConfirmDelete,
    });

  return (
    <main className="bg-card rounded-xl border border-border shadow-none overflow-hidden">
      <div className="flex flex-col gap-1 px-5 py-3.5 bg-muted/70 border-b border-border sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Current Stage:
          </span>
          {activeStageDef && (
            <span
              className={`px-2 py-0.5 rounded border text-xs font-semibold ${(STAGE_THEMES[activeStageDef.key] || DEFAULT_STAGE_THEME).badgeActive}`}
            >
              {STAGE_HINTS[activeStageDef.key] || activeStageDef.label}
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          Showing{" "}
          <span className="font-semibold text-foreground">
            {stageOrders.length}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-foreground">{total}</span>{" "}
          matching items
          {activeStageDef &&
            total !== (stageCounts[activeStageDef.key] || 0) && (
              <span className="text-muted-foreground/60">
                {" "}
                · {stageCounts[activeStageDef.key] || 0} total in this
                stage
              </span>
            )}
        </div>
      </div>
      <DataList
        bare
        columns={columns}
        rows={stageOrders}
        renderCard={(order) => <OrderCard order={order} ctx={ctx} />}
        rowActions={rowActions}
        onRowClick={openOrder}
        itemLabel="orders"
        empty={{ title: "No orders in this stage" }}
        pagination={{
          page,
          totalPages,
          totalItems: total,
          pageSize,
          onPageChange: setPage,
          onPageSizeChange: setPageSize,
        }}
      />
      <OrderPayDialog
        payment={payOrder && getUpiPaymentForOrder(tenantInfo, payOrder)}
        customerName={payOrder?.customer?.name}
        onClose={() => setPayOrder(null)}
      />
    </main>
  );
}

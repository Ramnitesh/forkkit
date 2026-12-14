"use client";

import { useState } from "react";
import AppPagination from "@/components/ui/app-pagination";
import { STAGE_THEMES, DEFAULT_STAGE_THEME, STAGE_HINTS } from "./stage-theme";
import { OrderCards } from "./order-cards";
import { OrderTable } from "./order-table";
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
      {/* Mobile Card View */}
      <OrderCards
        stageOrders={stageOrders}
        getRecordType={getRecordType}
        stages={stages}
        tenantInfo={tenantInfo}
        getTimeAgo={getTimeAgo}
        openOrder={openOrder}
        isSalon={isSalon}
        openInvoice={openInvoice}
        me={me}
        setConfirmDelete={setConfirmDelete}
        onPay={setPayOrder}
      />
      {/* Desktop Table View */}
      <OrderTable
        stageOrders={stageOrders}
        getRecordType={getRecordType}
        getTimeAgo={getTimeAgo}
        tenantInfo={tenantInfo}
        stages={stages}
        workflowStages={workflowStages}
        openOrder={openOrder}
        isSalon={isSalon}
        openInvoice={openInvoice}
        me={me}
        setConfirmDelete={setConfirmDelete}
        onPay={setPayOrder}
      />
      <AppPagination
        page={page}
        totalPages={totalPages}
        totalItems={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        itemLabel="orders"
        className="bg-muted/50"
      />
      <OrderPayDialog
        payment={payOrder && getUpiPaymentForOrder(tenantInfo, payOrder)}
        customerName={payOrder?.customer?.name}
        onClose={() => setPayOrder(null)}
      />
    </main>
  );
}

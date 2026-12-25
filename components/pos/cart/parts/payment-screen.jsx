"use client";

/*
 * Collecting one bill: the amount, then how it is paid. A new way to pay
 * belongs here (or in PaymentPanel), not on the cart.
 */

import Modal from "@/components/ui/modal";
import { inr } from "@/components/pos/shared/pos-utils";
import MembershipChoices from "./membership-choices";
import PaymentBreakdown, { BillLine, PayTotal } from "./payment-breakdown";
import PaymentHistory from "./payment-history";
import PaymentPanel from "./payment-panel";
import { MessageCircle, Printer, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PaymentScreen({
  open,
  onClose,
  customerName,
  itemCount,
  pricing,
  taxRate,
  onTaxRateChange,
  collectedAmount,
  onOpenDiscount,
  loading,
  membershipChoices,
  onMembershipChange,
  chargeButton,
  settled = false,
  history = [],
  historyDue = 0,
  historyMembership = null,
  canShowProof = false,
  paymentScreenshot = null,
  onOpenProof,
  onClosePaid,
  onSendInvoice,
  onPrintSlip,
  printingSlip,
  ...panel
}) {
  const showChoices = panel.paymentMode === "membership" && membershipChoices.length > 1;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={settled ? "Payment" : "Collect payment"}
      description={`${customerName || "Walk-in"} · ${itemCount} item${itemCount === 1 ? "" : "s"}`}
      maxWidth="max-w-md"
      footer={
        <div className="w-full">
          {settled ? (
            <Button type="button" variant="secondary" className="h-11 w-full rounded-xl text-sm font-bold" onClick={onClosePaid}>
              Close
            </Button>
          ) : (
            chargeButton
          )}
        </div>
      }
      bodyClassName="space-y-4"
    >
      {settled ? (
        <>
          <PaymentHistory
            lines={history}
            due={historyDue}
            pricing={pricing}
            membership={historyMembership}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-9 px-2 text-[11px]"
              onClick={onPrintSlip}
              disabled={!onPrintSlip || printingSlip}
            >
              <Printer className="mr-1 h-3.5 w-3.5 shrink-0" />
              Payment slip
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-9 px-2 text-[11px]"
              onClick={panel.onOpenInvoice}
              disabled={!panel.onOpenInvoice}
            >
              <ReceiptText className="mr-1 h-3.5 w-3.5 shrink-0" />
              View invoice
            </Button>
          </div>
          <Button
            type="button"
            className="h-9 w-full bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 disabled:opacity-50"
            onClick={onSendInvoice}
            disabled={!onSendInvoice}
          >
            <MessageCircle className="mr-1.5 h-4 w-4" />
            Send invoice on WhatsApp
          </Button>
          {canShowProof && (
            <button
              type="button"
              onClick={onOpenProof}
              className="flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
            >
              {paymentScreenshot ? "View payment proof" : "Add payment proof"}
            </button>
          )}
        </>
      ) : (
        <>
        <BillLine pricing={pricing} />

        <PaymentPanel
          {...panel}
          accountsLoading={loading}
          paymentScreenshot={paymentScreenshot}
          membershipChoices={
            showChoices ? (
              <MembershipChoices
                choices={membershipChoices}
                selectedId={panel.membership?.id}
                onSelect={onMembershipChange}
                disabled={panel.controlsDisabled}
                selectedPays={panel.membershipPart}
              />
            ) : null
          }
        />

        <div className="rounded-2xl bg-muted px-4 py-3 text-sm [&>*+*]:mt-2 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-2">
          <PaymentBreakdown {...panel} />

          <PayTotal
            pricing={pricing}
            taxRate={taxRate}
            onTaxRateChange={onTaxRateChange}
            onOpenDiscount={onOpenDiscount}
            membershipPercent={panel.membership?.discountPercent}
            disabled={panel.controlsDisabled}
            chargeAmount={panel.chargeAmount}
            collectedAmount={collectedAmount}
            isTopUp={panel.isTopUp}
          />
        </div>
        </>
      )}
    </Modal>
  );
}

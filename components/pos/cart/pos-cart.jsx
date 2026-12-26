"use client";

import { useEffect, useState } from "react";
import {
  Bike,
  CheckCircle2,
  ChevronRight,
  History,
  LayoutGrid,
  Maximize2,
  Lock,
  LockOpen,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import { inr, isFreeResourceLine, orderItemsFromCart, paymentLabel } from "@/components/pos/shared/pos-utils";
import { membershipPayable } from "@/lib/growth/membership-balance";
import { rankMemberships } from "@/lib/growth/membership-choice";
import { lineProductId } from "@/lib/growth/membership-scope";
import FullScreenCart from "./parts/full-screen-cart";
import CustomerCard from "./parts/customer-card";
import ModeStrip from "./parts/mode-strip";
import BillSummary from "./parts/bill-summary";
import PaidActions from "./parts/paid-actions";
import AttachedResources from "./parts/attached-resources";
import { getOrderBill } from "@/lib/payments/order-bill";
import { resolvePaymentSettings } from "@/lib/payments/payment-settings";
import PaymentPanel from "./parts/payment-panel";
import { previousDuesFor } from "@/lib/pos/customer-dues";
import PaymentScreen from "./parts/payment-screen";
import PaymentProofDialog from "./parts/payment-proof-dialog";
import CartLine from "./parts/cart-line";
import ItemPreviewDialog from "./parts/item-preview-dialog";
import { buildCashSuggestions, modeLabel } from "./parts/cart-helpers";

const FULFILLMENT = [
  { id: "dine-in", label: "Dine In", icon: UtensilsCrossed },
  { id: "pickup", label: "Pickup", icon: ShoppingBag },
  { id: "delivery", label: "Delivery", icon: Bike },
];

export default function PosCart({
  tenant,
  cart,
  customer,
  membership,
  memberships = [],
  onMembershipChange,
  onOpenPayment,
  accountsLoading = false,
  splitDialogOpen = false,
  walletInfo,
  membershipFeatureEnabled = true,
  walletFeatureEnabled = true,
  applyMembership,
  pricing,
  mode,
  onModeChange,
  supportsDelivery,
  bookingRecord = false,
  taxRate,
  onTaxRateChange,
  billing,
  onBillingChange,
  invoiced = false,
  onQtyChange,
  onAddLine,
  onRemove,
  onNotes,
  onSaveNotes,
  staffList,
  canAssignStaff,
  defaultStaffId,
  onPickCustomer,
  onClearCustomer,
  onCustomerChanged,
  onToggleMembership,
  onOpenDiscount,
  onOpenProducts,
  onOpenInvoice,
  onSendInvoice,
  onPrintSlip,
  printingSlip,
  paymentMode,
  onPaymentModeChange,
  tender,
  onTenderChange,
  splitPayments,
  onOpenSplit,
  onClearSplit,
  onCharge,
  busy,
  charging,
  posConfig,
  /*
   * The order currently open in the register may already be settled - an
   * order recalled from the held list can have collected its full bill.
   * `chargedMode` names the rail it was paid on so the mode strip can show
   * that method as the selected one while blocking edits.
   */
  alreadyPaid = false,
  topUpDue = 0,
  collectedAmount = 0,
  linePayments = null,
  chargedMode = null,
  paymentRecord = null,
  paymentType = "",
  orderId = null,
  paymentScreenshot = "",
  onProofUploaded,
  /*
   * The resolved payment-state key from THE shared resolver
   * (lib/payments/order-payment-state.js) - "refunded" / "nothing" / ... - so the
   * register wordings agree by construction with the orders list row and
   * the detail view for the same record.
   */
  paymentStateKey = "",
  /*
   * The two optional order details the New Order dialog on the Orders page
   * ships - where the order happens and when. Both are typed by the
   * counter, both are sent with the order payload, and both stay editable
   * until the register's record is closed.
   */
  posAddress = "",
  posSchedule = "",
  posNotes = "",
  /*
   * The open record's status, so the charge area can speak honestly about
   * closed bills: a cancelled order must not offer a charge button quoting
   * its total.
   */
  draftStatus = "",
  editLocked = false,
  readOnly = false,
  canUnlockEdit = false,
  onUnlockEdit,
}) {
  const membershipLines = membership ? orderItemsFromCart(cart) : [];
  const membershipChoices = rankMemberships(memberships, membershipLines);
  /* Why the plan can't pay for anything in this cart; empty when it can. */
  const membershipReason = membershipChoices.find((choice) => choice.membership.id === membership?.id)?.reason || "";
  /* Selectable while any of them can pay: the choice is made after picking it. */
  const membershipAvailable = membershipChoices.some((choice) => choice.usable);
  const membershipCredit = Number(membership?.remaining || 0);
  /* How the part the membership can't pay is collected. */
  const [restMethod, setRestMethod] = useState("cash");
  const [proofOpen, setProofOpen] = useState(false);
  const [itemsFullScreen, setItemsFullScreen] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);

  /* A saved customer's wallet and memberships load when they are picked, so the card knows what it has to show. */
  useEffect(() => {
    if (customer?.id) onOpenPayment?.();
  }, [customer?.id]);
  const [previewItem, setPreviewItem] = useState(null);
  const [payOpen, setPayOpen] = useState(false);
  /* Opened to read a collected bill, not to collect: a fresh charge closes the screen instead. */
  const [payReadOnly, setPayReadOnly] = useState(false);

  const isCancelledDraft =
    String(draftStatus || "")
      .trim()
      .toLowerCase() === "cancelled";

  const isCompletedDraft =
    String(draftStatus || "")
      .trim()
      .toLowerCase() === "completed";

  /*
   * A bill that has already collected money and still owes for lines added
   * afterwards: keep the collected amount as it is and collect only the
   * difference. This is true both when the saved record was fully settled
   * before the new lines (the common case) and when those lines were saved
   * on their own and left a balance - either way the old money stays put.
   * Completed records are excluded: their payment is handled by the
   * completed-balance flow, not as a register top-up.
   */
  const isTopUp =
    !isCompletedDraft &&
    !isCancelledDraft &&
    Number(collectedAmount || 0) > 0.01 &&
    Number(topUpDue || 0) > 0.01;

  /*
   * Payment selection:
   *
   * 1. Existing paid/cancelled order:
   *    Select the actual payment method recorded on the order.
   *
   * 2. New order without a selected payment method:
   *    Default to UPI.
   *
   * 3. Existing unpaid order with a selected payment method:
   *    Preserve its current selection.
   */
  useEffect(() => {
    if ((alreadyPaid && !isTopUp) || isCancelledDraft) {
      /*
       * "membership" can only be selected once the membership is loaded:
       * the register resets it to cash otherwise, and the two would loop.
       * The strip highlights chargedMode on its own in the meantime.
       */
      const selectable = chargedMode !== "membership" || membershipAvailable;

      if (chargedMode && selectable && paymentMode !== chargedMode) {
        onPaymentModeChange?.(chargedMode);
      }

      return;
    }

    if (!paymentMode) {
      onPaymentModeChange?.("upi");
    }
  }, [
    alreadyPaid,
    isTopUp,
    isCancelledDraft,
    chargedMode,
    paymentMode,
    onPaymentModeChange,
    membershipAvailable,
  ]);

  /* Free resources are attached to a booking, not billed on it. */
  const billLines = cart.filter((item) => !isFreeResourceLine(item));
  const attached = cart.filter(isFreeResourceLine);
  const itemCount = billLines.reduce((sum, item) => sum + Number(item.qty || 0), 0);

  const bill = paymentRecord ? getOrderBill(paymentRecord) : null;
  const history = bill && !isCancelledDraft ? bill.payments : [];
  const isSplitPaid = history.filter((line) => line.key !== "points").length > 1;

  const isUpiPaid =
    chargedMode === "upi" || /upi/i.test(String(paymentType || ""));

  const paidModeLabel = isSplitPaid
    ? "Split payment"
    : isUpiPaid
    ? "UPI"
    : chargedMode
      ? paymentLabel(chargedMode)
      : "";

  const canShowProof = isUpiPaid || Boolean(paymentScreenshot);

  /*
   * The resolver's word is the only judge for what happened to a cancelled
   * bill: "refunded" = the money went back, "nothing" = no payment taken.
   */
  const cancelledTookMoney = isCancelledDraft && paymentStateKey === "refunded";

  const lockEdits = Boolean(editLocked);
  const hasSplit = splitPayments?.length > 0;

  const billAmount = isTopUp
    ? Number(topUpDue || 0)
    : Math.max(0, pricing.total - (pricing.pointsValue || 0));

  /* The customer's earlier outstanding is collected with a fresh bill. */
  const previousDues = previousDuesFor({
    customer,
    paymentMode,
    blocked: isTopUp || isCompletedDraft || isCancelledDraft || alreadyPaid || billAmount <= 0,
  });
  const chargeAmount = Math.round((billAmount + previousDues) * 100) / 100;

  const splitTotal = (splitPayments || []).reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );

  const splitMismatch = hasSplit && Math.abs(splitTotal - chargeAmount) > 0.01;

  const membershipTender =
    !hasSplit && paymentMode === "membership" && Boolean(membership) && (!alreadyPaid || isTopUp);
  const covered = membership?.coveredProductIds;
  const lineSum = (lines) =>
    lines.reduce((sum, line) => sum + Number(line.unitPrice || 0) * Number(line.qty || 1), 0);
  const membershipPart = membershipTender
    ? Math.min(
        membershipPayable({
          owed: chargeAmount,
          subtotal: lineSum(membershipLines),
          eligibleAmount: lineSum(
            covered ? membershipLines.filter((line) => covered.includes(lineProductId(line))) : membershipLines,
          ),
          discount: pricing.membershipDiscount,
          restricted: Boolean(covered),
        }),
        membershipCredit,
      )
    : 0;
  const membershipRest = membershipTender
    ? Math.max(0, Math.round((chargeAmount - membershipPart) * 100) / 100)
    : 0;
  /* The whole bill is plan-covered and only the credit is short: the owner may put the rest on the membership. */
  const membershipCanOverdraw =
    membershipTender &&
    !membership?.isShared &&
    membershipRest > 0.01 &&
    membershipPart > 0 &&
    membershipPayable({
      owed: chargeAmount,
      subtotal: lineSum(membershipLines),
      eligibleAmount: lineSum(
        covered ? membershipLines.filter((line) => covered.includes(lineProductId(line))) : membershipLines,
      ),
      discount: pricing.membershipDiscount,
      restricted: Boolean(covered),
    }) >= chargeAmount - 0.01;
  /* Nothing for the membership to pay: another method has to be picked. */
  const membershipShort = membershipTender && chargeAmount > 0 && membershipPart <= 0;

  const cashShort =
    !hasSplit &&
    paymentMode === "cash" &&
    tender !== "" &&
    Number(tender) + 0.01 < chargeAmount;

  const walletShort =
    !hasSplit &&
    paymentMode === "wallet" &&
    Number(walletInfo?.balance || 0) + 0.01 < chargeAmount;

  /* The wallet or membership being charged has to have arrived. */
  const awaitingAccount = accountsLoading && ["wallet", "membership"].includes(paymentMode);

  /* A collected bill: the button reopens the payment screen to read how it was paid. */
  const viewingPaid = cart.length > 0 && alreadyPaid && !isTopUp && !isCancelledDraft;

  const collectable =
    cart.length > 0 && (!alreadyPaid || isTopUp) && !isCancelledDraft;

  /* Done once the bill is collected (or emptied). */
  useEffect(() => {
    if (!collectable && !(viewingPaid && payReadOnly)) {
      setPayOpen(false);
      setPayReadOnly(false);
    }
  }, [collectable, viewingPaid, payReadOnly]);

  const openPaidPayment = () => {
    onOpenPayment?.();
    setPayReadOnly(true);
    setPayOpen(true);
  };

  const openPayment = () => {
    onOpenPayment?.();
    setPayOpen(true);
  };

  const canCharge =
    !awaitingAccount &&
    cart.length > 0 &&
    (!alreadyPaid || isTopUp) &&
    !isCancelledDraft &&
    !lockEdits &&
    !busy &&
    !charging &&
    !splitMismatch &&
    !membershipShort &&
    !cashShort &&
    !walletShort &&
    (hasSplit || paymentMode !== "membership" || membershipAvailable);

  const controlsDisabled = busy || charging || lockEdits;

  const change = Math.max(0, Number(tender || 0) - chargeAmount);

  const exactCash = Math.max(0, Math.round(chargeAmount * 100) / 100);
  const suggestions = buildCashSuggestions(chargeAmount);

  const chargeButton = (
    <Button
      type="button"
      variant={viewingPaid ? "outline" : "primary"}
      className={`h-auto min-h-11 w-full whitespace-normal rounded-xl py-2 text-sm font-bold disabled:opacity-50 ${
        viewingPaid ? "border-success/40 bg-success-surface text-success hover:bg-success-surface/80" : ""
      }`}
      title={viewingPaid ? "View payment history" : undefined}
      disabled={viewingPaid ? false : !canCharge}
      onClick={viewingPaid ? openPaidPayment : () => onCharge({ restMethod })}
    >
      {charging ? (
        <span className="flex items-center gap-2">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          Processing...
        </span>
      ) : cancelledTookMoney ? (
        <span className="flex items-center gap-1.5">
          <RotateCcw className="h-4 w-4" />
          {"Payment refunded · Nothing to pay"}
        </span>
      ) : isCancelledDraft ? (
        <span className="flex items-center gap-1.5">
          <XCircle className="h-4 w-4" />
          {"Nothing to pay · Cancelled"}
        </span>
      ) : alreadyPaid && !isTopUp ? (
        <span className="flex min-w-0 flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center">
          <History className="h-4 w-4 shrink-0" />
          {`History ${inr(pricing.total)}${paidModeLabel ? ` • ${paidModeLabel}` : ""}`}
          <span className="ml-1 flex items-center text-[10px] font-semibold uppercase tracking-wide opacity-80">
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </span>
      ) : isTopUp ? (
        `Charge ${inr(chargeAmount)} for new items`
      ) : (
        `Charge ${inr(chargeAmount)}`
      )}
    </Button>
  );

  const panelProps = {
    cart,
    splitPayments,
    splitTotal,
    splitMismatch,
    chargeAmount,
    billAmount,
    previousDues,
    hasCustomer: Boolean(customer?.id || customer?.phone),
    customerOutstanding: Number(customer?.outstandingAmount || 0),
    onOpenSplit,
    onClearSplit,
    onOpenInvoice,
    membershipFeatureEnabled,
    walletFeatureEnabled,
    membership,
    membershipAvailable,
    membershipCredit,
    membershipShort,
    membershipReason,
    membershipPart,
    membershipRest,
    membershipCanOverdraw,
    restMethod,
    onRestMethodChange: setRestMethod,
    walletInfo,
    walletShort,
    paymentMode,
    onPaymentModeChange,
    chargedMode,
    alreadyPaid,
    isTopUp,
    isCancelledDraft,
    cancelledTookMoney,
    lockEdits,
    controlsDisabled,
    busy,
    charging,
    orderId,
    paymentScreenshot,
    setProofOpen,
    suggestions,
    exactCash,
    tender,
    onTenderChange,
    change,
    upi: resolvePaymentSettings(tenant).upi,
  };

  const collectButton = (
    <Button
        type="button"
        variant="primary"
        className="h-12 w-full rounded-xl text-sm font-bold"
        disabled={lockEdits || busy || charging}
        onClick={openPayment}
      >
        {isTopUp ? `Collect for new items` : `Collect · ${inr(Math.max(0, Number(pricing.subtotal || 0)))} + GST`}
      </Button>
  );

  const availableModes = posConfig?.modes?.length
    ? FULFILLMENT.filter((item) => posConfig.modes.includes(item.id))
    : FULFILLMENT;

  /* Service businesses tag the staff who did each service, for their commission. */
  const showLineStaff =
    Boolean(canAssignStaff) &&
    Boolean(
      posConfig?.requireStaff ||
        posConfig?.allowAppointments ||
        posConfig?.isService ||
        mode === "appointment",
    );

  const hasCustomerDetails = Boolean(posAddress || posSchedule || posNotes);

  if (itemsFullScreen) {
    return (
      <FullScreenCart
        tenant={tenant}
        cart={billLines}
        attached={attached}
        mode={posConfig?.showModes === false ? null : mode}
        linePayments={linePayments}
        previewItem={previewItem}
        setPreviewItem={setPreviewItem}
        setItemsFullScreen={setItemsFullScreen}
        onOpenProducts={onOpenProducts}
        controlsDisabled={controlsDisabled}
        onQtyChange={onQtyChange}
        onAddLine={onAddLine}
        onRemove={onRemove}
        onNotes={onNotes}
        onSaveNotes={onSaveNotes}
        staffList={showLineStaff ? staffList || [] : null}
        staffNames={staffList}
        defaultStaffId={defaultStaffId}
      />
    );
  }

  return (
    <aside className="flex h-full min-h-0 w-full flex-1 flex-col border-t border-border bg-card lg:w-[430px] lg:flex-none lg:border-l lg:border-border lg:shadow-none xl:w-[480px] 2xl:w-[520px]">
      <div className="shrink-0 px-3 py-1.5 sm:px-4 sm:py-2.5">
        <div className="space-y-1 pb-1 sm:space-y-2 sm:pb-2.5">
          {lockEdits && canUnlockEdit && onUnlockEdit ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/20 bg-warning-surface px-2 py-1.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold text-warning-foreground">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                This order is locked. Unlock it to make changes.
              </p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 rounded-lg px-2 text-[10px] font-semibold"
                onClick={onUnlockEdit}
              >
                <LockOpen className="mr-1 h-3 w-3" />
                Unlock
              </Button>
            </div>
          ) : null}

          <CustomerCard
            customer={customer}
            walletInfo={walletInfo}
            posAddress={posAddress}
            posSchedule={posSchedule}
            posNotes={posNotes}
            hasCustomerDetails={hasCustomerDetails}
            detailsExpanded={detailsExpanded}
            setDetailsExpanded={setDetailsExpanded}
            memberships={memberships}
            walletFeatureEnabled={walletFeatureEnabled}
            membershipFeatureEnabled={membershipFeatureEnabled}
            onPickCustomer={onPickCustomer}
            onClearCustomer={onClearCustomer}
            onCustomerChanged={onCustomerChanged}
            controlsDisabled={controlsDisabled}
          />
        </div>

        <div className="flex items-center justify-between border-t border-border pt-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <ReceiptText className="h-3.5 w-3.5 shrink-0 text-primary" />
            <p className="truncate text-xs font-semibold text-foreground">
              {itemCount} {itemCount === 1 ? "item" : "items"}
              {posConfig?.showModes === false ? "" : ` · ${modeLabel(mode)}`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-6 gap-1 rounded-lg px-2 text-[10px]"
              onClick={() => setItemsFullScreen((value) => !value)}
              aria-label={
                itemsFullScreen ? "Exit full screen" : "Expand current order"
              }
              title={itemsFullScreen ? "Exit full screen" : "Expand"}
            >
              <Maximize2 className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-6 gap-1 rounded-lg px-2 text-[10px] lg:hidden"
              onClick={onOpenProducts}
              disabled={controlsDisabled || !onOpenProducts}
            >
              <LayoutGrid className="h-3 w-3" />
              Add item
            </Button>
          </div>
        </div>

        <ModeStrip
          posConfig={posConfig}
          onModeChange={onModeChange}
          bookingRecord={bookingRecord}
          availableModes={availableModes}
          mode={mode}
          lockEdits={lockEdits}
          supportsDelivery={supportsDelivery}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          className={`flex-1 overflow-y-auto px-3 py-2 ${cart.length ? "min-h-[22vh] sm:min-h-0" : "min-h-[160px]"}`}
        >
          <AttachedResources resources={attached} onRemove={onRemove} disabled={controlsDisabled} />
          {billLines.length === 0 ? (
            <div className="flex h-full min-h-[160px] flex-col items-center justify-center px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-300">
                <ReceiptText className="h-6 w-6" />
              </div>
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                Bill is empty
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/60">
                Tap a product to start a bill.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {billLines.map((item, index) => (
                <CartLine
                  key={`${item.lineId}-${index}`}
                  item={item}
                  messageLabel={resolveProductMessage(tenant || {}).label}
                  onQtyChange={onQtyChange}
                  onAddLine={onAddLine}
                  onRemove={onRemove}
                  onNotes={onNotes}
                  onSaveNotes={onSaveNotes}
                  staffList={showLineStaff ? staffList || [] : null}
                  staffNames={staffList}
                  defaultStaffId={defaultStaffId}
                  onPreview={setPreviewItem}
                  disabled={controlsDisabled}
                  payment={linePayments ? linePayments.get(item.lineId) : null}
                />
              ))}
            </div>
          )}
        </div>

        {cart.length > 0 ? (
          <div className="shrink-0 border-t border-border bg-card sm:max-h-none sm:overflow-visible">
            <BillSummary
              pricing={pricing}
              billing={billing}
              onBillingChange={onBillingChange}
              invoiced={invoiced}
              controlsDisabled={controlsDisabled}
              collectedAmount={collectedAmount}
              alreadyPaid={alreadyPaid}
              isTopUp={isTopUp}
            />

            <div
              className={`border-t border-border px-3 ${alreadyPaid && !isTopUp && !isCancelledDraft ? "space-y-1 py-1.5" : "space-y-1 pb-1.5 sm:space-y-2 sm:pb-3"}`}
            >
              {alreadyPaid && !isTopUp && !isCancelledDraft ? (
                <PaidActions
                  onSendInvoice={onSendInvoice}
                  onOpenProducts={onOpenProducts}
                  busy={busy}
                  charging={charging}
                  chargeButton={chargeButton}
                />
              ) : isCancelledDraft ? (
                <PaymentPanel {...panelProps} />
              ) : (
                <div className="hidden lg:block">{collectButton}</div>
              )}

              {isCancelledDraft ? (
                <>
                  {chargeButton}
                  <p
                    className={`text-center text-[9px] font-medium ${
                      cancelledTookMoney ? "text-info" : "text-muted-foreground"
                    }`}
                  >
                    {cancelledTookMoney
                      ? "This order was cancelled after its payment was taken - the money went back (payment refunded). Reopen its status to charge again."
                      : "This order was cancelled before any payment was taken - there is nothing to refund. Reopen its status to charge again."}
                  </p>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {cart.length > 0 && (!alreadyPaid || isTopUp) && !isCancelledDraft ? (
        <div className="shrink-0 border-t border-border bg-card px-3 pb-2 pt-2 shadow-none lg:hidden">
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={onOpenProducts}
              disabled={busy || charging || !onOpenProducts}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-input bg-secondary text-secondary-foreground transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Menu"
              title="Menu"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">{collectButton}</div>
          </div>
        </div>
      ) : null}

      <PaymentScreen
        {...panelProps}
        /* Steps aside for the split and proof dialogs, which sit below it. */
        open={payOpen && (collectable || (viewingPaid && payReadOnly)) && !splitDialogOpen && !proofOpen}
        onClose={() => setPayOpen(false)}
        customerName={customer?.name || customer?.phone}
        itemCount={itemCount}
        pricing={pricing}
        taxRate={taxRate}
        onTaxRateChange={onTaxRateChange}
        collectedAmount={collectedAmount}
        onOpenDiscount={onOpenDiscount}
        loading={accountsLoading}
        membershipChoices={membershipChoices}
        onMembershipChange={onMembershipChange}
        chargeButton={chargeButton}
        settled={viewingPaid}
        history={history}
        historyDue={isTopUp ? Number(topUpDue || 0) : bill?.amountDue || 0}
        historyMembership={
          memberships.find((choice) => choice.planId && choice.planId === paymentRecord?.membershipPlanId) ||
          membership
        }
        canShowProof={canShowProof}
        paymentScreenshot={paymentScreenshot}
        onOpenProof={() => setProofOpen(true)}
        onClosePaid={() => setPayOpen(false)}
        onSendInvoice={onSendInvoice}
        onPrintSlip={onPrintSlip}
        printingSlip={printingSlip}
      />

      <PaymentProofDialog
        proofOpen={proofOpen}
        setProofOpen={setProofOpen}
        orderId={orderId}
        paymentScreenshot={paymentScreenshot}
        onProofUploaded={onProofUploaded}
        readOnly={readOnly}
      />

      <ItemPreviewDialog
        item={previewItem}
        messageLabel={resolveProductMessage(tenant || {}).label}
        onClose={() => setPreviewItem(null)}
      />
    </aside>
  );
}

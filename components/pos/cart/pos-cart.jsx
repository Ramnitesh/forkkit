"use client";

import { useState } from "react";
import Link from "next/link";

import {
  BadgePercent,
  Banknote,
  Bike,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Crown,
  LayoutGrid,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Minus,
  PencilLine,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Split,
  StickyNote,
  Trash2,
  UserRound,
  UtensilsCrossed,
  XCircle,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import OrderItemOptions from "@/components/business/OrderItemOptions";
import { resolveProductMessage } from "@/lib/product-message";
import { inr, paymentLabel } from "@/components/pos/shared/pos-utils";
import { featureDetailsHref } from "@/lib/feature-upgrade";

const PAYMENT_METHODS = [
  { id: "cash", label: "Cash", icon: Banknote },
  { id: "upi", label: "UPI", icon: Smartphone },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "membership", label: "Membership", icon: Crown },
  { id: "wallet", label: "Wallet", icon: Wallet },
];

/* Payment rails whose feature must be enabled before they can be used. */
const FEATURE_HELP = {
  membership: { featureKey: "membership", label: "Membership" },
  wallet: { featureKey: "customerWallet", label: "Customer Wallet" },
};

const FULFILLMENT = [
  { id: "dine-in", label: "Dine In", icon: UtensilsCrossed },
  { id: "pickup", label: "Pickup", icon: ShoppingBag },
  { id: "delivery", label: "Delivery", icon: Bike },
];

/*
 * The collapsed schedule chip reads "Today 6:30 pm" rather than the raw
 * datetime-local value - a chip is a reminder, not a form.
 */
const formatSchedule = (value) => {
  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return value;

  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();

  const time = d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return sameDay
    ? `Today ${time}`
    : `${d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })} ${time}`;
};

export default function PosCart({
  tenant,
  cart,
  customer,
  membership,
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
  onQtyChange,
  onRemove,
  onNotes,
  onSaveNotes,
  onPickCustomer,
  onClearCustomer,
  onToggleMembership,
  onOpenDiscount,
  onOpenProducts,
  onOpenInvoice,
  onSendInvoice,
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
  chargedMode = null,
  paymentType = "",
  orderId = null,
  paymentScreenshot = "",
  onProofUploaded,
  /*
   * The resolved payment-state key from THE shared resolver
   * (lib/order-payment-state.js) - "refunded" / "nothing" / ... - so the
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
  const membershipAvailable = Boolean(membership);
  const membershipCredit = Number(membership?.remaining || 0);
  const [proofOpen, setProofOpen] = useState(false);
  const [itemsFullScreen, setItemsFullScreen] = useState(false);
  const isUpiPaid =
    chargedMode === "upi" || /upi/i.test(String(paymentType || ""));
  const paidModeLabel = isUpiPaid
    ? "UPI"
    : chargedMode
      ? paymentLabel(chargedMode)
      : "";
  const canShowProof = isUpiPaid || Boolean(paymentScreenshot);

  const isCancelledDraft =
    String(draftStatus || "")
      .trim()
      .toLowerCase() === "cancelled";

  const isCompletedDraft =
    String(draftStatus || "")
      .trim()
      .toLowerCase() === "completed";

  /*
   * The resolver's word is the only judge for what happened to a cancelled
   * bill: "refunded" = the money went back (wallet ledger or the refunded
   * flag), "nothing" = no payment was ever taken. Judging it here from the
   * due figure instead is how "Payment refunded" ended up on a record the
   * list called "Nothing to pay".
   */
  const cancelledTookMoney = isCancelledDraft && paymentStateKey === "refunded";
  const lockEdits = Boolean(editLocked);
  const hasSplit = splitPayments?.length > 0;
  const splitTotal = (splitPayments || []).reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );
  const splitMismatch = hasSplit && Math.abs(splitTotal - pricing.total) > 0.01;
  const membershipShort =
    !hasSplit &&
    paymentMode === "membership" &&
    membershipCredit + 0.01 < pricing.total;
  const cashShort =
    !hasSplit &&
    paymentMode === "cash" &&
    tender !== "" &&
    Number(tender) + 0.01 < pricing.total;
  const walletShort =
    !hasSplit &&
    paymentMode === "wallet" &&
    Number(walletInfo?.balance || 0) + 0.01 < pricing.total;
  const canCharge =
    cart.length > 0 &&
    !alreadyPaid &&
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

  const change = Math.max(0, Number(tender || 0) - pricing.total);

  const exactCash = Math.max(0, Math.round(pricing.total * 100) / 100);
  const suggestions = buildCashSuggestions(pricing.total);

  const chargeButton = (
    <Button
      type="button"
      variant="primary"
      className="h-11 w-full rounded-xl text-sm font-bold disabled:opacity-50"
      disabled={!canCharge}
      onClick={onCharge}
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
      ) : alreadyPaid ? (
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4" />
          {`Payment charged ${inr(pricing.total)}`}
        </span>
      ) : (
        `Charge ${inr(pricing.total)}`
      )}
    </Button>
  );

  const availableModes = posConfig?.modes?.length
    ? FULFILLMENT.filter((item) => posConfig.modes.includes(item.id))
    : FULFILLMENT;

  if (itemsFullScreen) {
    return (
      <aside className="fixed inset-0 z-50 flex min-h-0 flex-col overflow-hidden bg-card">
        <div className="shrink-0 border-b border-border bg-card px-3 py-3 sm:px-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/5 text-primary">
                <ReceiptText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight text-foreground">
                  Current order
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {cart.reduce((sum, item) => sum + Number(item.qty || 0), 0)}{" "}
                  items · {modeLabel(mode)}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-8 gap-1 rounded-lg px-2.5 text-[10px]"
                onClick={() => setItemsFullScreen(false)}
                aria-label="Exit full screen"
                title="Exit full screen"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-8 gap-1 rounded-lg px-2.5 text-[10px]"
                onClick={onOpenProducts}
                disabled={controlsDisabled || !onOpenProducts}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Add item
              </Button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
          {cart.length === 0 ? (
            <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-300">
                <ReceiptText className="h-6 w-6" />
              </div>
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                Bill is empty
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/60">
                Tap Add item to start a bill.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {cart.map((item) => (
                <CartLine
                  key={item.lineId}
                  item={item}
                  messageLabel={resolveProductMessage(tenant || {}).label}
                  onQtyChange={onQtyChange}
                  onRemove={onRemove}
                  onNotes={onNotes}
                  onSaveNotes={onSaveNotes}
                  disabled={controlsDisabled}
                />
              ))}
            </div>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex h-full min-h-0 w-full flex-1 flex-col border-t border-border bg-card lg:w-[430px] lg:flex-none lg:border-l lg:border-border lg:shadow-none xl:w-[480px] 2xl:w-[520px]">
      <div className="shrink-0 border-b border-border px-3 py-1.5 sm:px-4 sm:py-2.5">
        <div className="space-y-1 pb-1 sm:space-y-2 sm:pb-2.5">
          {lockEdits && canUnlockEdit && onUnlockEdit ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/20 bg-warning-surface px-2 py-1.5">
              <p className="text-[10px] font-semibold text-warning-foreground">
                This order is locked. Unlock it to make changes.
              </p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 rounded-lg px-2 text-[10px] font-semibold"
                onClick={onUnlockEdit}
              >
                <PencilLine className="mr-1 h-3 w-3" />
                Unlock
              </Button>
            </div>
          ) : null}

          {customer ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-primary/10 bg-primary/5/70 px-2 py-1 sm:gap-2 sm:px-2.5 sm:py-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground sm:h-8 sm:w-8 sm:text-[11px]">
                {(customer.name || customer.phone || "C")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold text-foreground">
                  {customer.name || "Customer"}
                </p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {customer.phone || "No phone"}
                  {customer.points !== undefined
                    ? ` · ${Number(customer.points || 0)} pts`
                    : ""}
                </p>

                {(posAddress || posSchedule || posNotes) && (
                  <div className="mt-1 space-y-0.5 border-t border-primary/20/70 pt-1">
                    {posAddress && (
                      <p className="flex items-start gap-1 text-[9px] text-muted-foreground">
                        <MapPin className="mt-0.5 h-2.5 w-2.5 shrink-0 text-primary" />
                        <span className="line-clamp-1 sm:line-clamp-2">
                          {posAddress}
                        </span>
                      </p>
                    )}

                    {posSchedule && (
                      <p className="flex items-center gap-1 text-[9px] text-muted-foreground">
                        <CalendarClock className="h-2.5 w-2.5 shrink-0 text-primary" />
                        <span className="truncate">
                          {formatSchedule(posSchedule)}
                        </span>
                      </p>
                    )}

                    {posNotes && (
                      <p className="flex items-start gap-1 text-[9px] text-muted-foreground">
                        <StickyNote className="mt-0.5 h-2.5 w-2.5 shrink-0 text-primary" />
                        <span className="line-clamp-1 sm:line-clamp-2">
                          {posNotes}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onPickCustomer}
                disabled={controlsDisabled}
                className="rounded-lg border border-input bg-secondary p-1 text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50 sm:p-1.5"
                aria-label="Change customer"
              >
                <PencilLine className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onClearCustomer}
                disabled={controlsDisabled}
                className="rounded-lg border border-input bg-secondary p-1 text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50 sm:p-1.5"
                aria-label="Remove customer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onPickCustomer}
              disabled={controlsDisabled}
              className="flex w-full items-center gap-2 rounded-xl border border-dashed border-input bg-secondary px-2 py-1 text-left text-secondary-foreground transition hover:border-primary/30 hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50 sm:px-2.5 sm:py-2"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground/60 sm:h-8 sm:w-8">
                <UserRound className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold leading-tight text-muted-foreground">
                  Walk-in / Add customer
                </p>
                <p className="hidden text-[10px] text-muted-foreground/60 sm:block">
                  optional
                </p>
              </div>
              <Plus className="h-4 w-4 text-muted-foreground/60" />
            </button>
          )}

          {membership && (
            <button
              type="button"
              onClick={onToggleMembership}
              disabled={controlsDisabled}
              className={`flex w-full items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 sm:px-2.5 ${
                applyMembership
                  ? "border-primary/30 bg-primary/10"
                  : "border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-lg ${applyMembership ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}
              >
                <Crown className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-semibold text-muted-foreground">
                  {membership.planName || "Membership"} ·{" "}
                  {inr(membership.remaining)} left
                </p>
                <p className="text-[9px] text-muted-foreground">
                  {Number(membership.discountPercent || 0)}% off
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${applyMembership ? "bg-success text-success-foreground" : "bg-card text-muted-foreground"}`}
              >
                {applyMembership ? "Applied" : "Apply"}
              </span>
            </button>
          )}
          {customer && walletInfo && Number(walletInfo.balance || 0) > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-info/20 bg-info-surface px-2 py-1 text-[9px]">
              <span className="flex items-center gap-1 text-info">
                <Wallet className="h-3 w-3" />
                Wallet
              </span>
              <span className="font-semibold text-imfo">
                {inr(walletInfo.balance || 0)} ·{" "}
                {Number(walletInfo.points || 0)} pts
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-1 sm:pt-2.5">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/5 text-primary sm:h-8 sm:w-8 sm:rounded-xl">
              <ReceiptText className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold leading-tight text-foreground sm:text-sm">
                Current order
              </p>
              <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
                {cart.reduce((sum, item) => sum + Number(item.qty || 0), 0)}{" "}
                items · {modeLabel(mode)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 gap-1 rounded-lg px-2 text-[10px]"
              onClick={() => setItemsFullScreen((value) => !value)}
              aria-label={itemsFullScreen ? "Exit full screen" : "Expand current order"}
              title={itemsFullScreen ? "Exit full screen" : "Expand"}
            >
              <Maximize2 className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 gap-1 rounded-lg px-2 text-[10px]"
              onClick={onOpenProducts}
              disabled={controlsDisabled || !onOpenProducts}
            >
              <LayoutGrid className="h-3 w-3" />
              Add item
            </Button>
          </div>
        </div>

        {posConfig?.showModes !== false && onModeChange && (
          <div className="mt-1.5 flex h-8 items-center rounded-xl border border-border bg-muted p-0.5 sm:mt-2">
            {bookingRecord ? (
              <span className="flex h-full items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[10px] font-semibold text-primary-foreground shadow-none">
                <CalendarClock className="h-3.5 w-3.5" />
                Reservation
              </span>
            ) : (
              availableModes.map((item) => {
                const Icon = item.icon;
                const active = mode === item.id;
                const disabled =
                  lockEdits ||
                  (item.id === "delivery" && supportsDelivery === false);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onModeChange(item.id)}
                    disabled={disabled}
                    className={`flex h-full flex-1 items-center justify-center gap-1 rounded-lg px-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 sm:gap-1.5 sm:px-2 ${
                      active
                        ? "bg-primary text-primary-foreground shadow-none"
                        : "text-muted-foreground hover:text-muted-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          className={`flex-1 overflow-y-auto px-3 py-2 ${cart.length ? "min-h-[22vh] sm:min-h-0" : "min-h-[160px]"}`}
        >
          {cart.length === 0 ? (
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
              {cart.map((item) => (
                <CartLine
                  key={item.lineId}
                  item={item}
                  messageLabel={resolveProductMessage(tenant || {}).label}
                  onQtyChange={onQtyChange}
                  onRemove={onRemove}
                  onNotes={onNotes}
                  onSaveNotes={onSaveNotes}
                  disabled={controlsDisabled}
                />
              ))}
            </div>
          )}
        </div>

        {cart.length > 0 ? (
          <div className="shrink-0 border-t border-border bg-card sm:max-h-none sm:overflow-visible">
            <div className="max-h-[56vh] overflow-y-auto overscroll-contain bg-muted/60 px-3 pb-1 pt-1 sm:max-h-none sm:overflow-visible sm:pb-1.5 sm:pt-1.5">
              {/*
                * One compact summary for every width. The previous desktop/mobile
                * split stacked four rows and pushed Total below the fold; these
                * figures share a single wrapped line and the Total stays tight.
                */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] leading-none sm:text-[11px]">
                <span className="inline-flex items-center gap-1">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-semibold text-foreground">
                    {inr(pricing.subtotal)}
                  </span>
                </span>

                {pricing.deliveryFee > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <span className="text-muted-foreground">Delivery</span>
                    <span className="font-semibold text-foreground">
                      {inr(pricing.deliveryFee)}
                    </span>
                  </span>
                )}

                {pricing.membershipDiscount > 0 && (
                  <span className="inline-flex items-center gap-1 text-emerald-600">
                    <span>Membership</span>
                    <span className="font-semibold">
                      -{inr(pricing.membershipDiscount)}
                    </span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={onOpenDiscount}
                  disabled={controlsDisabled}
                  className="inline-flex items-center gap-1 rounded-md border border-input bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <BadgePercent className="h-3 w-3" />
                  <span className="text-muted-foreground">Discount</span>
                  <span
                    className={
                      pricing.manualDiscount > 0
                        ? "font-semibold text-success"
                        : "text-muted-foreground/60"
                    }
                  >
                    {pricing.manualDiscount > 0
                      ? `-${inr(pricing.manualDiscount)}`
                      : "Add"}
                  </span>
                </button>

                <span className="inline-flex items-center gap-1">
                  <span className="text-muted-foreground">GST</span>
                  <span className="font-medium text-muted-foreground">
                    {inr(pricing.taxAmount)}
                  </span>
                  <span className="relative inline-flex h-3.5 items-center">
                    <select
                      value={taxRate}
                      disabled={controlsDisabled}
                      onChange={(event) =>
                        onTaxRateChange(Number(event.target.value))
                      }
                      className="h-3.5 min-h-0 appearance-none rounded border border-border bg-card pl-1 pr-3 text-[9px] font-semibold leading-none text-muted-foreground outline-none focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label="GST rate"
                    >
                      {[0, 5, 12, 18, 28].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}%
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-0.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 text-muted-foreground/60" />
                  </span>
                </span>
              </div>

              <div className="mt-0.5 flex items-center justify-between rounded-lg border border-border bg-card px-2.5 py-0.5 shadow-none sm:py-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  Total
                </span>
                <span className="text-base font-bold tracking-tight text-foreground sm:text-lg">
                  {inr(pricing.total)}
                </span>
              </div>
            </div>

            <div
              className={`border-t border-border px-3 ${alreadyPaid && !isCancelledDraft ? "space-y-1 py-1.5" : "space-y-1 pb-1.5 pt-1.5 sm:space-y-2 sm:pb-3 sm:pt-2.5"}`}
            >
              {alreadyPaid && !isCancelledDraft ? (
                <>
                  {canShowProof ? (
                    <button
                      type="button"
                      onClick={() => setProofOpen(true)}
                      className="flex w-full items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[9px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                      title="View UPI payment proof"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Bill collected
                      {paidModeLabel ? ` • ${paidModeLabel}` : ""}
                      <span className="ml-1 underline underline-offset-2">
                        {paymentScreenshot ? "View proof" : "Add proof"}
                      </span>
                    </button>
                  ) : (
                    <p className="flex items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[9px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Bill collected
                      {paidModeLabel ? ` • ${paidModeLabel}` : ""}
                    </p>
                  )}
                  {/*
                   * On short phones this summary scrolls. Pin the settlement
                   * actions to the bottom of that scroll area so "Send Invoice"
                   * stays above the charged state, with the menu shortcut
                   * beside it - never pushed below the fold behind the nav.
                   */}
                  <div className="sticky bottom-0 z-10 -mx-3 mt-1 space-y-1 border-t border-border bg-card px-3 pb-1 pt-1.5 shadow-none sm:static sm:mx-0 sm:mt-0 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
                    <Button
                      type="button"
                      className="h-9 w-full rounded-xl bg-whatsapp text-xs font-bold text-whatsapp-foreground hover:bg-whatsapp/90 disabled:opacity-50"
                      onClick={onSendInvoice}
                      disabled={!onSendInvoice}
                    >
                      <MessageCircle className="mr-1.5 h-4 w-4" />
                      Send Invoice
                    </Button>
                    {/*
                     * The paid state is read-only, but returning to the menu
                     * is navigation, not an edit: keep this button enabled so
                     * a completed order never traps the operator in the bill.
                     */}
                    <div className="flex items-stretch gap-2">
                      <button
                        type="button"
                        onClick={onOpenProducts}
                        disabled={busy || charging || !onOpenProducts}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-input bg-secondary text-secondary-foreground transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50 lg:hidden"
                        aria-label="Menu"
                        title="Menu"
                      >
                        <LayoutGrid className="h-4 w-4" />
                      </button>
                      <div className="min-w-0 flex-1">{chargeButton}</div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">
                      Payment
                    </p>
                    {splitPayments?.length > 0 &&
                    !alreadyPaid &&
                    !isCancelledDraft ? (
                      <button
                        type="button"
                        onClick={onClearSplit}
                        disabled={controlsDisabled}
                        className="rounded-md border border-input bg-secondary px-2 py-0.5 text-[9px] font-semibold text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Clear split
                      </button>
                    ) : null}
                  </div>

                  {splitPayments?.length > 0 ? (
                    <div className="rounded-xl border border-border bg-muted p-2">
                      <div className="space-y-1">
                        {splitPayments.map((payment, index) => (
                          <div
                            key={`${payment.method}-${index}`}
                            className="flex items-center justify-between text-[10px]"
                          >
                            <span className="font-medium text-muted-foreground">
                              {paymentLabel(payment.method)}
                            </span>
                            <span className="font-bold text-foreground">
                              {inr(payment.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                      {!alreadyPaid && !isCancelledDraft ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 rounded-lg text-[10px] font-semibold"
                            onClick={onOpenInvoice}
                            disabled={
                              !cart.length || busy || charging || lockEdits
                            }
                            title="Open invoice preview (same as invoice page)"
                          >
                            <ReceiptText className="mr-1 h-3.5 w-3.5" />
                            Invoice
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 rounded-lg text-[10px] font-semibold"
                            onClick={onOpenSplit}
                            disabled={
                              !cart.length || busy || charging || lockEdits
                            }
                            title="Edit split payments"
                          >
                            Edit split
                          </Button>
                        </>
                      ) : null}
                      {splitMismatch && !alreadyPaid && !isCancelledDraft ? (
                        <p className="mt-1.5 rounded-lg bg-danger-surface px-2 py-1 text-[9px] font-medium text-danger">
                          Split totals {inr(splitTotal)}. Update it to{" "}
                          {inr(pricing.total)}.
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-5 gap-1">
                        {PAYMENT_METHODS.map((method) => {
                          const Icon = method.icon;
                          const help = FEATURE_HELP[method.id] || null;
                          const featureDisabled =
                            Boolean(help) &&
                            !(method.id === "membership"
                              ? membershipFeatureEnabled
                              : walletFeatureEnabled);

                          /*
                           * A disabled feature keeps its rail visible, but as a
                           * clearly different box with a lock badge. Tapping it
                           * opens that feature's "How it helps" panel instead of
                           * silently doing nothing.
                           */
                          if (featureDisabled) {
                            return (
                              <Link
                                key={method.id}
                                href={featureDetailsHref(help.featureKey)}
                                title={`See how ${help.label} helps`}
                                className="flex h-9 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-amber-300 bg-amber-50 text-[8px] font-semibold text-amber-700 transition hover:border-amber-400 hover:bg-amber-100 sm:text-[9px]"
                              >
                                <span className="relative flex items-center justify-center">
                                  <Icon className="h-3.5 w-3.5 opacity-50" />
                                  <Lock className="absolute -bottom-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-50" />
                                </span>
                                <span className="w-full truncate px-0.5 text-center">
                                  {method.label}
                                </span>
                              </Link>
                            );
                          }

                          const walletBalance = Number(
                            walletInfo?.balance || 0,
                          );
                          const walletAvailable = walletBalance > 0;
                          /*
                           * The strip locks for a settled bill AND for a cancelled
                           * one - the latter's money has gone back, so its rails
                           * must not be editable either.
                           */
                          const stripLocked =
                            alreadyPaid || isCancelledDraft || lockEdits;
                          const disabled =
                            stripLocked ||
                            (method.id === "membership"
                              ? !membershipAvailable
                              : method.id === "wallet"
                                ? !walletAvailable
                                : false);
                          /*
                           * When the bill is already collected (or returned), the mode
                           * strip turns into a readout: the rail the bill was paid on
                           * is kept in the selected state and the others are inert.
                           */
                          const active =
                            alreadyPaid || isCancelledDraft
                              ? chargedMode === method.id
                              : paymentMode === method.id;

                          return (
                            <button
                              key={method.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => onPaymentModeChange(method.id)}
                              className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-lg border text-[8px] font-semibold transition sm:text-[9px] ${active ? (isCancelledDraft ? "border-info/20 bg-info-surface text-info" : alreadyPaid ? "border-success/20 bg-success-surface text-success" : "border-primary/30 bg-primary/5 text-primary") : "border-border bg-card text-muted-foreground hover:border-primary/20"} ${stripLocked ? "disabled:opacity-35" : ""} disabled:cursor-not-allowed`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span className="w-full truncate text-center px-0.5">
                                {method.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {cancelledTookMoney ? (
                        <p className="flex items-center justify-center gap-1 rounded-lg bg-info-surface px-2 py-1.5 text-[9px] font-semibold text-info">
                          <RotateCcw className="h-3 w-3" />
                          Payment refunded - money went back
                        </p>
                      ) : isCancelledDraft ? (
                        <p className="flex items-center justify-center gap-1 rounded-lg bg-muted px-2 py-1.5 text-[9px] font-semibold text-muted-foreground">
                          <XCircle className="h-3 w-3" />
                          Nothing to pay - no payment was taken
                        </p>
                      ) : null}

                      {(chargedMode === "upi" || paymentScreenshot) &&
                      orderId ? (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2">
                          <p className="mb-1.5 text-[10px] font-semibold text-emerald-800">
                            UPI payment screenshot
                          </p>

                          <PaymentProofUpload
                            mode="business"
                            orderId={orderId}
                            value={paymentScreenshot}
                            onChange={onProofUploaded}
                            readOnly={readOnly}
                            compact
                          />
                        </div>
                      ) : null}

                      {paymentMode === "cash" && !isCancelledDraft ? (
                        <div className="space-y-1 sm:space-y-1.5">
                          <div className="hidden gap-1 sm:flex">
                            {suggestions.map((amount) => (
                              <button
                                key={amount}
                                type="button"
                                onClick={() => onTenderChange(String(amount))}
                                className={`flex-1 rounded-md border px-1 py-1 text-[9px] font-semibold transition ${Number(tender) === amount || (tender === "" && amount === exactCash) ? "border-primary/30 bg-primary/5 text-primary" : "border-border bg-card text-muted-foreground hover:border-primary/20"}`}
                              >
                                {amount === exactCash ? "Exact" : `₹${amount}`}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              value={tender}
                              onChange={(event) =>
                                onTenderChange(event.target.value)
                              }
                              className="h-8 rounded-lg text-xs"
                              placeholder="Cash received"
                            />
                            {change > 0 && (
                              <span className="whitespace-nowrap rounded-lg bg-success-surface px-2 py-1.5 text-[10px] font-bold text-success">
                                Change {inr(change)}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {paymentMode === "membership" && membershipShort ? (
                        <p className="rounded-lg bg-danger-surface px-2 py-1.5 text-[9px] font-medium text-danger">
                          Membership credit is short by{" "}
                          {inr(pricing.total - membershipCredit)}. Use split
                          payment or another method.
                        </p>
                      ) : null}
                      {paymentMode === "wallet" && walletShort ? (
                        <p className="rounded-lg bg-danger-surface px-2 py-1.5 text-[9px] font-medium text-danger">
                          Wallet balance is short by{" "}
                          {inr(
                            pricing.total - Number(walletInfo?.balance || 0),
                          )}
                          . Use split payment or another method.
                        </p>
                      ) : null}
                      {paymentMode === "membership" && membership ? (
                        <div className="rounded-lg border border-success/20 bg-success-surface px-2 py-1.5 text-[9px] text-success">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">Membership</span>
                            <span className="font-bold">
                              {inr(membershipCredit)} credit
                            </span>
                          </div>
                        </div>
                      ) : null}
                      {paymentMode === "wallet" && walletInfo ? (
                        <div className="rounded-lg border border-info/20 bg-info-surface px-2 py-1.5 text-[9px] text-info">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">Wallet</span>
                            <span className="font-bold">
                              {inr(walletInfo.balance || 0)} balance
                            </span>
                          </div>
                          <div className="mt-0.5 text-[8px]">
                            Points: {Number(walletInfo.points || 0)}
                          </div>
                        </div>
                      ) : null}
                    </>
                  )}

                  {!alreadyPaid && !isCancelledDraft ? (
                    <button
                      type="button"
                      onClick={onOpenSplit}
                      disabled={controlsDisabled}
                      className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-secondary py-1.5 text-[9px] font-semibold text-secondary-foreground transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Split className="h-3 w-3" />
                      Split payment
                    </button>
                  ) : null}
                </>
              )}

              {!alreadyPaid && !isCancelledDraft ? (
                <div className="hidden lg:block">{chargeButton}</div>
              ) : null}
              {isCancelledDraft ? (
                <>
                  {chargeButton}
                  <p
                    className={`text-center text-[9px] font-medium ${cancelledTookMoney ? "text-info" : "text-muted-foreground"}`}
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

      {cart.length > 0 && !alreadyPaid && !isCancelledDraft ? (
        <div className="shrink-0 border-t border-border bg-card px-3 pb-2 pt-2 shadow-none lg:hidden">
          {change > 0 && (
            <div className="mb-1.5 flex items-center justify-between rounded-lg bg-success-surface px-2 py-1 text-[10px] font-bold text-success">
              <span>Change</span>
              <span>{inr(change)}</span>
            </div>
          )}
          {/*
            * Mobile settlement bar: the grid button jumps back to the catalog
            * (same as "Add item" in the cart header), placed immediately to
            * the left of Charge so the operator can leave the bill without
            * losing it. It stays reachable on a locked/settled record too.
            */}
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
            <div className="min-w-0 flex-1">{chargeButton}</div>
          </div>
        </div>
      ) : null}

      <Dialog open={proofOpen} onOpenChange={setProofOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>UPI payment proof</DialogTitle>
            <DialogDescription>
              {orderId
                ? `Order ${String(orderId).slice(0, 8).toUpperCase()}`
                : "Payment screenshot"}
            </DialogDescription>
          </DialogHeader>

          {paymentScreenshot ? (
            <a
              href={paymentScreenshot}
              target="_blank"
              rel="noopener noreferrer"
              className="block overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50"
              title="Open payment screenshot"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={paymentScreenshot}
                alt="UPI payment screenshot"
                className="h-64 w-full object-contain"
              />
            </a>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
              No screenshot attached yet.
            </p>
          )}

          {orderId ? (
            <PaymentProofUpload
              mode="business"
              orderId={orderId}
              value={paymentScreenshot}
              onChange={onProofUploaded}
              readOnly={readOnly}
              compact
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </aside>
  );
}

function CartLine({
  item,
  messageLabel = "Message",
  onQtyChange,
  onRemove,
  onNotes,
  onSaveNotes,
  disabled = false,
}) {
  const editingNotes = item._editingNotes || false;
  const [savingNotes, setSavingNotes] = useState(false);

  const saveNotes = async () => {
    if (savingNotes) return;

    setSavingNotes(true);

    try {
      const saved = await onSaveNotes?.(item.lineId);

      // Keep the editor open when the parent reports a failed save.
      if (saved !== false) {
        onNotes(item.lineId, { _editingNotes: false });
      }
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-2 shadow-none">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-1 text-[11px] font-semibold leading-tight text-foreground">
              {item.name}
            </p>
            <span className="shrink-0 text-[11px] font-black text-foreground">
              {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
            </span>
          </div>
          <p className="mt-0.5 text-[9px] text-muted-foreground/60">
            {inr(item.unitPrice)} each
          </p>
          <OrderItemOptions
            item={item}
            messageLabel={messageLabel}
            includePrices
            includeNotes={false}
            inline
            className="mt-0.5 w-full min-w-0"
          />
          {item.notes && !editingNotes && (
            <button
              type="button"
              onClick={() => onNotes(item.lineId, { _editingNotes: true })}
              className="mt-0.5 block w-full min-w-0 whitespace-normal break-words text-left text-[9px] italic leading-tight text-primary"
              title="Edit item note"
            >
              {item.notes}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="flex items-center rounded-lg border border-border bg-muted/80">
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                onQtyChange(item.lineId, Math.max(0, Number(item.qty) - 1))
              }
              className="flex h-6 w-6 items-center justify-center rounded-l-lg text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Decrease quantity"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-5 text-center text-[11px] font-bold text-foreground">
              {item.qty}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onQtyChange(item.lineId, Number(item.qty) + 1)}
              className="flex h-6 w-6 items-center justify-center rounded-r-lg text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Increase quantity"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              onNotes(item.lineId, { _editingNotes: !editingNotes })
            }
            disabled={savingNotes || disabled}
            className="rounded-md p-1 text-muted-foreground/60 hover:bg-muted hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={item.notes ? "Edit note" : "Add note"}
            title={item.notes ? "Edit note" : "Add note"}
          >
            <StickyNote className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(item.lineId)}
            className="rounded-md p-1 text-muted-foreground/60 hover:bg-danger-surface hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Remove item"
            title="Remove item"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {editingNotes && (
        <div className="mt-1.5 flex gap-1">
          <Input
            autoFocus
            value={item.notes || ""}
            onChange={(event) =>
              onNotes(item.lineId, { notes: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveNotes();
              }

              if (event.key === "Escape" && !savingNotes) {
                onNotes(item.lineId, { _editingNotes: false });
              }
            }}
            placeholder="Item note (e.g. no onion)"
            className="h-7 rounded-lg text-[10px]"
            disabled={savingNotes}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 min-w-[48px] px-2 text-[9px]"
            onClick={saveNotes}
            disabled={savingNotes}
          >
            {savingNotes ? (
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-border border-t-foreground" />
                Saving
              </span>
            ) : (
              <>
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Done
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

function buildCashSuggestions(total) {
  if (total <= 0) return [];

  const exact = Math.round(total * 100) / 100;
  const values = new Set([exact]);

  for (const step of [50, 100, 500, 1000]) {
    const value = Math.ceil(total / step) * step;
    if (value > 0 && value !== exact) values.add(value);
  }

  return [...values].sort((a, b) => a - b).slice(0, 4);
}

function modeLabel(mode) {
  if (mode === "dine-in") return "Dine in";
  if (mode === "delivery") return "Delivery";
  return "Pickup";
}

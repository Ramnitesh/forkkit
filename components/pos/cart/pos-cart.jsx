"use client";

import { useState } from "react";

import {
  BadgePercent,
  Bike,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Crown,
  LayoutGrid,
  MapPin,
  MessageCircle,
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
import { Input } from "@/components/ui/input";
import { inr, paymentLabel } from "@/components/pos/shared/pos-utils";

const PAYMENT_METHODS = [
  { id: "cash", label: "Cash", icon: Wallet },
  { id: "upi", label: "UPI", icon: Smartphone },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "membership", label: "Membership", icon: Crown },
  { id: "wallet", label: "Wallet", icon: Wallet },
];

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
  cart,
  customer,
  membership,
  walletInfo,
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
  onClear,
  onPickCustomer,
  onClearCustomer,
  onToggleMembership,
  onOpenDiscount,
  onOpenProducts,
  onKot,
  onPrintBill,
  onOpenInvoice,
  onSendInvoice,
  onHold,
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
  canUnlockEdit = false,
  onUnlockEdit,
}) {
  const membershipAvailable = Boolean(membership);
  const membershipCredit = Number(membership?.remaining || 0);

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
    (hasSplit || paymentMode !== "membership" || membershipAvailable);

  const controlsDisabled = busy || charging || lockEdits;

  const change = Math.max(0, Number(tender || 0) - pricing.total);

  const exactCash = Math.max(0, Math.round(pricing.total * 100) / 100);
  const suggestions = buildCashSuggestions(pricing.total);

  const chargeButton = (
    <Button
      type="button"
      className="h-11 w-full rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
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

  return (
    <aside className="flex h-full min-h-0 w-full flex-1 flex-col border-t border-slate-200 bg-white lg:w-[430px] lg:flex-none lg:border-l lg:border-slate-200 lg:shadow-[-6px_0_20px_rgba(15,23,42,0.05)] xl:w-[480px] 2xl:w-[520px]">
      <div className="shrink-0 border-b border-slate-100 px-3 py-1.5 sm:px-4 sm:py-2.5">
        <div className="space-y-1 pb-1 sm:space-y-2 sm:pb-2.5">
          {lockEdits && canUnlockEdit && onUnlockEdit ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-2 py-1.5">
              <p className="text-[10px] font-semibold text-amber-800">
                Completed order is locked
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 rounded-lg px-2 text-[10px] font-semibold"
                onClick={onUnlockEdit}
              >
                <PencilLine className="mr-1 h-3 w-3" />
                Edit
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
                <p className="truncate text-[11px] font-semibold text-slate-800">
                  {customer.name || "Customer"}
                </p>
                <p className="truncate text-[10px] text-slate-500">
                  {customer.phone || "No phone"}
                  {customer.points !== undefined
                    ? ` · ${Number(customer.points || 0)} pts`
                    : ""}
                </p>

                {(posAddress || posSchedule || posNotes) && (
                  <div className="mt-1 space-y-0.5 border-t border-primary/20/70 pt-1">
                    {posAddress && (
                      <p className="flex items-start gap-1 text-[9px] text-slate-600">
                        <MapPin className="mt-0.5 h-2.5 w-2.5 shrink-0 text-primary" />
                        <span className="line-clamp-1 sm:line-clamp-2">
                          {posAddress}
                        </span>
                      </p>
                    )}

                    {posSchedule && (
                      <p className="flex items-center gap-1 text-[9px] text-slate-600">
                        <CalendarClock className="h-2.5 w-2.5 shrink-0 text-primary" />
                        <span className="truncate">
                          {formatSchedule(posSchedule)}
                        </span>
                      </p>
                    )}

                    {posNotes && (
                      <p className="flex items-start gap-1 text-[9px] text-slate-600">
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
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-400 sm:h-8 sm:w-8">
                <UserRound className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold leading-tight text-slate-700">
                  Walk-in / Add customer
                </p>
                <p className="hidden text-[10px] text-slate-400 sm:block">
                  optional
                </p>
              </div>
              <Plus className="h-4 w-4 text-slate-400" />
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
                className={`flex h-6 w-6 items-center justify-center rounded-lg ${applyMembership ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"}`}
              >
                <Crown className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-semibold text-slate-700">
                  {membership.planName || "Membership"} ·{" "}
                  {inr(membership.remaining)} left
                </p>
                <p className="text-[9px] text-slate-500">
                  {Number(membership.discountPercent || 0)}% off
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${applyMembership ? "bg-emerald-600 text-white" : "bg-white text-slate-500"}`}
              >
                {applyMembership ? "Applied" : "Apply"}
              </span>
            </button>
          )}
          {customer && walletInfo && Number(walletInfo.balance || 0) > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/50 px-2 py-1 text-[9px]">
              <span className="flex items-center gap-1 text-blue-700">
                <Wallet className="h-3 w-3" />
                Wallet
              </span>
              <span className="font-semibold text-blue-700">
                {inr(walletInfo.balance || 0)} ·{" "}
                {Number(walletInfo.points || 0)} pts
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-1 sm:pt-2.5">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/5 text-primary sm:h-8 sm:w-8 sm:rounded-xl">
              <ReceiptText className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold leading-tight text-slate-900 sm:text-sm">
                Current order
              </p>
              <p className="truncate text-[10px] text-slate-500 sm:text-[11px]">
                {cart.reduce((sum, item) => sum + Number(item.qty || 0), 0)}{" "}
                items · {modeLabel(mode)}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 gap-1 rounded-lg px-2 text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={onClear}
            disabled={!cart.length || controlsDisabled}
          >
            <RotateCcw className="h-3 w-3" />
            Clear
          </Button>
        </div>

        {posConfig?.showModes !== false && onModeChange && (
          <div className="mt-1.5 flex h-8 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:mt-2">
            {bookingRecord ? (
              <span className="flex h-full items-center gap-1.5 rounded-lg bg-primary px-2.5 text-[10px] font-semibold text-primary-foreground shadow-sm">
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
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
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
              <p className="mt-2 text-xs font-semibold text-slate-600">
                Bill is empty
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                Tap a product to start a bill.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 h-7 gap-1 rounded-lg text-[10px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 lg:hidden"
                onClick={onOpenProducts}
              >
                <LayoutGrid className="h-3 w-3" />
                Add item
              </Button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {cart.map((item) => (
                <CartLine
                  key={item.lineId}
                  item={item}
                  onQtyChange={onQtyChange}
                  onRemove={onRemove}
                  onNotes={onNotes}
                  onSaveNotes={onSaveNotes}
                  disabled={controlsDisabled}
                />
              ))}
              <button
                type="button"
                onClick={onOpenProducts}
                className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-input bg-secondary py-1.5 text-[10px] font-medium text-secondary-foreground transition hover:bg-secondary/80 lg:hidden"
              >
                <LayoutGrid className="h-3 w-3" />
                Add item
              </button>
            </div>
          )}
        </div>

        {cart.length > 0 ? (
          <div className="shrink-0 border-t border-slate-100 bg-white sm:max-h-none sm:overflow-visible">
            <div className="max-h-[56vh] overflow-y-auto overscroll-contain bg-slate-50/60 px-3 pb-1.5 pt-1.5 sm:max-h-none sm:overflow-visible sm:pb-2 sm:pt-2">
              <div className="hidden space-y-1 text-[11px] sm:block">
                <SummaryRow label="Subtotal" value={inr(pricing.subtotal)} />
                {pricing.deliveryFee > 0 && (
                  <SummaryRow
                    label="Delivery"
                    value={inr(pricing.deliveryFee)}
                  />
                )}
                {pricing.membershipDiscount > 0 && (
                  <SummaryRow
                    label="Membership"
                    value={`-${inr(pricing.membershipDiscount)}`}
                    accent="emerald"
                  />
                )}
                <button
                  type="button"
                  onClick={onOpenDiscount}
                  disabled={controlsDisabled}
                  className="flex w-full items-center justify-between py-0.5 text-left text-secondary-foreground hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex items-center gap-1 text-slate-500">
                    <BadgePercent className="h-3 w-3" />
                    Discount
                  </span>
                  <span
                    className={
                      pricing.manualDiscount > 0
                        ? "font-semibold text-emerald-600"
                        : "text-slate-400"
                    }
                  >
                    {pricing.manualDiscount > 0
                      ? `-${inr(pricing.manualDiscount)}`
                      : "Add"}
                  </span>
                </button>

                <div className="flex items-center justify-between py-0.5">
                  <span className="text-slate-500">GST</span>
                  <div className="flex items-center gap-1">
                    <span className="font-medium text-slate-700">
                      {inr(pricing.taxAmount)}
                    </span>
                    <div className="relative">
                      <select
                        value={taxRate}
                        disabled={controlsDisabled}
                        onChange={(event) =>
                          onTaxRateChange(Number(event.target.value))
                        }
                        className="h-6 appearance-none rounded-md border border-slate-200 bg-white pl-1.5 pr-5 text-[10px] font-semibold text-slate-600 outline-none focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label="GST rate"
                      >
                        {[0, 5, 12, 18, 28].map((rate) => (
                          <option key={rate} value={rate}>
                            {rate}%
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] sm:hidden">
                <button
                  type="button"
                  onClick={onOpenDiscount}
                  disabled={controlsDisabled}
                  className="flex items-center gap-1 rounded-md border border-input bg-secondary px-2 py-1 text-[10px] font-medium text-secondary-foreground hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <BadgePercent className="h-3 w-3" />
                  {pricing.manualDiscount > 0
                    ? `-${inr(pricing.manualDiscount)}`
                    : "Discount"}
                </button>
                <div className="flex items-center gap-1">
                  <span className="text-slate-500">GST</span>
                  <span className="font-medium text-slate-700">
                    {inr(pricing.taxAmount)}
                  </span>
                  <div className="relative">
                    <select
                      value={taxRate}
                      disabled={controlsDisabled}
                      onChange={(event) =>
                        onTaxRateChange(Number(event.target.value))
                      }
                      className="h-6 appearance-none rounded-md border border-slate-200 bg-white pl-1.5 pr-4 text-[10px] font-semibold text-slate-600 outline-none focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label="GST rate"
                    >
                      {[0, 5, 12, 18, 28].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}%
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-0.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              </div>

              <div className="mt-1 flex items-end justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm sm:mt-2 sm:py-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700 sm:text-sm">
                  Total
                </span>
                <span className="text-xl font-black tracking-tight text-slate-900 sm:text-[28px]">
                  {inr(pricing.total)}
                </span>
              </div>
            </div>

            {cart.length > 0 && !alreadyPaid && !isCancelledDraft ? (
              <div
                className={`grid ${posConfig?.showKot !== false ? "grid-cols-3" : "grid-cols-2"} gap-1 border-t border-slate-100 px-3 py-1 sm:gap-1.5 sm:py-2`}
              >
                {posConfig?.showKot !== false && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 sm:h-8 sm:px-2"
                    onClick={onKot}
                    disabled={!cart.length || controlsDisabled}
                    title="Send to kitchen (F7)"
                  >
                    <ReceiptText className="h-3.5 w-3.5 shrink-0" />
                    <span>KOT</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 sm:h-8 sm:px-2"
                  onClick={onPrintBill}
                  disabled={!cart.length || busy || charging}
                  title="Print bill / invoice (F8)"
                >
                  <ReceiptText className="h-3.5 w-3.5 shrink-0" />
                  <span>Bill</span>
                  {cart.length ? (
                    <span className="tabular-nums text-[10px] font-bold text-slate-900">
                      {inr(pricing.total)}
                    </span>
                  ) : null}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80 sm:h-8 sm:px-2"
                  onClick={onHold}
                  disabled={!cart.length || controlsDisabled}
                  title="Hold order (F9)"
                >
                  <StickyNote className="h-3.5 w-3.5 shrink-0" />
                  <span>Hold</span>
                </Button>
              </div>
            ) : null}

            <div
              className={`border-t border-slate-100 px-3 ${alreadyPaid && !isCancelledDraft ? "space-y-1 py-1.5" : "space-y-1 pb-1.5 pt-1.5 sm:space-y-2 sm:pb-3 sm:pt-2.5"}`}
            >
              {alreadyPaid && !isCancelledDraft ? (
                <>
                  <p className="flex items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[9px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Bill collected
                    {chargedMode ? ` • ${paymentLabel(chargedMode)}` : ""}
                  </p>
                  {/*
                   * On short phones this summary scrolls. Pin the two settlement
                   * actions to the bottom of that scroll area so "Send Invoice"
                   * can never be pushed below the fold behind the mobile nav.
                   */}
                  <div className="sticky bottom-0 z-10 -mx-3 mt-1 space-y-1 border-t border-slate-100 bg-white px-3 pb-1 pt-1.5 shadow-[0_-4px_10px_rgba(255,255,255,0.9)] sm:static sm:mx-0 sm:mt-0 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
                    {chargeButton}
                    <Button
                      type="button"
                      className="h-9 w-full rounded-xl bg-[#25D366] text-xs font-bold text-white hover:bg-[#1fb857] disabled:opacity-50"
                      onClick={onSendInvoice}
                      disabled={!onSendInvoice}
                    >
                      <MessageCircle className="mr-1.5 h-4 w-4" />
                      Send Invoice
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                      <div className="space-y-1">
                        {splitPayments.map((payment, index) => (
                          <div
                            key={`${payment.method}-${index}`}
                            className="flex items-center justify-between text-[10px]"
                          >
                            <span className="font-medium text-slate-600">
                              {paymentLabel(payment.method)}
                            </span>
                            <span className="font-bold text-slate-900">
                              {inr(payment.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                      {!alreadyPaid && !isCancelledDraft ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-lg text-[10px] font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-lg text-[10px] font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                            onClick={onHold}
                            disabled={
                              !cart.length || busy || charging || lockEdits
                            }
                            title="Hold order (F9)"
                          >
                            Edit split
                          </Button>
                        </>
                      ) : null}
                      {splitMismatch && !alreadyPaid && !isCancelledDraft ? (
                        <p className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[9px] font-medium text-rose-600">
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
                              className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-lg border text-[8px] font-semibold transition sm:text-[9px] ${active ? (isCancelledDraft ? "border-violet-400 bg-violet-50 text-violet-700" : alreadyPaid ? "border-emerald-400 bg-emerald-50 text-emerald-700" : "border-primary/30 bg-primary/5 text-primary") : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"} ${stripLocked ? "disabled:opacity-35" : ""} disabled:cursor-not-allowed`}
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
                        <p className="flex items-center justify-center gap-1 rounded-lg bg-violet-50 px-2 py-1.5 text-[9px] font-semibold text-violet-700">
                          <RotateCcw className="h-3 w-3" />
                          Payment refunded - money went back
                        </p>
                      ) : isCancelledDraft ? (
                        <p className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-[9px] font-semibold text-slate-600">
                          <XCircle className="h-3 w-3" />
                          Nothing to pay - no payment was taken
                        </p>
                      ) : null}

                      {paymentMode === "cash" && !isCancelledDraft ? (
                        <div className="space-y-1 sm:space-y-1.5">
                          <div className="hidden gap-1 sm:flex">
                            {suggestions.map((amount) => (
                              <button
                                key={amount}
                                type="button"
                                onClick={() => onTenderChange(String(amount))}
                                className={`flex-1 rounded-md border px-1 py-1 text-[9px] font-semibold transition ${Number(tender) === amount || (tender === "" && amount === exactCash) ? "border-primary/30 bg-primary/5 text-primary" : "border-slate-200 bg-white text-slate-500 hover:border-primary/20"}`}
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
                              <span className="whitespace-nowrap rounded-lg bg-emerald-50 px-2 py-1.5 text-[10px] font-bold text-emerald-700">
                                Change {inr(change)}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : null}

                      {paymentMode === "membership" && membershipShort ? (
                        <p className="rounded-lg bg-rose-50 px-2 py-1.5 text-[9px] font-medium text-rose-600">
                          Membership credit is short by{" "}
                          {inr(pricing.total - membershipCredit)}. Use split
                          payment or another method.
                        </p>
                      ) : null}
                      {paymentMode === "membership" && membership ? (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[9px] text-emerald-700">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">Membership</span>
                            <span className="font-bold">
                              {inr(membershipCredit)} credit
                            </span>
                          </div>
                        </div>
                      ) : null}
                      {paymentMode === "wallet" && walletInfo ? (
                        <div className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-[9px] text-blue-700">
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
                    className={`text-center text-[9px] font-medium ${cancelledTookMoney ? "text-violet-600" : "text-slate-500"}`}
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
        <div className="shrink-0 border-t border-slate-200 bg-gradient-to-t from-white to-slate-50 px-3 pb-2 pt-2 shadow-[0_-4px_14px_rgba(15,23,42,0.06)] lg:hidden">
          {change > 0 && (
            <div className="mb-1.5 flex items-center justify-between rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
              <span>Change</span>
              <span>{inr(change)}</span>
            </div>
          )}
          {chargeButton}
        </div>
      ) : null}
    </aside>
  );
}

function SummaryRow({ label, value, accent }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span
        className={
          accent === "emerald"
            ? "font-medium text-emerald-600"
            : "font-medium text-slate-700"
        }
      >
        {value}
      </span>
    </div>
  );
}

function CartLine({
  item,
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
    <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-1 text-[11px] font-semibold leading-tight text-slate-800">
              {item.name}
            </p>
            <span className="shrink-0 text-[11px] font-black text-slate-900">
              {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
            </span>
          </div>
          <p className="mt-0.5 text-[9px] text-slate-400">
            {inr(item.unitPrice)} each
            {item.addons?.length > 0 &&
              ` · + ${item.addons.map((addon) => addon.name).join(", ")}`}
          </p>
          {item.notes && !editingNotes && (
            <button
              type="button"
              onClick={() => onNotes(item.lineId, { _editingNotes: true })}
              className="mt-0.5 block max-w-full truncate text-left text-[9px] italic text-primary"
              title="Edit item note"
            >
              {item.notes}
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/80">
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                onQtyChange(item.lineId, Math.max(0, Number(item.qty) - 1))
              }
              className="flex h-6 w-6 items-center justify-center rounded-l-lg text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Decrease quantity"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-5 text-center text-[11px] font-bold text-slate-800">
              {item.qty}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onQtyChange(item.lineId, Number(item.qty) + 1)}
              className="flex h-6 w-6 items-center justify-center rounded-r-lg text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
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
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={item.notes ? "Edit note" : "Add note"}
            title={item.notes ? "Edit note" : "Add note"}
          >
            <StickyNote className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(item.lineId)}
            className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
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
            variant="ghost"
            size="sm"
            className="h-7 min-w-[48px] px-2 text-[9px] border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={saveNotes}
            disabled={savingNotes}
          >
            {savingNotes ? (
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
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

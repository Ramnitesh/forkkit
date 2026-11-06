"use client";

import { useState } from "react";

import {
  BadgePercent,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Crown,
  MapPin,
  Minus,
  PencilLine,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingCart,
  Smartphone,
  Split,
  StickyNote,
  Trash2,
  UserRound,
  X,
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
  onOpenCustomItem,
  onKot,
  onPrintBill,
  onOpenInvoice,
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
  onPosAddressChange = null,
  posSchedule = "",
  onPosScheduleChange = null,
  posNotes = "",
  onPosNotesChange = null,
  /*
   * The open record's status, so the charge area can speak honestly about
   * closed bills: a cancelled order must not offer a charge button quoting
   * its total.
   */
  draftStatus = "",
}) {
  /*
   * The location/schedule block is collapsed to a single quiet line - the
   * item list is the register's centre of gravity and must not shrink for
   * fields that are optional. Expanding is a click, and it happens on its
   * own the moment either value needs the space.
   */
  const [addressExpanded, setAddressExpanded] = useState(false);
  const membershipAvailable = Boolean(membership);
  const membershipCredit = Number(membership?.remaining || 0);

  const isCancelledDraft =
    String(draftStatus || "")
      .trim()
      .toLowerCase() === "cancelled";

  /*
   * The resolver's word is the only judge for what happened to a cancelled
   * bill: "refunded" = the money went back (wallet ledger or the refunded
   * flag), "nothing" = no payment was ever taken. Judging it here from the
   * due figure instead is how "Payment refunded" ended up on a record the
   * list called "Nothing to pay".
   */
  const cancelledTookMoney = isCancelledDraft && paymentStateKey === "refunded";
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
    !busy &&
    !charging &&
    !splitMismatch &&
    !membershipShort &&
    !cashShort &&
    (hasSplit || paymentMode !== "membership" || membershipAvailable);

  const change = Math.max(0, Number(tender || 0) - pricing.total);

  const exactCash = Math.max(0, Math.round(pricing.total * 100) / 100);
  const suggestions = buildCashSuggestions(pricing.total);

  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col border-l border-slate-200 bg-white lg:w-[390px] xl:w-[420px]">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
            <ShoppingCart className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Current order</p>
            <p className="text-[10px] text-slate-400">
              {cart.reduce((sum, item) => sum + Number(item.qty || 0), 0)} items
              · {modeLabel(mode)}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 rounded-lg px-2 text-[10px] text-slate-500"
          onClick={onClear}
          disabled={!cart.length || busy || charging}
        >
          <RotateCcw className="h-3 w-3" />
          Clear
        </Button>
      </div>

      <div className="border-b border-slate-100 px-3 py-2.5">
        {customer ? (
          <div className="flex items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/70 px-2.5 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500 text-[11px] font-bold text-white">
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
                <div className="mt-1 space-y-0.5 border-t border-orange-200/70 pt-1">
                  {posAddress && (
                    <p className="flex items-start gap-1 text-[9px] text-slate-600">
                      <MapPin className="mt-0.5 h-2.5 w-2.5 shrink-0 text-orange-500" />
                      <span className="line-clamp-2">{posAddress}</span>
                    </p>
                  )}

                  {posSchedule && (
                    <p className="flex items-center gap-1 text-[9px] text-slate-600">
                      <CalendarClock className="h-2.5 w-2.5 shrink-0 text-orange-500" />
                      <span>{formatSchedule(posSchedule)}</span>
                    </p>
                  )}

                  {posNotes && (
                    <p className="flex items-start gap-1 text-[9px] text-slate-600">
                      <StickyNote className="mt-0.5 h-2.5 w-2.5 shrink-0 text-orange-500" />
                      <span className="line-clamp-2">{posNotes}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onPickCustomer}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white"
              aria-label="Change customer"
            >
              <PencilLine className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearCustomer}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-500"
              aria-label="Remove customer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onPickCustomer}
            className="flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-300 px-2.5 py-2 text-left transition hover:border-orange-300 hover:bg-orange-50/40"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <UserRound className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-slate-700">
                Add customer
              </p>
              <p className="text-[10px] text-slate-400">
                Search name or phone · optional
              </p>
            </div>
            <Plus className="h-4 w-4 text-slate-400" />
          </button>
        )}

        {membership && (
          <button
            type="button"
            onClick={onToggleMembership}
            className={`mt-2 flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
              applyMembership
                ? "border-emerald-200 bg-emerald-50"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <div
              className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                applyMembership
                  ? "bg-emerald-500 text-white"
                  : "bg-slate-200 text-slate-500"
              }`}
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
              className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                applyMembership
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-slate-500"
              }`}
            >
              {applyMembership ? "Applied" : "Apply"}
            </span>
          </button>
        )}
        {customer && walletInfo && Number(walletInfo.balance || 0) > 0 && (
          <div className="mt-1.5 flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/50 px-2 py-1 text-[9px]">
            <span className="flex items-center gap-1 text-blue-700">
              <Wallet className="h-3 w-3" />
              Wallet
            </span>
            <span className="font-semibold text-blue-700">
              {inr(walletInfo.balance || 0)} · {Number(walletInfo.points || 0)}{" "}
              pts
            </span>
          </div>
        )}
      </div>

      {/* Order location + schedule - the same two optional fields the
          New Order dialog offers, collapsed into one quiet line. The
          address input is inline (borderless until focused) so the whole
          block costs the item list ~40px, not ~120px; opening the full
          card happens only when either value is actually set. */}
      {!isCancelledDraft && (
        <div className="border-b border-slate-100 px-3 py-1.5">
          {addressExpanded ? (
            <div className="rounded-lg border border-orange-100 bg-white px-2 py-1.5">
              <div className="flex items-start gap-1">
                <MapPin className="mt-2 h-3 w-3 shrink-0 text-slate-400" />

                <input
                  type="text"
                  value={posAddress}
                  onChange={(e) => onPosAddressChange?.(e.target.value)}
                  autoFocus
                  disabled={busy || charging}
                  maxLength={300}
                  placeholder={
                    mode === "delivery"
                      ? "Where should this order be delivered?"
                      : "Where does this order happen?"
                  }
                  className="h-7 min-w-0 flex-1 bg-transparent text-[11px] text-slate-700 outline-none placeholder:text-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
                />

                <button
                  type="button"
                  onClick={() => setAddressExpanded(false)}
                  className="shrink-0 rounded p-0.5 text-slate-300 hover:text-slate-500"
                  aria-label="Collapse"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-1 flex items-center gap-1">
                <CalendarClock className="h-3 w-3 shrink-0 text-slate-400" />

                <input
                  type="datetime-local"
                  value={posSchedule}
                  onChange={(e) => onPosScheduleChange?.(e.target.value)}
                  disabled={busy || charging}
                  className="h-7 min-w-0 flex-1 bg-transparent text-[11px] text-slate-700 outline-none disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <div className="mt-1 flex items-center gap-1">
                <StickyNote className="h-3 w-3 shrink-0 text-slate-400" />

                <input
                  type="text"
                  value={posNotes}
                  onChange={(e) => onPosNotesChange?.(e.target.value)}
                  disabled={busy || charging}
                  maxLength={300}
                  placeholder="Booking notes (optional)"
                  className="h-7 min-w-0 flex-1 bg-transparent text-[11px] text-slate-700 outline-none placeholder:text-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddressExpanded(true)}
              disabled={busy || charging}
              className="flex w-full items-center gap-1.5 rounded-lg px-1 py-1 text-left transition hover:bg-slate-50"
            >
              <MapPin className="h-3 w-3 shrink-0 text-slate-300" />

              <span className="min-w-0 flex-1 truncate text-[11px] text-slate-400">
                {posAddress
                  ? posAddress
                  : "Address · optional (e.g. table, counter 2)"}
              </span>

              {posSchedule && (
                <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-slate-500">
                  <CalendarClock className="h-3 w-3" />
                  {formatSchedule(posSchedule)}
                </span>
              )}
            </button>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {cart.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-300">
              <ShoppingCart className="h-6 w-6" />
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-600">
              Cart is empty
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              Tap a product to start a bill, or add a custom item.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 h-7 gap-1 rounded-lg text-[10px]"
              onClick={onOpenCustomItem}
            >
              <Plus className="h-3 w-3" />
              Custom item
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
              />
            ))}
            <button
              type="button"
              onClick={onOpenCustomItem}
              className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-slate-200 py-1.5 text-[10px] font-medium text-slate-400 transition hover:border-orange-200 hover:text-orange-600"
            >
              <Plus className="h-3 w-3" />
              Add custom item
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 bg-slate-50/60 px-3 pb-2 pt-2">
        <div className="space-y-1 text-[11px]">
          <SummaryRow label="Subtotal" value={inr(pricing.subtotal)} />
          {pricing.deliveryFee > 0 && (
            <SummaryRow label="Delivery" value={inr(pricing.deliveryFee)} />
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
            className="flex w-full items-center justify-between py-0.5 text-left"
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
                  onChange={(event) =>
                    onTaxRateChange(Number(event.target.value))
                  }
                  className="h-6 appearance-none rounded-md border border-slate-200 bg-white pl-1.5 pr-5 text-[10px] font-semibold text-slate-600 outline-none focus:border-orange-300"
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

        <div className="mt-1.5 flex items-end justify-between border-t border-dashed border-slate-300 pt-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Total
          </span>
          <span className="text-xl font-black tracking-tight text-slate-900">
            {inr(pricing.total)}
          </span>
        </div>
      </div>

      <div
        className={`grid ${posConfig?.showKot !== false ? "grid-cols-3" : "grid-cols-2"} gap-1.5 border-t border-slate-100 px-3 py-2`}
      >
        {posConfig?.showKot !== false && (
          <Button
            type="button"
            variant="outline"
            className="h-8 rounded-lg border-slate-200 text-[10px] font-semibold"
            onClick={onKot}
            disabled={!cart.length || busy || charging}
            title="Send to kitchen (F7)"
          >
            <ReceiptText className="mr-1 h-3.5 w-3.5" />
            KOT
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className="h-8 rounded-lg border-slate-200 text-[10px] font-semibold"
          onClick={onPrintBill}
          disabled={!cart.length || busy || charging}
          title="Print bill / invoice (F8)"
        >
          <ReceiptText className="mr-1 h-3.5 w-3.5" />
          Bill/Invoice
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-8 rounded-lg border-slate-200 text-[10px] font-semibold"
          onClick={onHold}
          disabled={!cart.length || busy || charging}
          title="Hold order (F9)"
        >
          <StickyNote className="mr-1 h-3.5 w-3.5" />
          Hold
        </Button>
      </div>

      <div className="space-y-2 border-t border-slate-100 px-3 pb-3 pt-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Payment
          </p>
          {splitPayments?.length > 0 && (
            <button
              type="button"
              onClick={onClearSplit}
              className="text-[9px] font-semibold text-rose-500"
            >
              Clear split
            </button>
          )}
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-lg border-slate-200 text-[10px] font-semibold"
              onClick={onOpenInvoice}
              disabled={!cart.length || busy || charging}
              title="Open invoice preview (same as invoice page)"
            >
              <ReceiptText className="mr-1 h-3.5 w-3.5" />
              Invoice
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-lg border-slate-200 text-[10px] font-semibold"
              onClick={onHold}
              disabled={!cart.length || busy || charging}
              title="Hold order (F9)"
            >
              Edit split
            </Button>
            {splitMismatch && (
              <p className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[9px] font-medium text-rose-600">
                Split totals {inr(splitTotal)}. Update it to{" "}
                {inr(pricing.total)}.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-1">
              {PAYMENT_METHODS.map((method) => {
                const Icon = method.icon;
                const walletBalance = Number(walletInfo?.balance || 0);
                const walletAvailable = walletBalance > 0;
                /*
                 * The strip locks for a settled bill AND for a cancelled
                 * one - the latter's money has gone back, so its rails
                 * must not be editable either.
                 */
                const stripLocked = alreadyPaid || isCancelledDraft;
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
                const active = stripLocked
                  ? chargedMode === method.id
                  : paymentMode === method.id;

                return (
                  <button
                    key={method.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onPaymentModeChange(method.id)}
                    className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-lg border text-[9px] font-semibold transition ${
                      active
                        ? isCancelledDraft
                          ? "border-violet-400 bg-violet-50 text-violet-700"
                          : alreadyPaid
                            ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                            : "border-orange-300 bg-orange-50 text-orange-700"
                        : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                    } disabled:cursor-not-allowed ${
                      stripLocked && active ? "" : "disabled:opacity-35"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {method.label}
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
            ) : alreadyPaid ? (
              <p className="flex items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-[9px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Bill collected
                {chargedMode ? ` · ${paymentLabel(chargedMode)}` : ""}
              </p>
            ) : null}

            {paymentMode === "cash" && (
              <div className="space-y-1.5">
                <div className="flex gap-1">
                  {suggestions.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => onTenderChange(String(amount))}
                      className={`flex-1 rounded-md border px-1 py-1 text-[9px] font-semibold transition ${
                        (tender === "" && amount === exactCash) ||
                        (tender !== "" && Number(tender) === amount)
                          ? "border-orange-300 bg-orange-50 text-orange-700"
                          : "border-slate-200 bg-white text-slate-500 hover:border-orange-200"
                      }`}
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
                    onChange={(event) => onTenderChange(event.target.value)}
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
            )}

            {paymentMode === "membership" && membershipShort && (
              <p className="rounded-lg bg-rose-50 px-2 py-1.5 text-[9px] font-medium text-rose-600">
                Membership credit is short by{" "}
                {inr(pricing.total - membershipCredit)}. Use split payment or
                another method.
              </p>
            )}
            {paymentMode === "membership" && membership && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[9px] text-emerald-700">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Membership</span>
                  <span className="font-bold">
                    {inr(membershipCredit)} credit
                  </span>
                </div>
              </div>
            )}
            {paymentMode === "wallet" && walletInfo && (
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
            )}
          </>
        )}

        <button
          type="button"
          onClick={onOpenSplit}
          disabled={alreadyPaid || isCancelledDraft}
          className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-200 py-1.5 text-[9px] font-semibold text-slate-400 transition hover:border-orange-200 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Split className="h-3 w-3" />
          Split payment
        </button>

        <Button
          type="button"
          className={`h-11 w-full rounded-xl text-sm font-bold text-white shadow-sm ${
            cancelledTookMoney
              ? "bg-violet-600"
              : isCancelledDraft
                ? "bg-slate-600"
                : alreadyPaid
                  ? "bg-emerald-600"
                  : "bg-slate-900 hover:bg-slate-800 disabled:opacity-50"
          }`}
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

        <p className="text-center text-[9px] text-slate-400">
          F9 Hold · F8 Bill · F7 KOT · Ctrl+Enter Charge
        </p>
        {isCancelledDraft && (
          <p
            className={`text-center text-[9px] font-medium ${
              cancelledTookMoney ? "text-violet-600" : "text-slate-500"
            }`}
          >
            {cancelledTookMoney
              ? "This order was cancelled after its payment was taken - the money went back (payment refunded). Reopen its status to charge again."
              : "This order was cancelled before any payment was taken - there is nothing to refund. Reopen its status to charge again."}
          </p>
        )}
      </div>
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

function CartLine({ item, onQtyChange, onRemove, onNotes, onSaveNotes }) {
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
    <div className="rounded-xl border border-slate-200 bg-white px-2 py-1.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-800">
            {item.name}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {inr(item.unitPrice)} each
          </p>
          {item.addons?.length > 0 && (
            <p className="mt-0.5 line-clamp-2 text-[9px] font-medium text-slate-500">
              + {item.addons.map((addon) => addon.name).join(", ")}
            </p>
          )}
          {item.notes && !editingNotes && (
            <button
              type="button"
              onClick={() => onNotes(item.lineId, { _editingNotes: true })}
              className="mt-0.5 block max-w-full truncate text-left text-[9px] italic text-orange-600"
              title="Edit item note"
            >
              {item.notes}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onQtyChange(item.lineId, Math.max(0, Number(item.qty) - 1))
            }
            className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
            aria-label="Decrease quantity"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-5 text-center text-[11px] font-bold text-slate-800">
            {item.qty}
          </span>
          <button
            type="button"
            onClick={() => onQtyChange(item.lineId, Number(item.qty) + 1)}
            className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
            aria-label="Increase quantity"
          >
            <Plus className="h-3 w-3" />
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
            className="h-7 min-w-[48px] px-2 text-[9px]"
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

      <div className="mt-1 flex items-center justify-between border-t border-dashed border-slate-100 pt-1">
        <button
          type="button"
          onClick={() => onNotes(item.lineId, { _editingNotes: !editingNotes })}
          disabled={savingNotes}
          className="flex items-center gap-1 text-[9px] font-medium text-slate-400 hover:text-orange-600 disabled:opacity-50"
        >
          <StickyNote className="h-2.5 w-2.5" />
          {item.notes ? "Edit note" : "Add note"}
        </button>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-slate-800">
            {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
          </span>
          <button
            type="button"
            onClick={() => onRemove(item.lineId)}
            disabled={savingNotes}
            className="text-slate-300 hover:text-rose-500 disabled:opacity-40"
            aria-label="Remove item"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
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

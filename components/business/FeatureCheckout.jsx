"use client";

import {
  BadgeCheck,
  Check,
  ChevronLeft,
  Clock3,
  Gift,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import CashfreePayment from "@/components/business/CashfreePayment";

export default function FeatureCheckout({
  features,
  selectedCount,
  total,
  payable,
  coupon,
  couponCode,
  couponLoading,
  formError,
  submitting,
  formatMoney,
  onBack,
  onRemoveFeature,
  onCouponCodeChange,
  onApplyCoupon,
  onClearOrder,
  onCashfreeSuccess,
}) {
  return (
    <section
      id="feature-payment"
      className="w-full space-y-6 pb-8"
      aria-label="Feature payment checkout"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={onBack}
        >
          <ChevronLeft className="mr-1.5 h-4 w-4" />
          Back to features
        </Button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-800">
          <ShieldCheck className="h-4 w-4" />
          Secure Cashfree checkout
        </span>
      </div>

      <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-900 px-5 py-6 text-white shadow-xl shadow-slate-900/10 sm:px-8 sm:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 -z-10 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-300">
              Feature checkout
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Complete your{" "}
              <span className="bg-gradient-to-r from-rose-300 via-pink-200 to-rose-400 bg-clip-text text-transparent">
                payment
              </span>
            </h1>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Pay securely online with Cashfree. We verify the payment with
              Cashfree before submitting your feature request.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-3 backdrop-blur">
            <p className="text-xs text-white/70">Your selection</p>
            <p className="mt-0.5 text-base font-bold">
              {selectedCount} feature{selectedCount === 1 ? "" : "s"}
            </p>
            <p className="mt-0.5 text-xs text-white/70">Yearly billing</p>
          </div>
        </div>
        <div className="mt-6 grid max-w-3xl grid-cols-3 gap-2 sm:gap-4">
          {[
            ["1", "Review", true],
            ["2", "Pay online", true],
            ["3", "We verify", false],
          ].map(([number, label, complete]) => (
            <div key={number} className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${complete ? "bg-primary text-primary-foreground" : "border border-white/30 text-white/70"}`}
              >
                {complete ? <Check className="h-4 w-4" /> : number}
              </span>
              <span className="text-[11px] font-semibold text-white/85 sm:text-sm">
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.35fr)]">
        <div className="order-2 space-y-5 lg:order-2">
          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700"
            >
              {formError}
            </p>
          )}

          <CashfreePayment
            amount={payable}
            featureKeys={features.map((feature) => feature.key)}
            formatMoney={formatMoney}
            disabled={submitting}
            onSuccess={onCashfreeSuccess}
          />
        </div>

        <Card className="order-1 overflow-hidden border-primary/20 shadow-sm lg:sticky lg:top-6 lg:order-1">
          <div className="border-b bg-primary/5/70 px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Order summary
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-slate-900">
              {selectedCount} selected feature{selectedCount === 1 ? "" : "s"}
            </h2>
          </div>
          <div className="space-y-4 p-5">
            <ul className="space-y-3">
              {features.map((feature) => (
                <li
                  key={feature.key}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {feature.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        1 year access
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {formatMoney(feature.yearlyPrice)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveFeature(feature)}
                      className="rounded-md p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${feature.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t pt-4">
              <label
                htmlFor="feature-coupon-code"
                className="mb-2 block text-sm font-semibold text-slate-800"
              >
                Have a coupon?
              </label>
              <div className="flex gap-2">
                <input
                  id="feature-coupon-code"
                  type="text"
                  value={couponCode}
                  onChange={(event) =>
                    onCouponCodeChange(event.target.value.toUpperCase())
                  }
                  placeholder="Enter code"
                  autoComplete="off"
                  className="min-w-0 flex-1 rounded-xl border bg-background px-3 py-2.5 text-sm uppercase outline-none focus:border-primary"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={couponLoading || !couponCode.trim()}
                  onClick={onApplyCoupon}
                >
                  {couponLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Gift className="mr-1.5 h-4 w-4" />
                  )}
                  {couponLoading ? "Checking" : "Apply"}
                </Button>
              </div>
              {coupon && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-green-700">
                  <BadgeCheck className="h-4 w-4" />
                  {coupon.code} applied · saved {formatMoney(coupon.discountAmount)}
                </p>
              )}
            </div>

            <div className="space-y-2 border-t pt-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(total)}</span>
              </div>
              {coupon && (
                <div className="flex justify-between font-medium text-green-700">
                  <span>Coupon discount</span>
                  <span>− {formatMoney(coupon.discountAmount)}</span>
                </div>
              )}
              <div className="flex items-end justify-between border-t pt-3">
                <span className="font-bold text-slate-900">Total due</span>
                <span className="text-lg font-bold text-slate-950">
                  {formatMoney(payable)}
                </span>
              </div>
              <p className="text-right text-[11px] text-slate-500">
                Billed yearly · one payment for all selected features
              </p>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3">
              <p className="flex items-center gap-2 text-xs font-bold text-blue-900">
                <Clock3 className="h-4 w-4" />
                What happens next?
              </p>
              <p className="mt-1.5 text-xs leading-5 text-blue-800">
                Once Cashfree confirms your payment, we submit your request and
                activate the features after a quick review. You can track it on
                this page.
              </p>
            </div>

            <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={onClearOrder}
              >
                Clear order
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={onBack}
              >
                Add more features
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </section>
  );
}

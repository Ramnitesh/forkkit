"use client";

import {
  BadgeCheck,
  Check,
  ChevronLeft,
  Clock3,
  Copy,
  CreditCard,
  Gift,
  Loader2,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function FeatureCheckout({
  features,
  selectedCount,
  total,
  payable,
  coupon,
  couponCode,
  couponLoading,
  upiId,
  upiName,
  upiQrCode,
  upiTransactionId,
  paymentScreenshot,
  paymentScreenshotName,
  formError,
  submitting,
  formatMoney,
  onBack,
  onUpiTransactionIdChange,
  onPaymentScreenshotChange,
  onRemovePaymentScreenshot,
  onRemoveFeature,
  onCouponCodeChange,
  onApplyCoupon,
  onSubmit,
  onClearOrder,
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
          className="-ml-3"
          onClick={onBack}
        >
          <ChevronLeft className="mr-1.5 h-4 w-4" />
          Back to features
        </Button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-800">
          <ShieldCheck className="h-4 w-4" />
          Secure UPI checkout
        </span>
      </div>

      <div className="overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-orange-950 px-5 py-6 text-white shadow-lg sm:px-8 sm:py-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-300">
              Feature checkout
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Complete your payment
            </h1>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Pay once for your selected features, then share the UPI
              reference so we can verify and activate your request.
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
            ["2", "Pay by UPI", true],
            ["3", "We verify", false],
          ].map(([number, label, complete]) => (
            <div key={number} className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${complete ? "bg-orange-400 text-white" : "border border-white/30 text-white/70"}`}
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
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <div className="border-b bg-slate-50/80 px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-bold text-slate-900">
                    Pay using any UPI app
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Scan the QR code or pay to the UPI ID. Please pay the exact
                    amount shown.
                  </p>
                </div>
              </div>
            </div>
            <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[220px_minmax(0,1fr)]">
              {upiQrCode ? (
                <div className="flex flex-col items-center rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-center">
                  <img
                    src={upiQrCode}
                    alt={`UPI QR code to pay ${formatMoney(payable)}`}
                    className="h-44 w-44 rounded-xl border bg-white p-2"
                  />
                  <p className="mt-3 text-sm font-bold text-slate-900">
                    Scan to pay
                  </p>
                  <p className="mt-1 text-[11px] leading-4 text-slate-600">
                    Use another phone or open this page on a larger screen.
                  </p>
                </div>
              ) : (
                <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-5 text-center">
                  <CreditCard className="h-8 w-8 text-amber-700" />
                  <p className="mt-3 text-sm font-bold text-amber-900">
                    UPI QR unavailable
                  </p>
                  <p className="mt-1 text-xs leading-5 text-amber-800">
                    Payment details are not configured. Please contact support
                    before making a transfer.
                  </p>
                </div>
              )}

              <div className="flex flex-col justify-center">
                <div className="rounded-2xl border bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">Pay to</p>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {upiName || "Indocia"}
                  </p>
                  {upiId && (
                    <>
                      <p className="mt-3 text-xs font-medium text-slate-500">
                        UPI ID
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="break-all font-mono text-sm font-semibold text-slate-800">
                          {upiId}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(upiId);
                              toast.success("UPI ID copied");
                            } catch {
                              toast.error(
                                "Could not copy the UPI ID. Please copy it manually.",
                              );
                            }
                          }}
                        >
                          <Copy className="mr-1.5 h-3.5 w-3.5" />
                          Copy
                        </Button>
                      </div>
                    </>
                  )}
                  <div className="mt-4 flex items-center justify-between border-t pt-3">
                    <span className="text-sm text-slate-600">Exact amount</span>
                    <span className="text-base font-bold text-slate-950">
                      {formatMoney(payable)}
                    </span>
                  </div>
                </div>
                <ol className="mt-4 space-y-3">
                  {[
                    "Open your UPI app and scan the QR or enter the UPI ID.",
                    "Confirm the payee and the exact amount shown above.",
                    "After payment, enter the UTR below or attach your receipt.",
                  ].map((step, index) => (
                    <li
                      key={step}
                      className="flex items-start gap-2.5 text-xs leading-5 text-slate-600"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </Card>

          <Card className="p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <ReceiptText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-bold text-slate-900">
                  Confirm your payment
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  Add either the transaction reference or a payment screenshot.
                  This helps us match your transfer.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="feature-upi-utr"
                  className="mb-2 block text-sm font-semibold"
                >
                  UPI transaction ID / UTR
                </label>
                <input
                  id="feature-upi-utr"
                  type="text"
                  value={upiTransactionId}
                  onChange={(event) =>
                    onUpiTransactionIdChange(event.target.value)
                  }
                  placeholder="e.g. 123456789012"
                  autoComplete="off"
                  className="w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Find it in your UPI app’s payment details.
                </p>
              </div>

              <div>
                <label
                  htmlFor="feature-payment-proof"
                  className="mb-2 block text-sm font-semibold"
                >
                  Payment screenshot{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </label>
                <input
                  id="feature-payment-proof"
                  type="file"
                  accept="image/*"
                  onChange={onPaymentScreenshotChange}
                  className="block w-full rounded-xl border bg-background text-sm file:mr-3 file:border-0 file:bg-orange-50 file:px-3 file:py-3 file:text-xs file:font-semibold file:text-orange-800"
                />
                <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
                  {paymentScreenshotName || "Image only · maximum 5 MB"}
                </p>
              </div>
            </div>

            {paymentScreenshot && (
              <div className="mt-4 flex items-center gap-3 rounded-xl border bg-slate-50 p-2.5">
                <img
                  src={paymentScreenshot}
                  alt="Payment screenshot preview"
                  className="h-14 w-14 rounded-lg border object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800">
                    Payment proof attached
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {paymentScreenshotName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRemovePaymentScreenshot}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove payment screenshot"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}

            {formError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700"
              >
                {formError}
              </p>
            )}

            <Button
              className="mt-5 h-12 w-full bg-gradient-to-r from-orange-500 to-rose-500 text-base font-bold shadow-md shadow-orange-200 hover:from-orange-600 hover:to-rose-600"
              disabled={submitting || !upiId}
              onClick={onSubmit}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Upload className="mr-2 h-5 w-5" />
              )}
              {submitting
                ? "Submitting payment details..."
                : "Submit payment details"}
            </Button>
            {!upiId && (
              <p className="mt-2 text-center text-xs text-amber-700">
                Submission is unavailable until UPI payment details are
                configured.
              </p>
            )}
            <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] leading-5 text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
              Your feature request is activated after payment verification. We
              do not store your UPI PIN or bank password.
            </p>
          </Card>
        </div>

        <Card className="order-1 overflow-hidden border-orange-200 shadow-sm lg:sticky lg:top-6 lg:order-1">
          <div className="border-b bg-orange-50/70 px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-orange-700">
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
                  className="min-w-0 flex-1 rounded-xl border bg-background px-3 py-2.5 text-sm uppercase outline-none focus:border-orange-500"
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
                We check your UTR or receipt and activate the requested features
                after confirming the payment. You can track the request on this
                page.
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

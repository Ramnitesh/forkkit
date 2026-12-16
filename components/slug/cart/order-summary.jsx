"use client";

import { Loader2, ShoppingBag, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inr } from "./format";
import { PaymentMethod } from "./payment-method";
import { CheckoutCredits } from "./checkout-credits";

export function OrderSummary({
  isSalon,
  subtotal,
  orderConfig,
  mode,
  needsPinnedDeliveryLocation,
  deliveryCoords,
  deliveryEvaluation,
  deliverySettings,
  deliveryFee,
  useMembership,
  membershipDiscount,
  membershipEstimate,
  tenant,
  payable,
  belowMin,
  placing,
  handlePlaceOrder,
  primaryMethod,
  brandSolidStyle,
  primaryLabel,
  whatsappSettings,
  sendEnquiry,
  online,
  selectedPaymentMethod,
  brandSoftStyle,
  selectPaymentMethod,
  brandColor,
  storeUpiReady,
  upi,
  cod,
  customerAuth,
  myMembership,
  setUseMembership,
  wallet,
  usePoints,
  setUsePoints,
  pointsValue,
  useWallet,
  setUseWallet,
  walletApplied,
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <h2 className="border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">
        {isSalon ? "Appointment summary" : "Order Summary"}
      </h2>

      <div className="space-y-2 border-b border-slate-100 py-3 text-xs">
        <div className="flex justify-between text-slate-600">
          <span>{isSalon ? "Services" : "Item Subtotal"}</span>
          <span className="font-medium text-slate-900">
            {inr(subtotal)}
          </span>
        </div>

        {!isSalon && (
          <div className="flex justify-between text-slate-600">
            <span>
              {orderConfig.labels[mode] || "Pickup"}
              {mode === "delivery" && (
                <span className="ml-1 text-[11px] text-slate-400">
                  {needsPinnedDeliveryLocation && !deliveryCoords
                    ? "(Pin location)"
                    : deliveryEvaluation.distanceKm !== null &&
                        deliverySettings.perKmFee > 0
                      ? `(${deliveryEvaluation.distanceKm} km)`
                      : "(Standard)"}
                </span>
              )}
            </span>
            <span className="font-medium text-slate-900">
              {mode === "delivery" &&
              needsPinnedDeliveryLocation &&
              !deliveryCoords ? (
                <span className="text-slate-400">Set location</span>
              ) : mode === "delivery" &&
                deliveryFee === 0 &&
                deliveryEvaluation.free ? (
                <span className="text-emerald-600">Free</span>
              ) : (
                inr(deliveryFee)
              )}
            </span>
          </div>
        )}

        <div className="flex justify-between text-slate-600">
          <span>GST &amp; taxes</span>
          <span className="font-small text-emerald-600">
            Included
          </span>
        </div>

        {useMembership && membershipDiscount > 0 && (
          <div className="flex justify-between font-semibold text-emerald-700">
            <span>Membership discount</span>
            <span>−{inr(membershipDiscount)}</span>
          </div>
        )}
      </div>

      {/* Payment method */}
      <PaymentMethod
        online={online}
        selectedPaymentMethod={selectedPaymentMethod}
        brandSoftStyle={brandSoftStyle}
        selectPaymentMethod={selectPaymentMethod}
        brandColor={brandColor}
        storeUpiReady={storeUpiReady}
        upi={upi}
        cod={cod}
        submitLabel={orderConfig.submitLabel}
      />

      {/* Membership / wallet (kept inside the summary) */}
      <CheckoutCredits
        customerAuth={customerAuth}
        myMembership={myMembership}
        useMembership={useMembership}
        setUseMembership={setUseMembership}
        membershipDiscount={membershipDiscount}
        membershipReason={membershipEstimate?.reason}
        membershipCoveredCount={membershipEstimate?.coveredCount}
        wallet={wallet}
        usePoints={usePoints}
        setUsePoints={setUsePoints}
        pointsValue={pointsValue}
        useWallet={useWallet}
        setUseWallet={setUseWallet}
        walletApplied={walletApplied}
        payable={payable}
      />

      {/* Total and actions */}
      <div className="py-2">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Payable
            </span>
            <span className="mt-0.5 block text-[11px] text-slate-400">
              {!tenant
                ? "Getting things ready…"
                : isSalon
                  ? "Choose your preferred time"
                  : `Estimated ready in ~${tenant.prepTimeMins || 0} min`}
            </span>
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-slate-900">
            {inr(payable)}
          </span>
        </div>
      </div>

      {belowMin && (
        <p className="mb-3 text-xs text-rose-600">
          Minimum order is {inr(tenant.minOrder)}. Add more items.
        </p>
      )}

      <div className="hidden space-y-2.5 lg:block">
        <Button
          disabled={placing || belowMin || !tenant}
          onClick={() => handlePlaceOrder(primaryMethod)}
          className="h-12 w-full rounded-xl text-sm font-extrabold shadow-lg transition hover:-translate-y-0.5"
          style={brandSolidStyle}
        >
          {!tenant ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Getting things ready…
            </>
          ) : placing ? (
            <>
              <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              {isSalon ? "Booking…" : "Creating order…"}
            </>
          ) : (
            <>
              <ShoppingBag className="mr-2 h-4 w-4" />
              {primaryLabel} • {inr(payable)}
            </>
          )}
        </Button>
      </div>

      {whatsappSettings.enquiry.enabled && (
        <div className="mt-4 hidden lg:block">
          <Button
            disabled={placing || !tenant}
            onClick={sendEnquiry}
            className="h-11 w-full rounded-xl border border-emerald-600 bg-white font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            <MessageCircle className="mr-2 h-4 w-4" />
            Enquiry on WhatsApp
          </Button>
          <p className="mt-2 text-center text-[11px] text-slate-400">
            Chat with our team for sizing &amp; customizations. No
            order is created.
          </p>
        </div>
      )}

      <p className="mt-3 text-center text-[11px] text-slate-400">
        {whatsappSettings.afterOrder.redirectToWhatsApp
          ? isSalon
            ? "WhatsApp opens after your appointment is created."
            : "WhatsApp opens after your order is created."
          : isSalon
            ? "Your appointment is created instantly."
            : "Your order is created instantly. You can open WhatsApp from the confirmation."}
      </p>
    </article>
  );
}

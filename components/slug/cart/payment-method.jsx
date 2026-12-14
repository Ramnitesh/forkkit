"use client";

export function PaymentMethod({
  online,
  selectedPaymentMethod,
  brandSoftStyle,
  selectPaymentMethod,
  brandColor,
  storeUpiReady,
  upi,
  cod,
  submitLabel,
}) {
  return (
    <div className="border-b border-slate-100 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Payment Method
        </span>
        <span className="text-[11px] font-semibold text-emerald-600">
          100% Secure
        </span>
      </div>

      <div className="space-y-2" role="radiogroup">
        {online.enabled && (
          <label
            className={`flex items-center justify-between rounded-xl border-2 p-2.5 transition ${
              selectedPaymentMethod !== "cod"
                ? "shadow-sm"
                : "border-slate-200 hover:border-slate-300"
            }`}
            style={
              selectedPaymentMethod !== "cod"
                ? brandSoftStyle
                : undefined
            }
          >
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name="payment_method"
                checked={selectedPaymentMethod !== "cod"}
                onChange={() => selectPaymentMethod("whatsapp")}
                className="h-4 w-4"
                style={{ accentColor: brandColor }}
              />

              <span>
                <span className="block text-xs font-bold leading-tight text-slate-900">
                  {storeUpiReady
                    ? "Instant UPI (GPay/PhonePe)"
                    : "Secure online payment"}
                </span>
                <span className="block text-[10px] text-slate-500">
                  {storeUpiReady
                    ? `${upi.id} • Verified ✓`
                    : `Opens after ${submitLabel}`}
                </span>
              </span>
            </span>

            {storeUpiReady && (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                FASTEST
              </span>
            )}
          </label>
        )}

        {cod.enabled && (
          <label
            className={`flex items-center justify-between rounded-xl border-2 p-2.5 transition ${
              selectedPaymentMethod === "cod"
                ? "shadow-sm"
                : "border-slate-200 hover:border-slate-300"
            }`}
            style={
              selectedPaymentMethod === "cod"
                ? brandSoftStyle
                : undefined
            }
          >
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name="payment_method"
                checked={selectedPaymentMethod === "cod"}
                onChange={() => selectPaymentMethod("cod")}
                className="h-4 w-4"
                style={{ accentColor: brandColor }}
              />

              <span>
                <span className="block text-xs font-bold leading-tight text-slate-900">
                  Cash on Delivery
                </span>
                <span className="block text-[10px] text-slate-500">
                  Pay cash/UPI at the doorstep
                </span>
              </span>
            </span>

            <span className="text-[10px] font-medium text-slate-400">
              Available
            </span>
          </label>
        )}

        {!online.enabled && !cod.enabled && (
          <label className="flex items-center justify-between rounded-xl border-2 p-2.5 shadow-sm">
            <span className="flex items-center gap-2.5">
              <input
                type="radio"
                name="payment_method"
                checked
                readOnly
                className="h-4 w-4"
                style={{ accentColor: brandColor }}
              />

              <span>
                <span className="block text-xs font-bold leading-tight text-slate-900">
                  Confirm on WhatsApp
                </span>
                <span className="block text-[10px] text-slate-500">
                  Pay the business directly
                </span>
              </span>
            </span>
          </label>
        )}
      </div>

      {cod.note && (
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          {cod.note}
        </p>
      )}

      {online.enabled && (
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          {storeUpiReady
            ? `UPI opens automatically after ${submitLabel}.`
            : `Secure payment opens after ${submitLabel}.`}
          {cod.enabled ? " Cash on delivery skips it." : null}
        </p>
      )}
    </div>
  );
}

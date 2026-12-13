"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

const SDK_URL = "https://sdk.cashfree.com/js/v3/cashfree.js";
const SDK_MODE =
  process.env.NEXT_PUBLIC_CASHFREE_ENVIRONMENT === "production"
    ? "production"
    : "sandbox";

/*
 * Cashfree hosted checkout for the business features page.
 *
 * Flow:
 *   1. Ask our server to create an order (secret key stays server-side).
 *   2. Open Cashfree's PCI-compliant hosted checkout with the returned
 *      payment session id.
 *   3. Verify the order status from our server before calling onSuccess.
 *
 * We use the modal variant so the promise resolves on this page. A return_url
 * is still sent to Cashfree as a fallback for users whose browser redirects.
 */
export default function CashfreePayment({
  amount,
  featureKeys = [],
  formatMoney,
  onSuccess,
  disabled = false,
}) {
  const [status, setStatus] = useState("idle"); // idle | loading | verifying | error
  const [error, setError] = useState("");
  const cashfreeRef = useRef(null);
  const scriptRef = useRef(null);

  const loadSdk = useCallback(() => {
    if (cashfreeRef.current) return Promise.resolve(cashfreeRef.current);
    if (scriptRef.current) return scriptRef.current;

    scriptRef.current = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${SDK_URL}"]`);
      const script = existing || document.createElement("script");

      script.onload = () => {
        if (typeof window.Cashfree !== "function") {
          reject(new Error("Cashfree SDK failed to initialise."));
          return;
        }
        cashfreeRef.current = window.Cashfree({ mode: SDK_MODE });
        resolve(cashfreeRef.current);
      };
      script.onerror = () =>
        reject(new Error("Could not load the Cashfree checkout script."));

      if (!existing) {
        script.src = SDK_URL;
        script.async = true;
        document.head.appendChild(script);
      }
    });

    return scriptRef.current;
  }, []);

  useEffect(() => {
    // Warm up the SDK in the background while the tenant reviews the order.
    loadSdk().catch(() => {});
  }, [loadSdk]);

  async function getCustomer() {
    try {
      const token = localStorage.getItem("indocia-token");
      const res = await fetch("/api/business/me", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) return {};
      const payload = await res.json();
      const user = payload.user || {};
      return {
        id: String(user.id || user.userId || `indocia_${Date.now()}`),
        name: user.name || payload.business?.name || "Indocia Customer",
        email: user.email || "customer@example.com",
        phone: user.phone || "9999999999",
      };
    } catch {
      return {};
    }
  }

  async function handlePay() {
    setError("");
    setStatus("loading");

    try {
      const token = localStorage.getItem("indocia-token");
      const featureRes = await fetch("/api/business/features", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const featurePayload = await featureRes.json();

      if (!featureRes.ok) {
        throw new Error(
          featurePayload.error ||
            "Could not check your feature request status.",
        );
      }

      const selectedPendingFeatures = (featurePayload.features || []).filter(
        (feature) =>
          featureKeys.includes(feature.key) && feature.state === "pending",
      );

      if (selectedPendingFeatures.length) {
        throw new Error(
          `${selectedPendingFeatures.map((feature) => feature.label).join(", ")} ${
            selectedPendingFeatures.length === 1 ? "is" : "are"
          } already awaiting confirmation.`,
        );
      }

      const customer = await getCustomer();

      const orderRes = await fetch("/api/cashfree/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderAmount: amount,
          orderCurrency: "INR",
          featureKeys,
          customer,
          returnUrl: `${window.location.origin}/business/features?payment=returned`,
        }),
      });

      const orderPayload = await orderRes.json();
      if (!orderRes.ok) {
        throw new Error(orderPayload.error || "Could not start the payment.");
      }

      const { orderId, paymentSessionId } = orderPayload;
      if (!paymentSessionId) {
        throw new Error("Cashfree did not return a payment session.");
      }

      const cashfree = await loadSdk();

      const result = await cashfree.checkout({
        paymentSessionId,
        redirectTarget: "_modal",
      });

      if (result?.error) {
        throw new Error(result.error?.message || "The payment was cancelled.");
      }

      setStatus("verifying");

      const verifyRes = await fetch(
        `/api/cashfree/orders?orderId=${encodeURIComponent(orderId)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const verifyPayload = await verifyRes.json();

      if (!verifyRes.ok) {
        throw new Error(verifyPayload.error || "Could not verify the payment.");
      }

      if (!verifyPayload.paid) {
        throw new Error(
          `Payment is ${verifyPayload.orderStatus || "not confirmed"}. Please try again once it completes.`,
        );
      }

      toast.success("Payment verified successfully.");
      setStatus("idle");
      onSuccess?.({
        orderId,
        paymentRef: verifyPayload.paymentRef || orderId,
        amount: verifyPayload.amount || amount,
      });
    } catch (err) {
      const message = err.message || "The payment could not be completed.";
      setError(message);
      setStatus("error");
      toast.error(message);
    }
  }

  const busy = status === "loading" || status === "verifying";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <CreditCard className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-bold text-slate-900">Pay online</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            Cards, UPI, net banking and wallets. The payment is verified with
            Cashfree before your request is submitted.
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-xl border bg-slate-50 px-4 py-3">
        <span className="text-sm text-slate-600">Amount to pay</span>
        <span className="text-base font-bold text-slate-950">
          {formatMoney ? formatMoney(amount) : `₹${amount}`}
        </span>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700"
        >
          {error}
        </p>
      )}

      <Button
        type="button"
        className="mt-5 h-12 w-full bg-primary text-base font-bold text-primary-foreground hover:bg-primary/90"
        disabled={disabled || busy || amount <= 0}
        onClick={handlePay}
      >
        {busy ? (
          <>
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            {status === "verifying"
              ? "Verifying payment..."
              : "Opening checkout..."}
          </>
        ) : (
          <>
            <CreditCard className="mr-2 h-5 w-5" />
            Pay {formatMoney ? formatMoney(amount) : `₹${amount}`} online
          </>
        )}
      </Button>

      <div className="mt-4 flex flex-col items-center gap-3">
        <div className="flex items-center gap-2 rounded-full border border-green-100 bg-green-50 px-3 py-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-green-600" />
          <p className="text-[11px] font-medium leading-4 text-slate-600">
            Secure payments. Your card details and UPI PIN stay private.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 rounded-lg bg-slate-700 px-4 py-2.5 shadow-sm">
          <span className="text-[11px] font-medium text-white">Powered by</span>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://cashfreelogo.cashfree.com/cashfreepayments/logopng4x/Cashfree_Payments_Logo.png"
            alt="Cashfree Payments"
            className="h-6 w-auto object-contain"
            loading="lazy"
          />
        </div>
      </div>
    </div>
  );
}

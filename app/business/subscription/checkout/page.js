"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, Loader2, CreditCard, Copy } from "lucide-react";

const indocia_UPI_ID = process.env.NEXT_PUBLIC_INDOCIA_UPI_ID;
const indocia_UPI_NAME = process.env.NEXT_PUBLIC_INDOCIA_UPI_NAME;

export default function CheckoutPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const planId = searchParams.get("plan");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [plan, setPlan] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [upiTransactionId, setUpiTransactionId] = useState("");
  const [paymentScreenshot, setPaymentScreenshot] = useState("");
  const [paymentScreenshotName, setPaymentScreenshotName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [referral, setReferral] = useState(null);
  const [referralLoading, setReferralLoading] = useState(false);

  const [upiQrCode, setUpiQrCode] = useState("");

  useEffect(() => {
    async function generateUpiQr() {
      if (!indocia_UPI_ID || !plan?.price) {
        setUpiQrCode("");
        return;
      }

      try {
        const upiUrl =
          `upi://pay?pa=${encodeURIComponent(indocia_UPI_ID)}` +
          `&pn=${encodeURIComponent(indocia_UPI_NAME || "Indocia")}` +
          `&am=${encodeURIComponent(referral?.amount ?? plan.price)}` +
          `&cu=INR`;

        const qr = await QRCode.toDataURL(upiUrl, {
          width: 300,
          margin: 2,
          errorCorrectionLevel: "H",
        });

        setUpiQrCode(qr);
      } catch (error) {
        console.error("UPI QR generation failed:", error);
        setUpiQrCode("");
      }
    }

    generateUpiQr();
  }, [indocia_UPI_ID, indocia_UPI_NAME, plan?.price, referral?.amount]);

  /* =========================================================
     LOAD SELECTED PLAN
  ========================================================= */

  useEffect(() => {
    let cancelled = false;

    async function loadPlan() {
      try {
        setLoading(true);
        setError("");

        if (!planId) {
          setError("Subscription plan was not selected.");
          return;
        }

        const token = localStorage.getItem("indocia-token");

        if (!token) {
          router.push("/business/login");
          return;
        }

        const response = await fetch(
          "/api/business/subscription?action=overview",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "Unable to load subscription information.",
          );
        }

        const selectedPlan = (data.plans || []).find(
          (item) => String(item.id) === String(planId),
        );

        if (!selectedPlan) {
          throw new Error("Selected subscription plan was not found.");
        }

        if (!cancelled) {
          setPlan(selectedPlan);
        }
      } catch (err) {
        console.error("Checkout loading error:", err);

        if (!cancelled) {
          setError(err?.message || "Unable to load checkout information.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadPlan();

    return () => {
      cancelled = true;
    };
  }, [planId, router]);

  /* =========================================================
     SUBMIT PAYMENT / ACTIVATE FREE PLAN
  ========================================================= */

  async function submitPayment() {
    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        router.push("/business/login");
        return;
      }

      if (!plan) {
        throw new Error("Subscription plan not found.");
      }

      const price = Number(plan.price || 0);

      const isFreePlan = price <= 0;

      if (!isFreePlan && !upiTransactionId.trim() && !paymentScreenshot) {
        setError("Add a UTR / transaction ID or upload payment evidence.");
        return;
      }

      const response = await fetch("/api/business/subscription", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: isFreePlan ? "activate-free" : "submit-payment",

          /*
           * IMPORTANT:
           * planId comes from the database/API.
           *
           * Do NOT hardcode:
           * plan_free
           * plan_basic
           * plan_pro
           */
          planId,

          ...(isFreePlan
            ? {}
            : {
                upiTransactionId: upiTransactionId.trim(),
                referralCode: referralCode.trim(),
                paymentScreenshot,
              }),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Unable to process subscription.");
      }

      setSuccess(
        data?.message ||
          (isFreePlan
            ? "Free plan activated successfully."
            : "Payment submitted successfully and is waiting for verification."),
      );

      /*
       * Redirect after successful activation/submission.
       */
      setTimeout(() => {
        router.push("/business/subscription");
      }, 1500);
    } catch (err) {
      console.error("Subscription error:", err);

      setError(err?.message || "Unable to process subscription.");
    } finally {
      setSubmitting(false);
    }
  }

  async function applyReferralCode() {
    const code = referralCode.trim();

    if (!code) {
      setReferral(null);
      return;
    }

    try {
      setReferralLoading(true);
      setError("");

      const response = await fetch(
        `/api/business/subscription?action=validate-referral&planId=${encodeURIComponent(planId)}&code=${encodeURIComponent(code)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
          },
          cache: "no-store",
        },
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Invalid referral code.");
      }

      setReferral(data.discount);
    } catch (err) {
      setReferral(null);
      setError(err?.message || "Unable to apply referral code.");
    } finally {
      setReferralLoading(false);
    }
  }

  function handlePaymentScreenshot(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please upload a payment screenshot image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Payment evidence must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setPaymentScreenshot(String(reader.result || ""));
      setPaymentScreenshotName(file.name);
      setError("");
    };

    reader.onerror = () => {
      setError("Unable to read the payment screenshot.");
    };

    reader.readAsDataURL(file);
  }

  /* =========================================================
     LOADING
  ========================================================= */

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-orange-500" />

          <p className="text-sm text-muted-foreground">Loading checkout...</p>
        </div>
      </div>
    );
  }

  /* =========================================================
     ERROR WITHOUT PLAN
  ========================================================= */

  if (error && !plan) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Link
          href="/business/subscription"
          className="mb-6 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Subscription
        </Link>

        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">
          <h2 className="font-semibold">Checkout Error</h2>

          <p className="mt-2 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  /* =========================================================
     SAFETY CHECK
  ========================================================= */

  if (!plan) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Link
          href="/business/subscription"
          className="mb-6 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Subscription
        </Link>

        <div className="rounded-2xl border bg-card p-6">
          <p className="text-sm text-muted-foreground">
            Subscription plan could not be loaded.
          </p>
        </div>
      </div>
    );
  }

  /* =========================================================
     PLAN DATA
  ========================================================= */

  const price = Number(plan.price || 0);

  const isFree = price <= 0;

  const durationDays =
    Number(plan.durationDays || 0) > 0 ? Number(plan.durationDays) : 365;

  const payableAmount = referral?.amount ?? price;

  /* =========================================================
     UI
  ========================================================= */

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      {/* BACK */}
      <Link
        href="/business/subscription"
        className="mb-6 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Subscription
      </Link>

      {/* HEADER */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold">
          {isFree ? "Activate Plan" : "Upgrade Plan"}
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Complete your subscription activation.
        </p>
      </div>

      {/* ERROR */}
      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* SUCCESS */}
      {success && (
        <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* ===================================================
            SELECTED PLAN
        =================================================== */}

        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-semibold">Selected Plan</h2>

          <div className="rounded-xl border p-5">
            <h3 className="text-2xl font-bold">{plan.name}</h3>

            <p className="mt-2 text-sm text-muted-foreground">
              {plan.description || ""}
            </p>

            <div className="mt-5">
              <span className="text-4xl font-bold">
                ₹{price.toLocaleString("en-IN")}
              </span>

              <span className="ml-2 text-sm text-muted-foreground">
                / {durationDays} days
              </span>
            </div>

            {/* FEATURES */}

            {Array.isArray(plan.features) && plan.features.length > 0 && (
              <div className="mt-6 space-y-3">
                {plan.features.map((feature, index) => (
                  <div key={index} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />

                    <span>
                      {typeof feature === "string"
                        ? feature
                        : feature?.name ||
                          feature?.label ||
                          JSON.stringify(feature)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ===================================================
            PAYMENT
        =================================================== */}

        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-orange-500" />

            <h2 className="text-lg font-semibold">Payment</h2>
          </div>

          {/* =================================================
              FREE PLAN
          ================================================= */}

          {isFree ? (
            <div className="rounded-xl border border-green-200 bg-green-50 p-5">
              <h3 className="font-semibold text-green-800">Free Plan</h3>

              <p className="mt-2 text-sm text-green-700">
                This plan is free. Click the button below to activate it.
              </p>
            </div>
          ) : (
            /* =================================================
               PAID PLAN
            ================================================= */

            <>
              <div className="rounded-xl border bg-muted/30 p-5">
                <p className="text-sm font-medium">
                  Pay ₹{payableAmount.toLocaleString("en-IN")} using UPI
                </p>

                <div className="mt-4 space-y-2">
                  <label
                    htmlFor="referral-code"
                    className="text-sm font-medium"
                  >
                    Referral code
                  </label>

                  <div className="flex gap-2">
                    <input
                      id="referral-code"
                      value={referralCode}
                      onChange={(event) => {
                        setReferralCode(event.target.value.toUpperCase());
                        setReferral(null);
                      }}
                      placeholder="Enter code"
                      className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
                    />

                    <button
                      type="button"
                      onClick={applyReferralCode}
                      disabled={referralLoading}
                      className="rounded-md bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-50"
                    >
                      {referralLoading ? "Checking..." : "Apply"}
                    </button>
                  </div>

                  {referral && (
                    <p className="text-sm font-medium text-green-600">
                      Discount applied: ₹
                      {Number(referral.discountAmount).toLocaleString("en-IN")}.
                      Pay ₹{Number(referral.amount).toLocaleString("en-IN")}.
                    </p>
                  )}
                </div>

                {/* UPI QR CODE */}

                {upiQrCode && (
                  <div className="mt-5 flex flex-col items-center">
                    <div className="rounded-2xl border bg-white p-4 shadow-sm">
                      <img
                        src={upiQrCode}
                        alt="UPI payment QR code"
                        className="h-56 w-56"
                      />
                    </div>

                    <p className="mt-3 text-center text-sm font-medium">
                      Scan to pay ₹{payableAmount.toLocaleString("en-IN")}
                    </p>

                    <p className="mt-1 text-center text-xs text-muted-foreground">
                      Open any UPI app and scan this QR code
                    </p>
                  </div>
                )}

                <p className="mt-4 text-xs text-muted-foreground">
                  After completing the payment, add the UTR / transaction ID or
                  upload a payment screenshot. Your payment will be manually
                  verified.
                </p>
              </div>

              {/* PAYMENT EVIDENCE */}

              <div className="mt-5">
                <label className="mb-2 block text-sm font-medium">
                  Payment evidence
                </label>

                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePaymentScreenshot}
                  className="block w-full rounded-xl border bg-background px-4 py-3 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm"
                />

                <p className="mt-2 text-xs text-muted-foreground">
                  Upload a screenshot of the successful payment, up to 5 MB.
                  {paymentScreenshotName
                    ? ` Selected: ${paymentScreenshotName}`
                    : ""}
                </p>
              </div>

              {/* UTR */}

              <div className="mt-5">
                <label className="mb-2 block text-sm font-medium">
                  UPI Transaction ID / UTR{" "}
                  <span className="text-muted-foreground">
                    (optional if screenshot is uploaded)
                  </span>
                </label>

                <input
                  type="text"
                  value={upiTransactionId}
                  onChange={(e) => setUpiTransactionId(e.target.value)}
                  placeholder="Enter UTR / transaction ID"
                  autoComplete="off"
                  className="w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none focus:border-orange-500"
                />

                <p className="mt-2 text-xs text-muted-foreground">
                  Enter the transaction reference exactly as shown by your UPI
                  app.
                </p>
              </div>
            </>
          )}

          {/* =================================================
              SUBMIT
          ================================================= */}

          <button
            type="button"
            disabled={submitting}
            onClick={submitPayment}
            className="mt-6 flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : isFree ? (
              "Activate Free Plan"
            ) : (
              "Submit Payment for Verification"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

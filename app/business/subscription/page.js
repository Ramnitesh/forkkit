"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Crown,
  Loader2,
  Sparkles,
  Clock,
  ShieldCheck,
  Check,
} from "lucide-react";

export default function SubscriptionPage() {
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [pendingPayment, setPendingPayment] = useState(null);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    loadSubscription();
  }, []);

  async function loadSubscription() {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("indocia-token");

      if (!token) {
        window.location.href = "/business/login";
        return;
      }

      const response = await fetch(
        "/api/business/subscription?action=overview",
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Unable to load subscription");
      }

      setPlans(data.plans || []);
      setSubscription(data.subscription || null);
      setPendingPayment(data.pendingPayment || null);
      setPayments(data.payments || []);
    } catch (error) {
      console.error("Subscription loading error:", error);

      setError(error?.message || "Unable to load subscription information.");
    } finally {
      setLoading(false);
    }
  }

  function formatDate(date) {
    if (!date) return "";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return "";
    }

    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  /* =========================================================
     CURRENT PLAN

     IMPORTANT:

     We identify the Free plan by SLUG, not ID.

     This is important because subscription_plans.id is now
     UUID and can no longer be assumed to be "free".
  ========================================================= */

  const currentPlanSlug = subscription?.planSlug
    ? String(subscription.planSlug).toLowerCase()
    : "free";

  const currentPlan =
    plans.find(
      (plan) => String(plan.slug || "").toLowerCase() === currentPlanSlug,
    ) || null;

  /* =========================================================
     The old module matrix moved to the Features page — plans no
     longer decide what a tenant can use.
  ========================================================= */

  const currentPlanName =
    subscription?.planName || currentPlan?.name || "Starter";

  const currentPlanDescription =
    subscription?.planDescription ||
    currentPlan?.description ||
    "Free plan with essential Indocia features.";

  const currentStatus = subscription?.status || "active";

  const currentExpiry = subscription?.expiresAt || null;

  /* =========================================================
     LOADING
  ========================================================= */

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-orange-500" />

          <p className="text-sm text-muted-foreground">
            Loading subscription...
          </p>
        </div>
      </div>
    );
  }

  /* =========================================================
     HELPERS
  ========================================================= */

  /* =========================================================
   PAGE
========================================================= */

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="mb-8">
        <Link
          href="/business"
          className="mb-4 inline-flex items-center text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Crown className="h-7 w-7 text-orange-500" />

              <h1 className="text-3xl font-bold">Subscription</h1>
            </div>

            <p className="text-sm text-muted-foreground">
              Manage your Indocia subscription plan.
            </p>
          </div>
        </div>
      </div>

      {/* =====================================================
          ERROR
      ===================================================== */}

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* =====================================================
          CURRENT PLAN
      ===================================================== */}

      <div className="relative mb-10 overflow-hidden rounded-2xl border-2 border-green-500 bg-gradient-to-br from-green-50 via-white to-emerald-50 p-6 shadow-sm">
        {/* ACTIVE PLAN LABEL */}

        <div className="absolute right-0 top-0">
          <div className="rounded-bl-2xl bg-green-600 px-5 py-2 text-xs font-bold tracking-wide text-white">
            ACTIVE PLAN
          </div>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-green-100">
                <ShieldCheck className="h-5 w-5 text-green-600" />
              </div>

              <h2 className="text-lg font-semibold text-green-900">
                Your Current Subscription
              </h2>
            </div>

            <p className="text-3xl font-extrabold text-gray-900">
              {currentPlanName}
            </p>

            <p className="mt-1 max-w-2xl text-sm text-gray-600">
              {currentPlanDescription}
            </p>

            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-green-100 px-4 py-2 text-sm font-semibold text-green-700">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              Currently Active
            </div>
          </div>

          <div className="rounded-xl border border-green-200 bg-white/80 p-4 text-left sm:min-w-[190px] sm:text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Plan Status
            </p>

            <p className="mt-1 text-lg font-bold capitalize text-gray-900">
              {currentStatus}
            </p>

            {currentExpiry ? (
              <>
                <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Expires
                </p>

                <p className="mt-1 text-sm font-bold text-gray-900">
                  {formatDate(currentExpiry)}
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs font-semibold text-green-700">
                Lifetime access
              </p>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================
          FEATURES MARKETPLACE CTA

          Feature activation moved to its own page — plans are only
          about the legacy storefront subscription now.
      ===================================================== */}

      <div className="mb-10 rounded-2xl border bg-card p-6">
        <div className="mb-1 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-orange-500" />
          <h2 className="text-xl font-bold">Features</h2>
        </div>

        <p className="mb-5 text-sm text-muted-foreground">
          Activate only what you need — Customer Login, Wallet, Membership,
          Inventory, Multi-Outlet and more, each with simple yearly pricing.
        </p>

        <Link
          href="/business/features"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-5 py-2.5 text-sm font-bold text-white hover:opacity-90"
        >
          <Sparkles className="h-4 w-4" />
          Manage Features
        </Link>
      </div>

      {/* =====================================================
          PENDING PAYMENT
      ===================================================== */}

      {pendingPayment && (
        <div className="mb-8 rounded-2xl border border-orange-200 bg-orange-50 p-5">
          <div className="flex gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />

            <div>
              <h3 className="font-semibold text-orange-900">
                Payment verification pending
              </h3>

              <p className="mt-1 text-sm text-orange-800">
                Your payment for <strong>{pendingPayment.planName}</strong> has
                been submitted and is waiting for approval.
              </p>

              <p className="mt-2 text-sm text-orange-800">
                UTR: <strong>{pendingPayment.upiTransactionId}</strong>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          PLANS
      ===================================================== */}

      <div className="mb-5">
        <h2 className="text-2xl font-bold">Choose Your Plan</h2>

        <p className="mt-1 text-sm text-muted-foreground">
          Your active plan is highlighted below. Upgrade whenever you are ready.
        </p>
      </div>

      {plans.length === 0 ? (
        <div className="rounded-2xl border bg-card p-10 text-center">
          <Sparkles className="mx-auto mb-4 h-10 w-10 text-orange-500" />

          <h3 className="text-xl font-semibold">No plans available</h3>

          <p className="mt-2 text-sm text-muted-foreground">
            Subscription plans are currently unavailable.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            /* =================================================
               ACTIVE PLAN CHECK

               Use slug instead of ID.

               Example:

               Free     → slug = "free"
               Business → slug = "business"
               Growth   → slug = "growth"
            ================================================= */

            const planSlug = String(plan.slug || "").toLowerCase();

            const isCurrent = planSlug === currentPlanSlug;

            const isFree = planSlug === "free";

            const features = Array.isArray(plan.features) ? plan.features : [];

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition ${
                  isCurrent
                    ? "border-green-500 ring-2 ring-green-500/30 shadow-md"
                    : "hover:-translate-y-1 hover:shadow-md"
                }`}
              >
                {/* =================================================
                    ACTIVE PLAN BAR
                ================================================= */}

                {isCurrent && (
                  <div className="flex items-center justify-center gap-2 bg-green-600 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white">
                    <ShieldCheck className="h-4 w-4" />
                    Your Active Plan
                  </div>
                )}

                <div className="flex flex-1 flex-col p-6">
                  {/* =================================================
                      PLAN NAME
                  ================================================= */}

                  <div className="mb-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-xl font-bold">{plan.name}</h3>

                        {isFree && (
                          <span className="mt-1 inline-block text-xs font-medium text-muted-foreground">
                            No credit card required
                          </span>
                        )}
                      </div>

                      {isCurrent && (
                        <span className="shrink-0 rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
                          ACTIVE
                        </span>
                      )}
                    </div>

                    <p className="mt-2 min-h-[40px] text-sm text-muted-foreground">
                      {plan.description || ""}
                    </p>
                  </div>

                  {/* =================================================
                      PRICE
                  ================================================= */}

                  <div className="mb-6">
                    <span className="text-4xl font-extrabold">
                      ₹{Number(plan.price || 0).toLocaleString("en-IN")}
                    </span>

                    {isFree ? (
                      <span className="ml-1 text-sm font-medium text-green-600">
                        / lifetime
                      </span>
                    ) : (
                      <span className="ml-1 text-sm text-muted-foreground">
                        / {plan.durationDays || 365} days
                      </span>
                    )}
                  </div>

                  {/* =================================================
                      FEATURES
                  ================================================= */}

                  <div className="mb-6 flex-1 space-y-3">
                    {features.length > 0 ? (
                      features.map((feature, index) => (
                        <div
                          key={index}
                          className="flex items-start gap-2 text-sm"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />

                          <span>
                            {typeof feature === "string"
                              ? feature
                              : feature?.name ||
                                feature?.label ||
                                JSON.stringify(feature)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Plan features will be available soon.
                      </p>
                    )}
                  </div>

                  {/* =================================================
                      ACTIVE PLAN MESSAGE
                  ================================================= */}

                  {isCurrent && (
                    <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
                        <Check className="h-4 w-4" />

                        {isFree ? "Free plan is active" : "Currently activated"}
                      </div>

                      <p className="mt-1 text-xs text-green-700">
                        {isFree
                          ? "Your business is currently using the Indocia Starter plan."
                          : currentExpiry
                            ? `Valid until ${formatDate(currentExpiry)}`
                            : "Your subscription is currently active."}
                      </p>
                    </div>
                  )}

                  {/* =================================================
                      BUTTON
                  ================================================= */}

                  <Link
                    href={
                      isCurrent
                        ? "#"
                        : `/business/subscription/checkout?plan=${encodeURIComponent(
                            plan.id,
                          )}`
                    }
                    className={`block w-full rounded-xl px-4 py-3 text-center text-sm font-semibold transition ${
                      isCurrent
                        ? "pointer-events-none cursor-default border border-green-300 bg-green-100 text-green-700"
                        : isFree
                          ? "border border-green-300 bg-green-50 text-green-700 hover:bg-green-100"
                          : "bg-gradient-to-r from-orange-500 to-rose-500 text-white hover:opacity-90"
                    }`}
                  >
                    {isCurrent
                      ? "✓ Current Plan"
                      : isFree
                        ? "Activate Free Plan"
                        : "Upgrade Plan"}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================
          PAYMENT HISTORY
      ===================================================== */}

      {payments.length > 0 && (
        <div className="mt-10 rounded-2xl border bg-card p-6">
          <h2 className="mb-4 text-xl font-bold">Payment History</h2>

          <div className="space-y-3">
            {payments.map((payment) => (
              <div
                key={payment.id}
                className="flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold">{payment.planName}</p>

                  <p className="text-xs text-muted-foreground">
                    UTR: {payment.upiTransactionId}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {payment.submittedAt ? formatDate(payment.submittedAt) : ""}
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <p className="font-semibold">
                    ₹{Number(payment.amount || 0).toLocaleString("en-IN")}
                  </p>

                  <span className="text-xs font-medium capitalize">
                    {payment.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

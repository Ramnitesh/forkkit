"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Sparkles,
  Loader2,
  UserRound,
  Contact,
  Wallet,
  Crown,
  ReceiptText,
  Armchair,
  Users,
  Boxes,
  Building2,
  Gift,
  Check,
  Settings2,
  BadgeIndianRupee,
  X,
  Clock3,
  Trash2,
  Upload,
  CalendarClock,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { FEATURES } from "@/lib/modules";

import WalletPanel from "@/components/business/WalletPanel";
import MembershipPanel from "@/components/business/MembershipPanel";
import ReferralPanel from "@/components/business/ReferralPanel";

const indocia_UPI_ID = process.env.NEXT_PUBLIC_INDOCIA_UPI_ID;
const indocia_UPI_NAME = process.env.NEXT_PUBLIC_INDOCIA_UPI_NAME;

const ICONS = {
  UserRound,
  Contact,
  Wallet,
  Crown,
  ReceiptText,
  Armchair,
  Users,
  Boxes,
  Building2,
  Gift,
};

/*
 * Features that own configuration, not just an on/off switch.
 *
 * Customer Wallet, Membership and Referral Rewards are dependent on the
 * customer feature set, so their setup lives here beside the activation that
 * unlocks them — the Manage panel on the feature card opens the matching panel
 * below the grid. Keys must match the catalog in lib/modules.js.
 */
const CONFIGURABLE = {
  customerWallet: {
    label: "Wallet & Loyalty",
    Component: WalletPanel,
  },
  membership: {
    label: "Membership",
    Component: MembershipPanel,
  },
  referrals: {
    label: "Referral Rewards",
    Component: ReferralPanel,
  },
};

const inr = (n) =>
  Number(n || 0) > 0 ? `₹${Number(n).toLocaleString("en-IN")}` : "Free";

function formatDate(value) {
  if (!value) return "—";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function daysLeft(expiresAt) {
  if (!expiresAt) return null;

  const expiry = new Date(expiresAt);

  if (Number.isNaN(expiry.getTime())) return null;

  return Math.ceil((expiry.getTime() - Date.now()) / 86400000);
}

export default function FeaturesPage() {
  const [features, setFeatures] = useState([]);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [manageKey, setManageKey] = useState("");

  /*
   * Which configurable feature's panel is open below the grid. Cleared when the
   * feature stops being active, so turning a feature off can't leave its panel
   * on screen behind a now-unpaid feature.
   */
  const [configKey, setConfigKey] = useState("");

  /* Selection cart */
  const [selected, setSelected] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [upiTransactionId, setUpiTransactionId] = useState("");
  const [paymentScreenshot, setPaymentScreenshot] = useState("");
  const [paymentScreenshotName, setPaymentScreenshotName] = useState("");
  const [formError, setFormError] = useState("");
  const [upiQrCode, setUpiQrCode] = useState("");

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/subscription?action=features", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setFeatures(payload.features || []);
      setPendingRequest(payload.pendingRequest || null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const byKey = useMemo(
    () => Object.fromEntries(features.map((feature) => [feature.key, feature])),
    [features],
  );

  const selectedFeatures = useMemo(
    () => selected.map((key) => byKey[key]).filter(Boolean),
    [selected, byKey],
  );

  /*
   * Drop the config panel if its feature stopped being active — turned off,
   * expired, or deactivated server-side. The render already refuses to show a
   * panel for an inactive feature; this keeps the button label ("Hide
   * settings") from going stale too.
   */
  useEffect(() => {
    if (configKey && byKey[configKey]?.state !== "active") {
      setConfigKey("");
    }
  }, [configKey, byKey]);

  /*
   * The total is computed from the prices the server sent, and the
   * server recomputes it anyway before recording anything — this number
   * is for the tenant to check, not the authority.
   */
  const total = selectedFeatures.reduce(
    (sum, feature) => sum + Number(feature.yearlyPrice || 0),
    0,
  );

  useEffect(() => {
    if (!indocia_UPI_ID || total <= 0 || !selected.length) {
      setUpiQrCode("");
      return;
    }

    let cancelled = false;

    async function generateUpiQr() {
      try {
        const upiUrl =
          `upi://pay?pa=${encodeURIComponent(indocia_UPI_ID)}` +
          `&pn=${encodeURIComponent(indocia_UPI_NAME || "Indocia")}` +
          `&am=${encodeURIComponent(total)}` +
          `&cu=INR`;

        const qr = await QRCode.toDataURL(upiUrl, {
          width: 300,
          margin: 2,
          errorCorrectionLevel: "H",
        });

        if (!cancelled) setUpiQrCode(qr);
      } catch (error) {
        console.error("UPI QR generation failed:", error);
      }
    }

    generateUpiQr();

    return () => {
      cancelled = true;
    };
  }, [indocia_UPI_ID, indocia_UPI_NAME, total, selected.length]);

  /*
   * Prerequisites, read from the same catalog the server enforces
   * (lib/modules.js `requires`, mirrored in lib/features.js
   * getMissingPrerequisites). Two directions:
   *
   *   adding    a feature whose prerequisite is neither active nor in
   *             the cart yet — refused with a message naming it;
   *   removing  a prerequisite that something in the cart needs —
   *             refused, so the cart can't be left self-contradictory.
   *
   * Both are UX only. lib/features.js is the real gate, on activation and
   * on request submission; this just stops the owner building a cart that
   * is guaranteed to bounce.
   */
  function prerequisiteFor(key) {
    return FEATURES[key]?.requires || null;
  }

  function toggleSelect(key) {
    setFormError("");

    const required = prerequisiteFor(key);

    const isInCart = selected.includes(key);

    if (!isInCart && required) {
      const satisfied =
        selected.includes(required) || byKey[required]?.state === "active";

      if (!satisfied) {
        toast.error(
          `${byKey[key]?.label || key} needs ${
            FEATURES[required]?.label || required
          } first — add it to continue.`,
        );

        return;
      }
    }

    if (isInCart) {
      const dependent = selected.find(
        (item) => item !== key && prerequisiteFor(item) === key,
      );

      if (dependent) {
        toast.error(
          `${FEATURES[dependent]?.label || dependent} needs ${
            FEATURES[key]?.label || key
          } — remove it first.`,
        );

        return;
      }
    }

    setSelected((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  function handlePaymentScreenshot(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setFormError("Please upload a payment screenshot image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormError("Payment evidence must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setPaymentScreenshot(String(reader.result || ""));
      setPaymentScreenshotName(file.name);
      setFormError("");
    };

    reader.onerror = () => {
      setFormError("Unable to read the payment screenshot.");
    };

    reader.readAsDataURL(file);
  }

  /* =====================================================
     SUBMIT PAYMENT

     Requesting does not activate. The features switch on when the
     platform confirms the payment, so the success copy says "waiting"
     rather than "done" — a tenant who reads "activated" here and then
     finds an empty sidebar has been told something untrue.
     ===================================================== */

  async function submitRequest() {
    if (!selected.length) {
      setFormError("Choose at least one feature.");
      return;
    }

    if (!upiTransactionId.trim() && !paymentScreenshot) {
      setFormError("Add a UPI transaction ID or upload payment evidence.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/subscription", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "request-feature",
          featureKeys: selected,
          upiTransactionId: upiTransactionId.trim(),
          paymentScreenshot,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Could not submit payment");

      toast.success(
        `Payment submitted for ${selected.length} feature${selected.length === 1 ? "" : "s"} — waiting for confirmation`,
      );

      setSelected([]);
      setUpiTransactionId("");
      setPaymentScreenshot("");
      setPaymentScreenshotName("");

      load();
    } catch (error) {
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function deactivate(feature) {
    if (
      !confirm(
        `Turn off ${feature.label}? Your data is kept safe and you can pay to bring it back anytime.`,
      )
    ) {
      return;
    }

    setBusyKey(feature.key);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/subscription", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "deactivate-feature",
          featureKey: feature.key,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(`${feature.label} turned off`);

      setManageKey("");

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  }

  const activeCount = features.filter((f) => f.state === "active").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-orange-500" />
          <h1 className="text-2xl font-bold">Features</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Add-on modules you pay for on top of your plan — Customer Login,
          Wallet, Membership, Inventory, Multi-Outlet and more. Pay once for
          the year and they appear in your menu as soon as we confirm the
          payment. Turn things off anytime; your data is always kept. Your
          base plan (Free/Starter/Business) is managed separately under{" "}
          <Link
            href="/business/subscription"
            className="font-medium text-orange-600 underline underline-offset-2"
          >
            Subscription
          </Link>
          .
        </p>
        {activeCount > 0 && (
          <p className="mt-2 text-xs font-medium text-muted-foreground">
            {activeCount} feature{activeCount === 1 ? "" : "s"} active
          </p>
        )}
      </div>

      {/* Awaiting approval banner */}
      {pendingRequest && (
        <Card className="mb-4 border-amber-300 bg-amber-50/60 p-4">
          <div className="flex items-start gap-3">
            <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-amber-900">
                Payment waiting for confirmation
              </p>

              <p className="mt-0.5 text-xs text-amber-800">
                {inr(pendingRequest.amount)} for{" "}
                {pendingRequest.featureLabels?.length ||
                  pendingRequest.featureKeys?.length}{" "}
                feature
                {(pendingRequest.featureLabels?.length ||
                  pendingRequest.featureKeys?.length) === 1
                  ? ""
                  : "s"}{" "}
                submitted {formatDate(pendingRequest.submittedAt)}. Nothing is
                lost — we just need to verify the transfer before switching
                things on.
              </p>

              {pendingRequest.upiTransactionId && (
                <p className="mt-1 text-[11px] text-amber-700">
                  UTR:{" "}
                  <span className="font-mono">
                    {pendingRequest.upiTransactionId}
                  </span>
                </p>
              )}
            </div>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => {
              const Icon = ICONS[feature.icon] || Sparkles;

              const isActive = feature.state === "active";
              const isPending = feature.state === "pending";
              const isSelected = selected.includes(feature.key);

              const left = isActive
                ? daysLeft(feature.activation?.expiresAt)
                : null;

              return (
                <Card
                  key={feature.key}
                  className={`flex flex-col p-5 transition ${
                    isActive
                      ? "border-green-300 bg-green-50/40"
                      : isPending
                        ? "border-amber-300 bg-amber-50/30"
                        : isSelected
                          ? "border-orange-400 bg-orange-50/40"
                          : "hover:-translate-y-0.5 hover:shadow-md"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        isActive
                          ? "bg-green-100 text-green-700"
                          : isPending
                            ? "bg-amber-100 text-amber-700"
                            : "bg-orange-100 text-orange-600"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold">
                        {inr(feature.yearlyPrice)}
                      </p>
                      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                        per year
                      </p>
                    </div>
                  </div>

                  <h3 className="mt-3 flex flex-wrap items-center gap-2 font-bold">
                    {feature.label}

                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
                        <Check className="h-3 w-3" />
                        Activated
                      </span>
                    )}

                    {isPending && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        <Clock3 className="h-3 w-3" />
                        Awaiting approval
                      </span>
                    )}

                    {feature.state === "expired" && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        Expired
                      </span>
                    )}

                    {feature.state === "deactivated" && (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500">
                        Off
                      </span>
                    )}
                  </h3>

                  <p className="mt-1 flex-1 text-xs text-muted-foreground">
                    {feature.description}
                  </p>

                  {/* Manage panel */}
                  {manageKey === feature.key && feature.activation ? (
                    <div className="mt-3 space-y-1.5 rounded-xl border bg-white p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Started
                        </span>
                        <span className="font-semibold">
                          {formatDate(feature.activation.startedAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {isActive ? "Renews / expires" : "Expired"}
                        </span>
                        <span className="font-semibold">
                          {formatDate(feature.activation.expiresAt)}
                          {isActive && left !== null && left >= 0 ? (
                            <span className="ml-1 font-normal text-muted-foreground">
                              ({left}d)
                            </span>
                          ) : null}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <BadgeIndianRupee className="h-3.5 w-3.5" />
                          Last payment
                        </span>
                        <span className="font-semibold">
                          {inr(feature.activation.amount)}
                        </span>
                      </div>

                      {feature.activation.paymentRef && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">
                            Reference
                          </span>
                          <span className="max-w-[140px] truncate font-mono text-[10px]">
                            {feature.activation.paymentRef}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1.5">
                        {CONFIGURABLE[feature.key] && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            onClick={() => {
                              setManageKey("");
                              setConfigKey(feature.key);
                            }}
                          >
                            {configKey === feature.key
                              ? "Hide settings"
                              : `Manage ${CONFIGURABLE[feature.key].label.toLowerCase()}`}
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          disabled={isSelected}
                          onClick={() => {
                            toggleSelect(feature.key);
                            setManageKey("");
                          }}
                        >
                          {isSelected ? "In request" : "Renew 1 year"}
                        </Button>

                        {feature.key !== "customerLogin" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="flex-1 text-red-600 hover:bg-red-50"
                            disabled={busyKey === feature.key}
                            onClick={() => deactivate(feature)}
                          >
                            <X className="mr-1 h-3.5 w-3.5" />
                            Turn off
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setManageKey("")}
                        >
                          Close
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center gap-2">
                      {isPending ? (
                        <span className="flex-1 text-[11px] text-amber-700">
                          Payment submitted — nothing more to do
                        </span>
                      ) : isActive ? (
                        <>
                          <span className="flex-1 text-[11px] text-muted-foreground">
                            {left !== null && left >= 0
                              ? `Active · ${left} day${left === 1 ? "" : "s"} left`
                              : "Active"}
                          </span>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setManageKey(feature.key)}
                          >
                            <Settings2 className="mr-1 h-3.5 w-3.5" />
                            Manage
                          </Button>
                        </>
                      ) : feature.key === "customerLogin" ? (
                        <span className="flex-1 text-[11px] text-muted-foreground">
                          Always included
                        </span>
                      ) : (
                        <>
                          <span className="flex-1 text-[11px] text-muted-foreground">
                            {feature.state === "expired" ||
                            feature.state === "deactivated"
                              ? "Pay to bring it back — your data is intact"
                              : "Add to your next payment"}
                          </span>

                          <Button
                            size="sm"
                            variant={isSelected ? "outline" : "default"}
                            className={
                              isSelected
                                ? ""
                                : "bg-gradient-to-r from-orange-500 to-rose-500"
                            }
                            onClick={() => toggleSelect(feature.key)}
                          >
                            {isSelected ? (
                              <>
                                <Check className="mr-1 h-3.5 w-3.5" />
                                Added
                              </>
                            ) : feature.state === "expired" ||
                              feature.state === "deactivated" ? (
                              "Re-activate"
                            ) : (
                              "Add"
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {/* =====================================================
              FEATURE CONFIG PANEL

              Customer Wallet and Membership depend on their feature being
              active, so their setup is opened from here rather than from a
              separate page. Gated on `active` as well as on configKey: the
              panel must never sit visible under a feature the tenant hasn't
              paid for.
          ===================================================== */}

          {configKey &&
            CONFIGURABLE[configKey] &&
            byKey[configKey]?.state === "active" && (
              <Card className="mt-6 p-5">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold">
                      {CONFIGURABLE[configKey].label}
                    </h2>

                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {byKey[configKey]?.description}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfigKey("")}
                  >
                    Close
                  </Button>
                </div>

                {(() => {
                  const Panel = CONFIGURABLE[configKey].Component;

                  return <Panel embedded />;
                })()}
              </Card>
            )}

          {/* =====================================================
              PAYMENT PANEL
          ===================================================== */}

          {selected.length > 0 && (
            <Card className="mt-6 border-orange-300 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold">
                    Pay for {selected.length} feature
                    {selected.length === 1 ? "" : "s"}
                  </h2>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    One payment covers everything below.
                  </p>
                </div>

                <p className="text-2xl font-extrabold">{inr(total)}</p>
              </div>

              <ul className="mt-3 space-y-1 text-xs">
                {selectedFeatures.map((feature) => (
                  <li
                    key={feature.key}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-green-600" />
                      <span className="truncate">{feature.label}</span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold">
                        {inr(feature.yearlyPrice)}
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleSelect(feature.key)}
                        className="text-muted-foreground hover:text-red-600"
                        aria-label={`Remove ${feature.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>

              {upiQrCode && (
                <div className="mt-4 flex flex-col items-center rounded-xl border bg-white p-4">
                  <img
                    src={upiQrCode}
                    alt="UPI payment QR code"
                    className="h-48 w-48"
                  />

                  <p className="mt-2 text-sm font-medium">
                    Scan to pay {inr(total)}
                  </p>
                </div>
              )}

              <div className="mt-4">
                <label className="mb-2 block text-sm font-medium">
                  UPI Transaction ID / UTR{" "}
                  <span className="text-muted-foreground">
                    (optional if screenshot is uploaded)
                  </span>
                </label>

                <input
                  type="text"
                  value={upiTransactionId}
                  onChange={(event) => {
                    setUpiTransactionId(event.target.value);
                    setFormError("");
                  }}
                  placeholder="Enter UTR / transaction ID"
                  autoComplete="off"
                  className="w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none focus:border-orange-500"
                />
              </div>

              <div className="mt-4">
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

              {formError && (
                <p className="mt-3 text-sm font-medium text-red-600">
                  {formError}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  className="bg-gradient-to-r from-orange-500 to-rose-500"
                  disabled={submitting}
                  onClick={submitRequest}
                >
                  {submitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  Submit payment for {inr(total)}
                </Button>

                <Button
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => {
                    setSelected([]);
                    setFormError("");
                  }}
                >
                  Clear selection
                </Button>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                Your features switch on once we verify the transfer — usually
                within a few hours. Renewing early stacks the new year on top,
                so you never lose days.
              </p>
            </Card>
          )}
        </>
      )}

      {/* Billing note */}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        Prices are per year. Need help with payments? Contact support.
      </p>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  Barcode,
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

import { trackBusinessEvent } from "@/lib/client-track";

import WalletPanel from "@/components/business/WalletPanel";
import MembershipPanel from "@/components/business/MembershipPanel";
import CouponPanel from "@/components/business/CouponPanel";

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
  Barcode,
  Building2,
  Gift,
};

/*
 * Features that own configuration, not just an on/off switch.
 *
 * Customer Wallet, Membership and Referral Rewards are dependent on the
 * customer feature set, so their setup lives here beside the activation that
 * unlocks them - the Manage panel on the feature card opens the matching panel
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
  coupons: {
    label: "Referral Rewards",
    Component: CouponPanel,
  },
};

const inr = (n) =>
  Number(n || 0) > 0 ? `₹${Number(n).toLocaleString("en-IN")}` : "Free";

function formatDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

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

  /*
   * Coupon code for this payment - same platform codes the plan
   * checkout accepts. Optional: the panel works exactly as before when
   * it is left blank. The discount shown here is the server's price for
   * THIS cart (`validate-coupon` re-reads the catalog); submitting
   * sends the code again and the API re-prices it before writing the
   * row, so a stale display can never become a stale charge.
   */
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);

  /*
   * Load the catalog joined with this tenant's activation rows. The
   * server returns each feature's `state` (active / pending / expired /
   * deactivated / available) and its `activation` row (startedAt,
   * expiresAt, amount, paymentRef) - which is what the cards and the
   * "purchased / expires" badge render from.
   */
  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/features", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load features");

      setFeatures(Array.isArray(payload.features) ? payload.features : []);
      setPendingRequest(payload.pendingRequest || null);
    } catch (error) {
      setFeatures([]);
      setPendingRequest(null);
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /*
   * Lookup by key over the catalog the server returned - it carries the
   * per-tenant `state` and `activation` the cards render from.
   */
  const byKey = useMemo(
    () => Object.fromEntries(features.map((f) => [f.key, f])),
    [features],
  );

  const selectedFeatures = useMemo(
    () => selected.map((key) => byKey[key]).filter(Boolean),
    [selected, byKey],
  );

  /*
   * Drop the config panel if its feature stopped being active - turned off,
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
   * The total is computed from the prices the catalog sent, and the
   * server recomputes it anyway before recording anything - this number
   * is for the tenant to check, not the authority.
   */
  const total = selectedFeatures.reduce(
    (sum, feature) => sum + Number(feature.yearlyPrice || 0),
    0,
  );

  /* What the tenant owes after an applied coupon code. Display only -
     the server recomputes the same figure from the catalog. */
  const payable = coupon ? Number(coupon.amount || 0) : total;

  /*
   * A code is priced against ONE bundle, so any change to the cart
   * invalidates it - the tenant re-applies and sees the new figure
   * rather than carrying a discount priced for the old selection.
   */
  useEffect(() => {
    setCoupon(null);
  }, [selected]);

  useEffect(() => {
    if (!indocia_UPI_ID || payable <= 0 || !selected.length) {
      setUpiQrCode("");
      return;
    }

    let cancelled = false;

    async function generateUpiQr() {
      try {
        const upiUrl =
          `upi://pay?pa=${encodeURIComponent(indocia_UPI_ID)}` +
          `&pn=${encodeURIComponent(indocia_UPI_NAME || "Indocia")}` +
          `&am=${encodeURIComponent(payable)}` +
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
  }, [indocia_UPI_ID, indocia_UPI_NAME, payable, selected.length]);

  /* =====================================================
     COUPON CODE

     Priced server-side against the cart as it stands now, exactly
     like the plan checkout does against a plan.
  ===================================================== */

  async function applyCouponCode() {
    const code = couponCode.trim();

    if (!code) {
      setCoupon(null);
      return;
    }

    if (!selected.length) {
      setFormError("Choose at least one feature before applying a code.");
      return;
    }

    setCouponLoading(true);
    setFormError("");

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/features?action=validate-coupon&code=${encodeURIComponent(code)}&featureKeys=${encodeURIComponent(selected.join(","))}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Invalid coupon code.");

      setCoupon(payload.discount);
    } catch (error) {
      setCoupon(null);
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setCouponLoading(false);
    }
  }

  /*
   * Prerequisites, read from the same catalog the server enforces
   * (lib/modules.js `requires`, mirrored in lib/features.js
   * getMissingPrerequisites). Two directions:
   *
   *   adding    a feature whose prerequisite is neither active nor in
   *             the cart yet - refused with a message naming it;
   *   removing  a prerequisite that something in the cart needs -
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
          } first - add it to continue.`,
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
          } - remove it first.`,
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
     rather than "done" - a tenant who reads "activated" here and then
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

      const res = await fetch("/api/business/features", {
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
          couponCode: couponCode.trim(),
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Could not submit payment");

      toast.success(
        `Payment submitted for ${selected.length} feature${selected.length === 1 ? "" : "s"} - waiting for confirmation`,
      );

      setSelected([]);
      setUpiTransactionId("");
      setPaymentScreenshot("");
      setPaymentScreenshotName("");
      setCouponCode("");
      setCoupon(null);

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

      const res = await fetch("/api/business/features", {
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

  return (
    <div className="space-y-6">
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
                lost - we just need to verify the transfer before switching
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

              {pendingRequest.couponCode && (
                <p className="mt-1 text-[11px] text-amber-700">
                  Coupon{" "}
                  <span className="font-mono">{pendingRequest.couponCode}</span>
                  {Number(pendingRequest.discountAmount) > 0
                    ? ` - ${inr(pendingRequest.discountAmount)} off`
                    : ""}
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

              /*
               * `state` comes from the server: active / pending / expired /
               * deactivated / available. `activation` is the underlying row
               * (startedAt, expiresAt, amount, paymentRef) when one exists.
               */
              const isActive = feature.state === "active";
              const isPending = feature.state === "pending";
              const isSelected = selected.includes(feature.key);

              /*
               * A feature the platform prices at zero is free - and free is
               * lifetime, not a year: there is nothing to renew and no expiry
               * to count down. A paid feature counts down from its activation
               * row's expiry.
               */
              const isFree = Number(feature.yearlyPrice || 0) <= 0;

              const left =
                isActive && feature.activation
                  ? daysLeft(feature.activation.expiresAt)
                  : null;

              /*
               * The "purchased" line under the description: for an active
               * feature it names when it was activated and when it expires
               * (or "Lifetime" when free); for one awaiting approval it says
               * so rather than offering a button that would be a no-op.
               */
              const renderActivationBadge = () => {
                if (isActive) {
                  const started = feature.activation?.startedAt
                    ? formatDate(feature.activation.startedAt)
                    : null;

                  const expiry = isFree
                    ? "Lifetime"
                    : feature.activation?.expiresAt
                      ? formatDate(feature.activation.expiresAt)
                      : null;

                  return (
                    <p className="mt-2 text-[11px] font-medium text-green-700">
                      Activated{started ? ` ${started}` : ""}
                      {expiry ? ` · expires ${expiry}` : ""}
                    </p>
                  );
                }

                if (isPending) {
                  return (
                    <p className="mt-2 text-[11px] font-medium text-amber-700">
                      Payment submitted · awaiting approval
                    </p>
                  );
                }

                /*
                 * A lapsed row keeps its dates, so an expired feature can
                 * still say when it ran out - that is the prompt to renew.
                 */
                if (
                  feature.state === "expired" &&
                  feature.activation?.expiresAt
                ) {
                  return (
                    <p className="mt-2 text-[11px] font-medium text-amber-700">
                      Expired {formatDate(feature.activation.expiresAt)}
                    </p>
                  );
                }

                return null;
              };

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
                      {isFree ? (
                        <p className="text-base font-extrabold leading-snug">
                          Lifetime free
                        </p>
                      ) : (
                        <>
                          <p className="text-lg font-extrabold">
                            {inr(feature.yearlyPrice)}
                          </p>
                          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            per year
                          </p>
                        </>
                      )}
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
                  {renderActivationBadge()}

                  {/* Manage panel */}
                  {manageKey === feature.key && isActive ? (
                    <div className="mt-3 space-y-1.5 rounded-xl border bg-white p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Started
                        </span>
                        <span className="font-semibold">
                          {formatDate(feature.activation?.startedAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {isFree ? "Validity" : "Renews / expires"}
                        </span>
                        <span className="font-semibold">
                          {isFree ? (
                            "Lifetime · never expires"
                          ) : (
                            <>
                              {formatDate(feature.activation?.expiresAt)}
                              {left !== null && left >= 0 ? (
                                <span className="ml-1 font-normal text-muted-foreground">
                                  ({left}d)
                                </span>
                              ) : null}
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <BadgeIndianRupee className="h-3.5 w-3.5" />
                          Last payment
                        </span>
                        <span className="font-semibold">
                          {feature.activation
                            ? inr(feature.activation.amount)
                            : inr(feature.yearlyPrice)}
                        </span>
                      </div>

                      {feature.activation?.paymentRef && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">
                            Reference
                          </span>
                          <span className="max-w-[140px] truncate font-mono text-[10px]">
                            {feature.activation?.paymentRef}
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

                        {!isFree && (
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
                        )}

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
                          Payment submitted - nothing more to do
                        </span>
                      ) : isActive ? (
                        <>
                          <span className="flex-1 text-[11px] text-muted-foreground">
                            {isFree
                              ? "Lifetime free - nothing to renew"
                              : left !== null && left >= 0
                                ? `Active · ${left} day${left === 1 ? "" : "s"} left`
                                : "Active"}
                          </span>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              trackBusinessEvent("feature_manage_open", "/business/features");

                              setManageKey(feature.key);
                            }}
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
                              ? "Pay to bring it back - your data is intact"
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

                <p className="text-right">
                  {coupon ? (
                    <>
                      <span className="mr-2 text-sm font-medium text-muted-foreground line-through">
                        {inr(total)}
                      </span>
                      <span className="text-2xl font-extrabold">
                        {inr(payable)}
                      </span>
                    </>
                  ) : (
                    <span className="text-2xl font-extrabold">{inr(total)}</span>
                  )}
                </p>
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

              {/* Coupon code - optional, priced against this cart. */}
              <div className="mt-4">
                <label
                  htmlFor="feature-coupon-code"
                  className="mb-2 block text-sm font-medium"
                >
                  Coupon code{" "}
                  <span className="text-muted-foreground">(optional)</span>
                </label>

                <div className="flex gap-2">
                  <input
                    id="feature-coupon-code"
                    type="text"
                    value={couponCode}
                    onChange={(event) => {
                      setCouponCode(event.target.value.toUpperCase());
                      setCoupon(null);
                      setFormError("");
                    }}
                    placeholder="Enter code"
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-xl border bg-background px-4 py-3 text-sm uppercase outline-none focus:border-orange-500"
                  />

                  <Button
                    type="button"
                    variant="outline"
                    disabled={couponLoading || !couponCode.trim()}
                    onClick={applyCouponCode}
                  >
                    {couponLoading ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Gift className="mr-1.5 h-4 w-4" />
                    )}
                    {couponLoading ? "Checking..." : "Apply"}
                  </Button>
                </div>

                {coupon && (
                  <p className="mt-2 text-sm font-medium text-green-600">
                    {coupon.code} applied - {inr(coupon.discountAmount)} off.
                    Pay {inr(coupon.amount)}.
                  </p>
                )}
              </div>

              {upiQrCode && (
                <div className="mt-4 flex flex-col items-center rounded-xl border bg-white p-4">
                  <img
                    src={upiQrCode}
                    alt="UPI payment QR code"
                    className="h-48 w-48"
                  />

                  <p className="mt-2 text-sm font-medium">
                    Scan to pay {inr(payable)}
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
                  Submit payment for {inr(payable)}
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
                Your features switch on once we verify the transfer - usually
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

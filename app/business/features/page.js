"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
  ClipboardCheck,
  Boxes,
  Building2,
  Check,
  Settings2,
  CalendarClock,
  BadgeIndianRupee,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const ICONS = {
  UserRound,
  Contact,
  Wallet,
  Crown,
  ReceiptText,
  Armchair,
  Users,
  ClipboardCheck,
  Boxes,
  Building2,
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
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [manageKey, setManageKey] = useState("");

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/subscription?action=features", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setFeatures(payload.features || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function activate(feature) {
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
          action: "activate-feature",
          featureKey: feature.key,
          paymentType: "manual",
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Activation failed");

      toast.success(`${feature.label} activated — added to your menu`);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  }

  async function renew(feature) {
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
          action: "activate-feature",
          featureKey: feature.key,
          paymentType: "manual",
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Renewal failed");

      toast.success(`${feature.label} renewed for another year`);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyKey("");
    }
  }

  async function deactivate(feature) {
    if (
      !confirm(
        `Turn off ${feature.label}? Your data is kept safe and the feature can be re-activated anytime.`,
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
          Activate only what you need — each feature bills yearly and appears
          in your menu the moment it's on. Turn things off anytime; your data
          is always kept.
        </p>
        {activeCount > 0 && (
          <p className="mt-2 text-xs font-medium text-muted-foreground">
            {activeCount} feature{activeCount === 1 ? "" : "s"} active
          </p>
        )}
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = ICONS[feature.icon] || Sparkles;

            const isActive = feature.state === "active";

            const left = isActive ? daysLeft(feature.activation?.expiresAt) : null;

            return (
              <Card
                key={feature.key}
                className={`flex flex-col p-5 transition ${
                  isActive
                    ? "border-green-300 bg-green-50/40"
                    : "hover:-translate-y-0.5 hover:shadow-md"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      isActive
                        ? "bg-green-100 text-green-700"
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

                <h3 className="mt-3 flex items-center gap-2 font-bold">
                  {feature.label}

                  {isActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-700">
                      <Check className="h-3 w-3" />
                      Activated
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
                        {inr(feature.activation.amount)} ·{" "}
                        {feature.activation.paymentType || "manual"}
                      </span>
                    </div>
                    {feature.activation.paymentRef && (
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Reference</span>
                        <span className="max-w-[140px] truncate font-mono text-[10px]">
                          {feature.activation.paymentRef}
                        </span>
                      </div>
                    )}
                    <div className="flex gap-2 pt-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        disabled={busyKey === feature.key}
                        onClick={() => renew(feature)}
                      >
                        {busyKey === feature.key ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Renew 1 year"
                        )}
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
                    {isActive ? (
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
                    ) : (
                      <>
                        <span className="flex-1 text-[11px] text-muted-foreground">
                          {feature.state === "expired"
                            ? "Renew to bring it back — your data is intact"
                            : "Adds to your sidebar instantly"}
                        </span>
                        <Button
                          size="sm"
                          className="bg-gradient-to-r from-orange-500 to-rose-500"
                          disabled={busyKey === feature.key}
                          onClick={() => activate(feature)}
                        >
                          {busyKey === feature.key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : feature.state === "expired" ||
                            feature.state === "deactivated" ? (
                            "Re-activate"
                          ) : (
                            "Activate"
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
      )}

      {/* Billing note */}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        Prices are per year. Renewing before expiry stacks the new year on top
        — you never lose days. Need help with payments? Contact support.
      </p>
    </div>
  );
}

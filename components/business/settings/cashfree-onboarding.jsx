"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import StatusBadge from "@/components/common/status-badge";
import FormField from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiJson } from "@/lib/pos/api";

const ENDPOINT = "/api/business/payments/cashfree-onboarding";

/* What Cashfree's hosted sign-up asks for. Shown so owners have it to hand. */
const CHECKLIST = [
  "Business PAN (or your personal PAN for an individual or proprietorship)",
  "Bank account number and IFSC, where payments will be settled",
  "GSTIN, if your business is GST-registered",
  "Business address and the name of the authorised person",
  "Aadhaar of the authorised person",
  "A recent bank statement",
  "Company registration number (CIN) if you are a company",
  "Your website's terms, privacy and refund policy pages, if Cashfree asks for them",
];

const COPY = {
  not_started: {
    tone: "neutral",
    badge: "No account yet",
    text: "No Cashfree account? Create one here. Payments go to your own account, not Indocia's.",
    action: "Confirm and continue to Cashfree",
  },
  pending: {
    tone: "info",
    badge: "Sign-up in progress",
    text: "Finish your business details and KYC with Cashfree.",
    action: "Continue sign-up",
  },
  submitted: {
    tone: "warning",
    badge: "Under review",
    text: "Cashfree is reviewing your details. This can take a few days. Check back here.",
    action: "Open sign-up again",
  },
  active: {
    tone: "success",
    badge: "Account approved",
    text: "Your Cashfree account is approved. Copy the App ID and Secret key from your Cashfree dashboard (Developers → API Keys) and paste them below.",
  },
  rejected: {
    tone: "danger",
    badge: "Not approved",
    text: "Cashfree could not approve this account. Contact Cashfree support for the reason.",
  },
  suspended: {
    tone: "danger",
    badge: "Suspended",
    text: "Cashfree has suspended this account. Contact Cashfree support.",
  },
};

/*
 * Sign-up for a Cashfree account through Indocia. Self-contained: it only
 * talks to the onboarding endpoint and never handles payment keys.
 */
export function CashfreeOnboarding() {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(null);

  const load = useCallback(() => {
    apiJson(ENDPOINT)
      .then((data) => {
        setInfo(data);
        /* Keep what the owner has typed; only fill the form the first time. */
        if (data.suggested) setDetails((prev) => prev || data.suggested);
      })
      .catch(() => setInfo({ available: false }));
  }, []);

  useEffect(load, [load]);

  async function start() {
    setBusy(true);

    try {
      const data = await apiJson(ENDPOINT, {
        method: "POST",
        body: JSON.stringify(info.state === "not_started" ? details : {}),
      });

      window.open(data.link, "_blank", "noopener,noreferrer");
      setInfo((prev) => ({ ...prev, state: data.state }));
    } catch (e) {
      toast.error(e.message || "Could not start Cashfree sign-up");
    } finally {
      setBusy(false);
    }
  }

  if (!info) return null;

  if (!info.available) {
    return (
      <p className="text-xs text-muted-foreground">
        New to Cashfree? Create an account at cashfree.com first, then come back here.
      </p>
    );
  }

  const copy = COPY[info.state] || COPY.not_started;
  const reviewing = info.state === "not_started" && details;
  const setField = (key) => (e) => setDetails((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold">Cashfree account</span>
        <StatusBadge tone={copy.tone}>{copy.badge}</StatusBadge>
      </div>

      <p className="text-xs text-muted-foreground">{copy.text}</p>

      {["not_started", "pending"].includes(info.state) && (
        <div className="text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Keep these ready</p>

          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {CHECKLIST.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          <p className="mt-1">
            You enter these directly on Cashfree&apos;s secure page. Indocia
            never sees your documents or bank details.
          </p>
        </div>
      )}

      {info.detail && (
        <p className="text-[11px] text-muted-foreground">Cashfree says: {info.detail}</p>
      )}

      {info.refreshError && (
        <p className="text-[11px] text-danger">Could not refresh: {info.refreshError}</p>
      )}

      {reviewing && (
        <div className="space-y-3 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            Check these details. They are sent to Cashfree to create your
            account, and you can change any of them.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Business name" htmlFor="cf-biz-name">
              <Input id="cf-biz-name" value={details.name} onChange={setField("name")} />
            </FormField>

            <FormField label="Email" htmlFor="cf-biz-email">
              <Input id="cf-biz-email" type="email" value={details.email} onChange={setField("email")} />
            </FormField>

            <FormField label="Phone (10 digits)" htmlFor="cf-biz-phone">
              <Input
                id="cf-biz-phone"
                inputMode="numeric"
                maxLength={10}
                value={details.phone}
                onChange={(e) =>
                  setDetails((prev) => ({ ...prev, phone: e.target.value.replace(/\D/g, "") }))
                }
              />
            </FormField>

            <FormField label="Website" htmlFor="cf-biz-site" hint="A live https address">
              <Input id="cf-biz-site" value={details.siteUrl} onChange={setField("siteUrl")} />
            </FormField>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {copy.action && (
          <Button size="sm" disabled={busy} onClick={start}>
            {busy ? "Opening…" : copy.action}
          </Button>
        )}

        {info.state !== "not_started" && info.state !== "active" && (
          <Button size="sm" variant="outline" onClick={load}>
            Refresh status
          </Button>
        )}
      </div>
    </div>
  );
}

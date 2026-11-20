"use client";

import { useEffect, useState } from "react";
import { Megaphone, Sparkles, TrendingUp, Users, X } from "lucide-react";

/*
 * The "refer & earn" highlight.
 *
 * Every number here comes from the admin's commission plan
 * (`partner_commission_settings`) over /api/partner/me or the dashboard, so
 * the portal never advertises a rate the payout engine would not honour.
 * The rate set the numbers were rendered from is remembered per account as
 * `version`, which is how the dashboard knows to re-open the popup when an
 * admin changes the plan mid-session.
 */

export const DEFAULT_PARTNER_RATES = {
  direct: 40,
  agent: 40,
  teamOwner: 30,
  manager: 0,
  holdDays: 7,
  payoutMinimum: 100,
};

const SEEN_KEY_PREFIX = "indocia-partner-plan";

/** The whole-percent labels an account should be told about, in its words. */
export function commissionHighlights(accountType, rates) {
  const plan = { ...DEFAULT_PARTNER_RATES, ...(rates || {}) };

  const teamOwnerShare = plan.teamOwner + plan.manager;

  if (accountType === "agent") {
    return [
      {
        key: "own",
        label: "On your own referrals",
        rate: plan.agent,
        hint: "Every merchant that signs up with your referral code.",
      },
    ];
  }

  if (accountType === "manager") {
    const highlights = [
      {
        key: "own",
        label: "On your own referrals",
        rate: plan.direct,
        hint: "Merchants you bring in with your own code.",
      },
    ];

    if (teamOwnerShare > 0) {
      highlights.push({
        key: "team",
        label: "On your team's referrals",
        rate: teamOwnerShare,
        hint: `When an agent you recruited brings in a merchant, the agent earns ${plan.agent}% and you get this share.`,
      });
    }

    return highlights;
  }

  const highlights = [
    {
      key: "own",
      label: "On your direct referrals",
      rate: plan.direct,
      hint: "Merchants who sign up with your own referral code.",
    },
  ];

  if (teamOwnerShare > 0) {
    highlights.push({
      key: "team",
      label: "On your team's referrals",
      rate: teamOwnerShare,
      hint: `When your agents bring in a merchant, they earn ${plan.agent}% and you get this share - no selling needed.`,
    });
  }

  return highlights;
}

export function planTitle(accountType) {
  if (accountType === "agent") return "Refer & earn";
  if (accountType === "manager") return "Refer & earn";
  return "Refer & earn with your team";
}

function Highlight({ item }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="text-2xl font-black text-emerald-600 sm:text-3xl">{item.rate}%</div>
      <div className="mt-1 text-sm font-semibold text-slate-800">{item.label}</div>
      <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
    </div>
  );
}

/**
 * The rounded highlight card. `variant="compact"` is the inline banner the
 * dashboard shows; `variant="card"` is the grid version inside the modal.
 */
export function CommissionPlanCard({ accountType, rates, onMore, className = "" }) {
  const plan = { ...DEFAULT_PARTNER_RATES, ...(rates || {}) };
  const highlights = commissionHighlights(accountType, plan);

  const ownRate = accountType === "agent" ? plan.agent : plan.direct;

  const teamLine =
    accountType === "manager"
      ? `${highlights[1]?.rate}% when the agents you recruited refer`
      : `${highlights[1]?.rate}% when your team refers`;

  const headline =
    accountType === "agent"
      ? `Earn ${ownRate}% commission on every merchant you refer`
      : highlights.length > 1
        ? `Earn ${ownRate}% on your own referrals and ${teamLine}`
        : `Earn ${ownRate}% commission on every merchant you refer`;

  return (
    <div
      className={`rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 sm:p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
          <Megaphone className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            {planTitle(accountType)}
          </div>

          <div className="mt-1 font-semibold text-slate-900">{headline}</div>

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            {highlights.map((item) => (
              <span key={item.key}>
                <span className="font-bold text-emerald-700">{item.rate}%</span> {item.label.toLowerCase()}
              </span>
            ))}
            {plan.holdDays > 0 ? (
              <span className="text-slate-400">
                Payable {plan.holdDays} day{plan.holdDays === 1 ? "" : "s"} after payment
              </span>
            ) : null}
          </div>
        </div>

        {onMore ? (
          <button
            type="button"
            onClick={onMore}
            className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
          >
            How it works
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* =========================================================
   POPUP
======================================================== */

export function CommissionPlanPopup({ open, accountType, rates, onClose }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const plan = { ...DEFAULT_PARTNER_RATES, ...(rates || {}) };
  const highlights = commissionHighlights(accountType, plan);

  /* One worked example so the percentages feel like money. */
  const example = 1000;

  const ownRate = accountType === "agent" ? plan.agent : plan.direct;

  const teamHighlight = highlights.find((item) => item.key === "team");

  const exampleLines = [
    {
      key: "own",
      label:
        accountType === "agent"
          ? "You bring in a merchant"
          : "A merchant signs up with your code",
      who: `You (${ownRate}%)`,
      rate: ownRate,
    },
  ];

  if (teamHighlight) {
    exampleLines.push({
      key: "agent",
      label:
        accountType === "manager"
          ? "An agent you recruited brings in a merchant"
          : "One of your agents brings in a merchant",
      who: `Agent (${plan.agent}%)`,
      rate: plan.agent,
    });

    exampleLines.push({
      key: "team",
      label: "What you still earn on that same payment",
      who: `You (${teamHighlight.rate}%)`,
      rate: teamHighlight.rate,
    });
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-900/60" onClick={onClose} />

      <div className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Sparkles className="h-4 w-4" />
            </span>

            <div>
              <div className="text-lg font-black text-slate-900">
                {planTitle(accountType)}
              </div>

              <div className="text-xs text-slate-500">
                Your commission plan on Indocia
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {highlights.map((item) => (
            <Highlight key={item.key} item={item} />
          ))}
        </div>

        {/* EXAMPLE ON A ₹1,000 PAYMENT */}

        <div className="mt-4 rounded-xl bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            What that looks like on a ₹{example.toLocaleString("en-IN")} payment
          </div>

          <div className="mt-3 space-y-2">
            {exampleLines.map((line) => (
              <div key={line.key} className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="truncate text-slate-700">{line.label}</div>
                  <div className="text-xs text-slate-400">{line.who}</div>
                </div>

                <div className="shrink-0 font-bold text-emerald-700">
                  ₹{Math.round((example * line.rate) / 100).toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RULES */}

        <div className="mt-4 space-y-2 text-xs text-slate-500">
          {accountType !== "agent" ? (
            <div className="flex items-start gap-2">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                {accountType === "manager"
                  ? "Every agent you add from the Team page gets their own referral code - you keep earning on everything they bring in."
                  : "Add agents to your team from the Team page. Their referral code is their own - you keep earning on everything they bring in."}
              </span>
            </div>
          ) : null}

          <div>
            Commission is earned on{" "}
            {plan.commissionOnSubscriptions && plan.commissionOnFeatures
              ? "subscription and module"
              : plan.commissionOnSubscriptions
                ? "subscription"
                : plan.commissionOnFeatures
                  ? "module"
                  : "eligible"}{" "}
            payments, paid out via UPI or bank transfer once they qualify.
          </div>

          {plan.holdDays > 0 ? (
            <div>
              A commission becomes payable {plan.holdDays} day
              {plan.holdDays === 1 ? "" : "s"} after the payment (so refunds can be handled first).
            </div>
          ) : null}

          {plan.payoutMinimum > 0 ? (
            <div>Payouts are settled once your available balance reaches ₹{plan.payoutMinimum}.</div>
          ) : null}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   "SEEN ONCE PER LOGIN" BOOKKEEPING
======================================================== */

/** A stable fingerprint of the plan, so a rate change re-shows the popup. */
export function ratesVersion(rates) {
  const plan = { ...DEFAULT_PARTNER_RATES, ...(rates || {}) };

  return [
    plan.direct,
    plan.agent,
    plan.teamOwner,
    plan.manager,
    plan.holdDays,
  ].join("-");
}

/* A single session-wide key, not one per account: it is the sign-in itself
 * that re-arms the popup, and clearing it on sign-out must not depend on
 * knowing which account signs in next. */
function storageKey() {
  return SEEN_KEY_PREFIX;
}

/**
 * Should the popup open by itself? Once per sign-in, and again whenever the
 * admin changes the plan. The remembered value is cleared on sign-out, so
 * the next login shows the popup afresh.
 */
export function shouldAutoShow(rates) {
  if (typeof window === "undefined") return false;

  try {
    return window.localStorage.getItem(storageKey()) !== ratesVersion(rates);
  } catch {
    return true;
  }
}

export function markAutoShown(rates) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(storageKey(), ratesVersion(rates));
  } catch {
    /* storage unavailable - the popup simply shows again next time */
  }
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Check, Users, Share2, Wallet, Clock, Store } from "lucide-react";

import { partnerApi, getStoredPartner } from "@/components/partner/partnerApi";
import { getTenantUrl, openAppRoute } from "@/lib/business/navigation";
import {
  CommissionPlanCard,
  CommissionPlanPopup,
  markAutoShown,
  shouldAutoShow,
} from "@/components/partner/commission-plan";

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <div className="h-auto w-full rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex min-w-0 items-center gap-2 text-neutral-700">
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wide sm:text-xs">
          {label}
        </span>
      </div>

      <div className="mt-1 min-w-0 break-words text-[10px] font-medium text-foreground sm:text-[11px]">
        {value}
      </div>

      {hint ? (
        <div className="mt-0.5 truncate text-[9px] text-slate-400">{hint}</div>
      ) : null}
    </div>
  );
}

export default function PartnerDashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  /* The "refer & earn" highlight: shown once per sign-in (and again when the
   * admin changes the plan), reopenable from the card. */
  const [planPopupOpen, setPlanPopupOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await partnerApi("dashboard"));
    } catch (err) {
      setError(err?.message || "Unable to load your dashboard.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const account = data?.account || getStoredPartner();

  const rates = data?.rates;
  const accountType = account?.accountType || getStoredPartner()?.accountType;

  useEffect(() => {
    if (!data?.rates) return;

    if (shouldAutoShow(data.rates)) {
      setPlanPopupOpen(true);
      markAutoShown(data.rates);
    }
  }, [data?.rates]);

  const referralLink =
    typeof window !== "undefined" && account?.referralCode
      ? `${window.location.origin}/signup?ref=${account.referralCode}`
      : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  if (error) {
    return <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>;
  }

  if (!data) {
    return <div className="text-sm text-slate-500">Loading…</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Dashboard</h1>

        <p className="text-sm text-slate-500">
          Your referral performance and earnings at a glance.
        </p>
      </div>

      {/* SAME PHONE, TWO IDENTITIES */}

      {data.linkedTenant ? (
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <Store className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />

          <div className="min-w-0 text-sm">
            <div className="font-semibold text-slate-800">
              You also own {data.linkedTenant.name}
            </div>

            <p className="mt-0.5 text-xs text-slate-500">
              Your store login and this partner login are separate accounts on the same phone
              number. Sign in to the store dashboard with the same number, or open the storefront
              below.
            </p>

            <button
              type="button"
              onClick={() => openAppRoute(getTenantUrl(data.linkedTenant.slug))}
              className="mt-2 inline-block text-xs font-semibold text-emerald-700 hover:underline"
            >
              Open storefront
            </button>
          </div>
        </div>
      ) : null}

      {/* REFERRAL LINK */}

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
          Your referral link & code
        </div>

        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-white px-3 py-2 text-xs text-slate-700 ring-1 ring-emerald-200 sm:text-sm">
            {referralLink}
          </code>

          <button
            onClick={copyLink}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>

        <div className="mt-2 font-mono text-sm font-bold tracking-widest text-emerald-800">
          {account?.referralCode}
        </div>

        <p className="mt-2 text-xs text-emerald-700/80">
          Share this code - every merchant that signs up with it is attributed to you.
        </p>
      </div>

      {/* COMMISSION PLAN - the "refer & earn" highlight of the plan */}

      <CommissionPlanCard
        accountType={accountType}
        rates={rates}
        onMore={() => setPlanPopupOpen(true)}
      />

      {/* STATS */}

      <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-4">
        <StatCard
          icon={Share2}
          label="Referred merchants"
          value={data.referrals.total}
          hint={`${data.referrals.converting} have paid`}
        />

        <StatCard
          icon={Wallet}
          label="Available"
          value={inr(data.earnings.available)}
          hint="Ready for the next payout"
        />

        <StatCard
          icon={Clock}
          label="Pending"
          value={inr(data.earnings.pending)}
          hint="Inside the hold window"
        />

        <StatCard
          icon={Wallet}
          label="Total earned"
          value={inr(data.earnings.earned)}
          hint={`${inr(data.earnings.paid)} paid out`}
        />
      </div>

      {/* TEAM */}

      {account?.accountType !== "agent" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-slate-700">
            <Users className="h-4 w-4" />
            <h2 className="font-semibold">Your team</h2>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-2xl font-black text-slate-900">{data.team.managers}</div>
              <div className="text-xs text-slate-500">Managers</div>
            </div>

            <div>
              <div className="text-2xl font-black text-slate-900">{data.team.agents}</div>
              <div className="text-xs text-slate-500">Agents</div>
            </div>

            <div>
              <div className="text-2xl font-black text-slate-900">{data.team.pendingApproval}</div>
              <div className="text-xs text-slate-500">Pending</div>
            </div>
          </div>
        </div>
      ) : null}

      <CommissionPlanPopup
        open={planPopupOpen}
        accountType={accountType}
        rates={rates}
        onClose={() => setPlanPopupOpen(false)}
      />
    </div>
  );
}

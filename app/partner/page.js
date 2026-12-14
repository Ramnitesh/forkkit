"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Check, Users, Share2, Wallet, Clock, Store } from "lucide-react";

import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import PageHeader from "@/components/common/page-header";
import StatCard from "@/components/common/stat-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
    return <ErrorAlert>{error}</ErrorAlert>;
  }

  if (!data) {
    return <ListSkeleton />;
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Dashboard" description="Your referral performance and earnings at a glance." />

      {/* SAME PHONE, TWO IDENTITIES */}

      {data.linkedTenant ? (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
          <Store className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />

          <div className="min-w-0 text-sm">
            <div className="font-semibold text-foreground">
              You also own {data.linkedTenant.name}
            </div>

            <p className="mt-0.5 text-xs text-muted-foreground">
              Your store login and this partner login are separate accounts on the same phone
              number. Sign in to the store dashboard with the same number, or open the storefront
              below.
            </p>

            <Button
              type="button"
              variant="link"
              size="sm"
              className="mt-1 h-auto p-0"
              onClick={() => openAppRoute(getTenantUrl(data.linkedTenant.slug))}
            >
              Open storefront
            </Button>
          </div>
        </div>
      ) : null}

      {/* REFERRAL LINK */}

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
          Your referral link & code
        </div>

        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-card px-3 py-2 text-xs text-foreground ring-1 ring-emerald-200 sm:text-sm">
            {referralLink}
          </code>

          <Button type="button" onClick={copyLink}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          large
          icon={Share2}
          label="Referred merchants"
          value={data.referrals.total}
          hint={`${data.referrals.converting} have paid`}
        />

        <StatCard
          large
          icon={Wallet}
          label="Available"
          value={inr(data.earnings.available)}
          hint="Ready for the next payout"
        />

        <StatCard
          large
          icon={Clock}
          label="Pending"
          value={inr(data.earnings.pending)}
          hint="Inside the hold window"
        />

        <StatCard
          large
          icon={Wallet}
          label="Total earned"
          value={inr(data.earnings.earned)}
          hint={`${inr(data.earnings.paid)} paid out`}
        />
      </div>

      {/* TEAM */}

      {account?.accountType !== "agent" ? (
        <Card className="p-4 shadow-none sm:p-5">
          <div className="flex items-center gap-2 text-foreground">
            <Users className="h-4 w-4" />
            <h2 className="font-semibold">Your team</h2>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-2xl font-black text-foreground">{data.team.managers}</div>
              <div className="text-xs text-muted-foreground">Managers</div>
            </div>

            <div>
              <div className="text-2xl font-black text-foreground">{data.team.agents}</div>
              <div className="text-xs text-muted-foreground">Agents</div>
            </div>

            <div>
              <div className="text-2xl font-black text-foreground">{data.team.pendingApproval}</div>
              <div className="text-xs text-muted-foreground">Pending</div>
            </div>
          </div>
        </Card>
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

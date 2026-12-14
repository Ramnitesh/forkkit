"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import { platformApi } from "@/components/platform/ui/platformApi";
import Modal from "@/components/platform/ui/Modal";
import { inr } from "@/components/platform/partners/pills";
import { PartnerOverviewCards } from "@/components/platform/partners/overview-cards";
import { PartnersTab } from "@/components/platform/partners/partners-tab";
import { TeamsTab } from "@/components/platform/partners/teams-tab";
import { CommissionsTab } from "@/components/platform/partners/commissions-tab";
import { PayoutsTab } from "@/components/platform/partners/payouts-tab";
import { PartnerSettingsTab } from "@/components/platform/partners/settings-tab";

const TABS = [
  { key: "partners", label: "Partners" },
  { key: "teams", label: "Teams & Referrals" },
  { key: "commissions", label: "Commissions" },
  { key: "payouts", label: "Payouts" },
  { key: "settings", label: "Settings" },
];

export default function PlatformPartnersPage() {
  const [tab, setTab] = useState("partners");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [overview, setOverview] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [commissions, setCommissions] = useState([]);
  const [commissionStatus, setCommissionStatus] = useState("all");

  const [teams, setTeams] = useState([]);
  const [teamSearch, setTeamSearch] = useState("");

  const [payouts, setPayouts] = useState([]);
  const [periodMonth, setPeriodMonth] = useState("");

  const [settings, setSettings] = useState(null);

  const [newPartner, setNewPartner] = useState({
    name: "",
    phone: "",
    email: "",
  });
  const [showNewPartner, setShowNewPartner] = useState(false);
  const [markPaidModal, setMarkPaidModal] = useState(null);
  const [markPaidReference, setMarkPaidReference] = useState("");

  const loadOverview = useCallback(async () => {
    const [overviewData, accountsData] = await Promise.all([
      platformApi("partner-overview"),
      platformApi("partners"),
    ]);

    setOverview(overviewData);
    setAccounts(accountsData.accounts || []);
    setSettings((prev) => prev || overviewData.settings);
  }, []);

  const loadCommissions = useCallback(async () => {
    const data = await platformApi("partner-commissions", {
      query: {
        status: commissionStatus === "all" ? undefined : commissionStatus,
      },
    });

    setCommissions(data.commissions || []);
  }, [commissionStatus]);

  const loadTeams = useCallback(async () => {
    const data = await platformApi("partner-teams");

    setTeams(data.teams || []);
  }, []);

  const loadPayouts = useCallback(async () => {
    const data = await platformApi("partner-payouts");

    setPayouts(data.payouts || []);
  }, []);

  const loadSettings = useCallback(async () => {
    const data = await platformApi("partner-commission-settings");

    setSettings(data.settings);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        setError("");
        await loadOverview();
      } catch (err) {
        setError(err?.message || "Unable to load partners.");
      }
    })();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === "teams") {
      loadTeams().catch((err) =>
        setError(err?.message || "Unable to load teams."),
      );
    }

    if (tab === "commissions") {
      loadCommissions().catch((err) =>
        setError(err?.message || "Unable to load commissions."),
      );
    }

    if (tab === "payouts") {
      loadPayouts().catch((err) =>
        setError(err?.message || "Unable to load payouts."),
      );
    }

    if (tab === "settings") {
      loadSettings().catch((err) =>
        setError(err?.message || "Unable to load settings."),
      );
    }
  }, [tab, loadTeams, loadCommissions, loadPayouts, loadSettings]);

  const run = async (fn) => {
    setBusy(true);
    setError("");

    try {
      await fn();
    } catch (err) {
      setError(err?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = search.toLowerCase().trim();

    return accounts.filter((account) => {
      if (statusFilter !== "all" && account.status !== statusFilter)
        return false;

      if (!q) return true;

      return (
        String(account.name || "")
          .toLowerCase()
          .includes(q) ||
        String(account.phone || "").includes(q) ||
        String(account.referralCode || "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [accounts, search, statusFilter]);

  /* The team tree is filtered on the partner, the member, or the
     merchant either of them brought in - an admin looking for "who
     referred Sukho?" should find it by the store name too. */
  const filteredTeams = useMemo(() => {
    const q = teamSearch.toLowerCase().trim();

    if (!q) return teams;

    const matches = (referral) =>
      String(referral.tenantName || "")
        .toLowerCase()
        .includes(q) ||
      String(referral.tenantSlug || "")
        .toLowerCase()
        .includes(q);

    return teams
      .map((team) => {
        const partnerHit =
          String(team.partner.name || "")
            .toLowerCase()
            .includes(q) ||
          String(team.partner.phone || "").includes(q) ||
          String(team.partner.referralCode || "")
            .toLowerCase()
            .includes(q);

        const partnerReferrals = team.referrals.filter(matches);

        const members = team.members
          .map((member) => {
            const memberHit =
              String(member.account.name || "")
                .toLowerCase()
                .includes(q) ||
              String(member.account.phone || "").includes(q) ||
              String(member.account.referralCode || "")
                .toLowerCase()
                .includes(q);

            const memberReferrals = member.referrals.filter(matches);

            if (!partnerHit && !memberHit && !memberReferrals.length)
              return null;

            return { ...member, referrals: memberReferrals };
          })
          .filter(Boolean);

        if (!partnerHit && !partnerReferrals.length && !members.length)
          return null;

        return {
          ...team,
          referrals: partnerReferrals,
          members,
        };
      })
      .filter(Boolean);
  }, [teams, teamSearch]);

  const changeStatus = (account, status) =>
    run(async () => {
      if (status === "pending_approval") return;

      await platformApi("update-partner-status", {
        method: "PUT",
        body: { accountId: account.id, status },
      });

      await loadOverview();
    });

  const approve = (account) =>
    run(async () => {
      await platformApi("approve-partner", {
        method: "PUT",
        body: { accountId: account.id },
      });
      await loadOverview();
    });

  const reject = (account) =>
    run(async () => {
      const reason = window.prompt("Reason for rejection?") || undefined;

      await platformApi("reject-partner", {
        method: "PUT",
        body: { accountId: account.id, reason },
      });

      await loadOverview();
    });

  const createPartner = () =>
    run(async () => {
      setNotice("");

      const result = await platformApi(null, {
        method: "POST",
        body: {
          action: "create-partner",
          name: newPartner.name,
          phone: newPartner.phone,
          email: newPartner.email || undefined,
        },
      });

      setNewPartner({ name: "", phone: "", email: "" });
      setShowNewPartner(false);

      setNotice(
        result?.linkedTenantId
          ? "Partner saved and linked to their store. The same phone can sign into both portals."
          : "Partner saved. If this number also belongs to a store owner, the two are separate logins.",
      );

      await loadOverview();
    });

  const reverseCommission = (commission) =>
    run(async () => {
      const reason = window.prompt("Reason for reversal?") || undefined;

      await platformApi("reverse-partner-commissions", {
        method: "PUT",
        body: {
          sourceType: commission.sourceType,
          sourceRequestId: commission.sourceRequestId,
          reason,
        },
      });

      await loadCommissions();
      await loadOverview();
    });

  const generateBatch = () =>
    run(async () => {
      await platformApi("create-partner-payout-batch", {
        method: "PUT",
        body: { periodMonth: periodMonth || undefined },
      });

      await loadPayouts();
      await loadOverview();
    });

  const payoutAction = (payout, action) =>
    run(async () => {
      if (action === "approve") {
        await platformApi("approve-partner-payout", {
          method: "PUT",
          body: { payoutId: payout.id },
        });
      }

      if (action === "paid") {
        setMarkPaidReference("");
        setMarkPaidModal(payout);
        return;
      }

      if (action === "reject") {
        const reason = window.prompt("Reason for rejecting?") || undefined;

        await platformApi("reject-partner-payout", {
          method: "PUT",
          body: { payoutId: payout.id, reason },
        });
      }

      await loadPayouts();
      await loadOverview();
    });

  const confirmMarkPaid = () =>
    run(async () => {
      await platformApi("mark-partner-payout-paid", {
        method: "PUT",
        body: {
          payoutId: markPaidModal.id,
          reference: markPaidReference.trim() || undefined,
        },
      });

      setMarkPaidModal(null);
      await loadPayouts();
      await loadOverview();
    });

  const saveSettings = () =>
    run(async () => {
      await platformApi("update-partner-commission-settings", {
        method: "PUT",
        body: { settings },
      });

      await loadOverview();
      await loadSettings();
    });

  const updateSetting = (key, value) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <div className="space-y-6">
        <PlatformHeader
          title="Referral Partners"
          description="Manage partners, commissions and payouts"
        />

        {/* TABS */}

        <div className="flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${ tab === item.key ? "bg-primary text-primary-foreground" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50" }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error ? (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        ) : null}

        {busy ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Working…
          </div>
        ) : null}

        {/* OVERVIEW CARDS */}

        {overview && tab !== "settings" ? (
          <PartnerOverviewCards
            overview={overview}
          />
        ) : null}

        {/* PARTNERS TAB */}

        {tab === "partners" ? (
          <PartnersTab
            search={search}
            setSearch={setSearch}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            showNewPartner={showNewPartner}
            setShowNewPartner={setShowNewPartner}
            newPartner={newPartner}
            setNewPartner={setNewPartner}
            createPartner={createPartner}
            overview={overview}
            filteredAccounts={filteredAccounts}
            approve={approve}
            reject={reject}
            changeStatus={changeStatus}
          />
        ) : null}

        {/* TEAMS & REFERRALS TAB */}

        {tab === "teams" ? (
          <TeamsTab
            teamSearch={teamSearch}
            setTeamSearch={setTeamSearch}
            filteredTeams={filteredTeams}
          />
        ) : null}

        {/* COMMISSIONS TAB */}

        {tab === "commissions" ? (
          <CommissionsTab
            commissionStatus={commissionStatus}
            setCommissionStatus={setCommissionStatus}
            commissions={commissions}
            reverseCommission={reverseCommission}
          />
        ) : null}

        {/* PAYOUTS TAB */}

        {tab === "payouts" ? (
          <PayoutsTab
            periodMonth={periodMonth}
            setPeriodMonth={setPeriodMonth}
            generateBatch={generateBatch}
            payouts={payouts}
            payoutAction={payoutAction}
          />
        ) : null}

        {/* SETTINGS TAB */}

        {tab === "settings" && settings ? (
          <PartnerSettingsTab
            settings={settings}
            updateSetting={updateSetting}
            saveSettings={saveSettings}
          />
        ) : null}
      </div>

      {markPaidModal ? (
        <Modal
          onClose={busy ? undefined : () => setMarkPaidModal(null)}
          closeDisabled={busy}
          maxWidth="max-w-md"
          title="Mark payout as paid"
          description={
            <>
              Add an optional transfer reference for{" "}
              <span className="font-medium text-slate-700">
                {markPaidModal.accountName || markPaidModal.accountId}
              </span>{" "}
              ({markPaidModal.periodMonth}, {inr(markPaidModal.amount)}).
            </>
          }
          onCancel={() => setMarkPaidModal(null)}
          onSave={confirmMarkPaid}
          saving={busy}
          saveLabel="Mark as paid"
        >
          <div>
            <label className="text-sm font-medium text-slate-700">
              Transfer reference
            </label>
            <input
              value={markPaidReference}
              onChange={(e) => setMarkPaidReference(e.target.value)}
              placeholder="UTR / Transaction ID (optional)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </Modal>
      ) : null}
    </main>
  );
}

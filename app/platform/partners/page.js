"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Search } from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import { platformApi } from "@/components/platform/ui/platformApi";
import Modal from "@/components/platform/ui/Modal";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { PhoneInput } from "@/components/ui/phone-input";

const TABS = [
  { key: "partners", label: "Partners" },
  { key: "teams", label: "Teams & Referrals" },
  { key: "commissions", label: "Commissions" },
  { key: "payouts", label: "Payouts" },
  { key: "settings", label: "Settings" },
];

const ACCOUNT_STATUS_STYLES = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  pending_approval: "bg-amber-50 text-amber-700 ring-amber-200",
  suspended: "bg-red-50 text-red-700 ring-red-200",
  rejected: "bg-slate-100 text-slate-600 ring-slate-200",
};

const COMMISSION_STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  qualified: "bg-sky-50 text-sky-700 ring-sky-200",
  payable: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  reversed: "bg-red-50 text-red-700 ring-red-200",
  rejected: "bg-slate-100 text-slate-600 ring-slate-200",
};

const PAYOUT_STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  approved: "bg-sky-50 text-sky-700 ring-sky-200",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
};

function inr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function Pill({ status, styles }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
        styles[status] || "bg-slate-50 text-slate-600 ring-slate-200"
      }`}
    >
      {String(status || "").replace("_", " ")}
    </span>
  );
}

const REFERRAL_STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  qualified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
};

/**
 * A titled list of the merchants one account brought in. Reused for the
 * partner's own referrals and for each team member's, so the admin
 * reads the same shape wherever they look.
 */
function ReferralGroup({ title, referrals, nested = false }) {
  if (!referrals?.length) {
    if (nested) return null;

    return (
      <div className="px-4 py-3">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
          {title}
        </div>

        <div className="mt-2 text-sm text-slate-400">No referrals yet.</div>
      </div>
    );
  }

  return (
    <div className={nested ? "mt-2" : "px-4 py-3"}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {title} <span className="text-slate-300">({referrals.length})</span>
      </div>

      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Store</th>
              <th className="px-3 py-2">Slug</th>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Channel</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">First payment</th>
            </tr>
          </thead>

          <tbody>
            {referrals.map((referral) => (
              <tr
                key={referral.id}
                className="border-b border-slate-100 last:border-0"
              >
                <td className="px-3 py-2 font-medium text-slate-900">
                  {referral.tenantName || "Unnamed store"}
                </td>

                <td className="px-3 py-2 text-slate-500">
                  <StoreSlugLink slug={referral.tenantSlug} prefix="" />
                </td>

                <td className="px-3 py-2 font-mono text-xs text-slate-600">
                  {referral.referralCode || "-"}
                </td>

                <td className="px-3 py-2 capitalize text-slate-500">
                  {referral.channel || "-"}
                </td>

                <td className="px-3 py-2">
                  <Pill
                    status={referral.status}
                    styles={REFERRAL_STATUS_STYLES}
                  />
                </td>

                <td className="px-3 py-2 text-slate-500">
                  {referral.firstPaymentAt
                    ? new Date(referral.firstPaymentAt).toLocaleDateString(
                        "en-IN",
                      )
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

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
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                tab === item.key
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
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
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500">
                Partners
              </div>
              <div className="mt-1 text-xl font-black text-slate-900">
                {overview.accounts?.partners || 0}
              </div>
              <div className="text-xs text-slate-400">
                {overview.accounts?.agents || 0} agents ·{" "}
                {overview.accounts?.managers || 0} managers
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500">
                Pending approval
              </div>
              <div className="mt-1 text-xl font-black text-amber-600">
                {overview.accounts?.pendingApproval || 0}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500">
                Commission owed
              </div>
              <div className="mt-1 text-xl font-black text-sky-600">
                {inr(
                  Number(overview.commissions?.pending || 0) +
                    Number(overview.commissions?.available || 0),
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500">
                Paid to date
              </div>
              <div className="mt-1 text-xl font-black text-emerald-600">
                {inr(overview.commissions?.paid)}
              </div>
            </div>
          </div>
        ) : null}

        {/* PARTNERS TAB */}

        {tab === "partners" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, phone, code"
                  className="rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="pending_approval">Pending approval</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="rejected">Rejected</option>
              </select>

              <button
                onClick={() => setShowNewPartner((open) => !open)}
                className="ml-auto inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> Add partner
              </button>
            </div>

            {showNewPartner ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <input
                    placeholder="Name"
                    value={newPartner.name}
                    onChange={(e) =>
                      setNewPartner((p) => ({ ...p, name: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <PhoneInput
                    value={newPartner.phone}
                    onChange={(phone) =>
                      setNewPartner((p) => ({ ...p, phone }))
                    }
                  />
                  <input
                    placeholder="Email (optional)"
                    value={newPartner.email}
                    onChange={(e) =>
                      setNewPartner((p) => ({ ...p, email: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    onClick={createPartner}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Create
                  </button>
                </div>

                <p className="text-xs text-slate-500">
                  A store owner can be added with the same phone they sign into
                  their store with. Store and partner logins are separate
                  identities, so the number works on both portals and the pair
                  is linked automatically.
                </p>
              </div>
            ) : null}

            {!overview ? (
              <LoadingState />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Store</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredAccounts.map((account) => (
                      <tr
                        key={account.id}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {account.name || "-"}
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-600">
                          {account.accountType}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {account.phone}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {account.referralCode}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {account.linkedTenantName || (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Pill
                            status={account.status}
                            styles={ACCOUNT_STATUS_STYLES}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2 text-xs">
                            {account.status === "pending_approval" ? (
                              <>
                                <button
                                  onClick={() => approve(account)}
                                  className="rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => reject(account)}
                                  className="rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200"
                                >
                                  Reject
                                </button>
                              </>
                            ) : account.status === "active" ? (
                              <button
                                onClick={() =>
                                  changeStatus(account, "suspended")
                                }
                                className="rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200"
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                onClick={() => changeStatus(account, "active")}
                                className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200"
                              >
                                Reactivate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredAccounts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center text-sm text-slate-500"
                        >
                          No partners match.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}

        {/* TEAMS & REFERRALS TAB */}

        {tab === "teams" ? (
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="Search partner, team member or referred store"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm sm:max-w-sm"
              />
            </div>

            {filteredTeams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                {teamSearch
                  ? "No teams match your search."
                  : "No partner teams yet."}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredTeams.map((team) => (
                  <div
                    key={team.partner.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    {/* TEAM OWNER */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {team.partner.name || "-"}
                          <span className="ml-2 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white">
                            Partner
                          </span>
                        </div>

                        <div className="mt-0.5 text-xs text-slate-500">
                          {team.partner.phone} ·{" "}
                          <span className="font-mono">
                            {team.partner.referralCode}
                          </span>
                        </div>
                      </div>

                      <div className="ml-auto flex items-center gap-2">
                        <Pill
                          status={team.partner.status}
                          styles={ACCOUNT_STATUS_STYLES}
                        />
                        <span className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200">
                          {team.members.length} team member
                          {team.members.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {/* PARTNER'S OWN REFERRALS */}
                      <ReferralGroup
                        title="Referred by partner (direct)"
                        referrals={team.referrals}
                      />

                      {/* TEAM MEMBERS */}
                      {team.members.map((member) => (
                        <div key={member.account.id} className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-900">
                              {member.account.name || "-"}
                            </span>

                            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-violet-700 ring-1 ring-violet-200">
                              {member.account.accountType}
                            </span>

                            <Pill
                              status={member.account.status}
                              styles={ACCOUNT_STATUS_STYLES}
                            />

                            <span className="text-xs text-slate-400">
                              {member.account.phone} ·{" "}
                              <span className="font-mono">
                                {member.account.referralCode}
                              </span>
                            </span>
                          </div>

                          <ReferralGroup
                            title={`Referred by ${member.account.name || "this member"}`}
                            referrals={member.referrals}
                            nested
                          />
                        </div>
                      ))}

                      {team.members.length === 0 &&
                      team.referrals.length === 0 ? (
                        <div className="px-4 py-6 text-center text-sm text-slate-400">
                          No team members and no referrals yet.
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* COMMISSIONS TAB */}

        {tab === "commissions" ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <select
                value={commissionStatus}
                onChange={(e) => setCommissionStatus(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="qualified">Qualified</option>
                <option value="payable">Payable</option>
                <option value="paid">Paid</option>
                <option value="reversed">Reversed</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Beneficiary</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Merchant</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {commissions.map((commission) => (
                    <tr
                      key={commission.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(commission.createdAt).toLocaleDateString(
                          "en-IN",
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {commission.accountName || "-"}
                        </div>
                        <div className="text-xs capitalize text-slate-400">
                          {commission.accountType}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {commission.typeLabel}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {commission.tenantName || "-"}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-500">
                        {String(commission.sourceType || "").replace("_", " ")}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold ${
                          commission.amount < 0
                            ? "text-red-600"
                            : "text-slate-900"
                        }`}
                      >
                        {inr(commission.amount)}
                        {commission.reversalOfId ? (
                          <span className="ml-1 text-xs text-red-500">
                            clawback
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Pill
                          status={commission.status}
                          styles={COMMISSION_STATUS_STYLES}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!["reversed", "rejected"].includes(
                          commission.status,
                        ) && !commission.reversalOfId ? (
                          <button
                            onClick={() => reverseCommission(commission)}
                            className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200"
                          >
                            Reverse
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}

                  {commissions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        No commissions.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* PAYOUTS TAB */}

        {tab === "payouts" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                placeholder="YYYY-MM (blank = this month)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <button
                onClick={generateBatch}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Generate payout batch
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Partner</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {payouts.map((payout) => (
                    <tr
                      key={payout.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {payout.periodMonth}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {payout.accountName || "-"}
                        </div>
                        <div className="text-xs text-slate-400">
                          {payout.accountPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {inr(payout.amount)}
                      </td>
                      <td className="px-4 py-3 uppercase text-slate-500">
                        {payout.method || "-"}
                      </td>
                      <td className="px-4 py-3">
                        <Pill
                          status={payout.status}
                          styles={PAYOUT_STATUS_STYLES}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2 text-xs">
                          {payout.status === "pending" ? (
                            <>
                              <button
                                onClick={() => payoutAction(payout, "approve")}
                                className="rounded-md bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 ring-1 ring-sky-200"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => payoutAction(payout, "reject")}
                                className="rounded-md bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200"
                              >
                                Reject
                              </button>
                            </>
                          ) : null}

                          {payout.status === "approved" ? (
                            <button
                              onClick={() => payoutAction(payout, "paid")}
                              className="rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                            >
                              Mark paid
                            </button>
                          ) : null}

                          {payout.status === "paid" ? (
                            <span className="text-slate-400">
                              {payout.reference || "settled"}
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {payouts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        No payouts yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* SETTINGS TAB */}

        {tab === "settings" && settings ? (
          <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <h2 className="font-semibold text-slate-900">Commission rates</h2>
              <p className="text-sm text-slate-500">
                Percent of an eligible payment. Defaults: 20% direct partner,
                15% agent + 5% team owner.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["directPartnerRate", "Direct partner %"],
                ["agentRate", "Agent %"],
                ["teamOwnerRate", "Team owner %"],
                ["managerRate", "Manager %"],
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="text-sm font-medium text-slate-700">
                    {label}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={settings[key]}
                    onChange={(e) => updateSetting(key, Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="mt-1 text-xs text-slate-400">
                    {Math.round(Number(settings[key] || 0) * 100)}%
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["minPaymentAmount", "Min payment ₹"],
                ["payoutMinimum", "Min payout ₹"],
                ["attributionWindowDays", "Attribution window (days)"],
                ["qualificationHoldDays", "Hold before payable (days)"],
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="text-sm font-medium text-slate-700">
                    {label}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={settings[key]}
                    onChange={(e) => updateSetting(key, Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                [
                  "commissionOnSubscriptions",
                  "Commission on subscription payments",
                ],
                ["commissionOnFeatures", "Commission on module purchases"],
                [
                  "requirePartnerApproval",
                  "Require admin approval for partners",
                ],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(settings[key])}
                    onChange={(e) => updateSetting(key, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Excluded module keys (comma separated)
              </label>
              <input
                value={(settings.excludedFeatureKeys || []).join(", ")}
                onChange={(e) =>
                  updateSetting(
                    "excludedFeatureKeys",
                    e.target.value
                      .split(",")
                      .map((key) => key.trim())
                      .filter(Boolean),
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              onClick={saveSettings}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save settings
            </button>
          </div>
        ) : null}
      </div>

      {markPaidModal ? (
        <Modal
          onClose={busy ? undefined : () => setMarkPaidModal(null)}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Mark payout as paid
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Add an optional transfer reference for{" "}
                <span className="font-medium text-slate-700">
                  {markPaidModal.accountName || markPaidModal.accountId}
                </span>{" "}
                ({markPaidModal.periodMonth}, {inr(markPaidModal.amount)}).
              </p>
            </div>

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

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setMarkPaidModal(null)}
                disabled={busy}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={confirmMarkPaid}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Mark as paid
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </main>
  );
}

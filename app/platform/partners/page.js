"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Search } from "lucide-react";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import { platformApi } from "@/components/platform/ui/platformApi";

const TABS = [
  { key: "partners", label: "Partners" },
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

export default function PlatformPartnersPage() {
  const [tab, setTab] = useState("partners");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [overview, setOverview] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [commissions, setCommissions] = useState([]);
  const [commissionStatus, setCommissionStatus] = useState("all");

  const [payouts, setPayouts] = useState([]);
  const [periodMonth, setPeriodMonth] = useState("");

  const [settings, setSettings] = useState(null);

  const [newPartner, setNewPartner] = useState({ name: "", phone: "", email: "" });
  const [showNewPartner, setShowNewPartner] = useState(false);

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
      query: { status: commissionStatus === "all" ? undefined : commissionStatus },
    });

    setCommissions(data.commissions || []);
  }, [commissionStatus]);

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
    if (tab === "commissions") {
      loadCommissions().catch((err) => setError(err?.message || "Unable to load commissions."));
    }

    if (tab === "payouts") {
      loadPayouts().catch((err) => setError(err?.message || "Unable to load payouts."));
    }

    if (tab === "settings") {
      loadSettings().catch((err) => setError(err?.message || "Unable to load settings."));
    }
  }, [tab, loadCommissions, loadPayouts, loadSettings]);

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
      if (statusFilter !== "all" && account.status !== statusFilter) return false;

      if (!q) return true;

      return (
        String(account.name || "").toLowerCase().includes(q) ||
        String(account.phone || "").includes(q) ||
        String(account.referralCode || "").toLowerCase().includes(q)
      );
    });
  }, [accounts, search, statusFilter]);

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
      await platformApi("approve-partner", { method: "PUT", body: { accountId: account.id } });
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
      await platformApi(null, {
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
        const reference = window.prompt("Transfer reference (optional)?") || undefined;

        await platformApi("mark-partner-payout-paid", {
          method: "PUT",
          body: { payoutId: payout.id, reference },
        });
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

  const updateSetting = (key, value) => setSettings((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="space-y-6">
      <PlatformHeader title="Referral Partners" description="Manage partners, commissions and payouts" />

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
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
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
            <div className="text-xs uppercase tracking-wide text-slate-500">Partners</div>
            <div className="mt-1 text-xl font-black text-slate-900">
              {overview.accounts?.partners || 0}
            </div>
            <div className="text-xs text-slate-400">
              {overview.accounts?.agents || 0} agents · {overview.accounts?.managers || 0} managers
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Pending approval</div>
            <div className="mt-1 text-xl font-black text-amber-600">
              {overview.accounts?.pendingApproval || 0}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Commission owed</div>
            <div className="mt-1 text-xl font-black text-sky-600">
              {inr(
                Number(overview.commissions?.pending || 0) +
                  Number(overview.commissions?.available || 0),
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-slate-500">Paid to date</div>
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
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
              <input
                placeholder="Name"
                value={newPartner.name}
                onChange={(e) => setNewPartner((p) => ({ ...p, name: e.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="10-digit phone"
                value={newPartner.phone}
                onChange={(e) => setNewPartner((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Email (optional)"
                value={newPartner.email}
                onChange={(e) => setNewPartner((p) => ({ ...p, email: e.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                onClick={createPartner}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              >
                Create
              </button>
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
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredAccounts.map((account) => (
                    <tr key={account.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {account.name || "—"}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">{account.accountType}</td>
                      <td className="px-4 py-3 text-slate-500">{account.phone}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {account.referralCode}
                      </td>
                      <td className="px-4 py-3">
                        <Pill status={account.status} styles={ACCOUNT_STATUS_STYLES} />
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
                              onClick={() => changeStatus(account, "suspended")}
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
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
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
                  <tr key={commission.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(commission.createdAt).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {commission.accountName || "—"}
                      </div>
                      <div className="text-xs capitalize text-slate-400">
                        {commission.accountType}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{commission.typeLabel}</td>
                    <td className="px-4 py-3 text-slate-600">{commission.tenantName || "—"}</td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-500">
                      {String(commission.sourceType || "").replace("_", " ")}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        commission.amount < 0 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {inr(commission.amount)}
                      {commission.reversalOfId ? (
                        <span className="ml-1 text-xs text-red-500">clawback</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Pill status={commission.status} styles={COMMISSION_STATUS_STYLES} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!["reversed", "rejected"].includes(commission.status) &&
                      !commission.reversalOfId ? (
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
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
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
                  <tr key={payout.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-medium text-slate-700">{payout.periodMonth}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{payout.accountName || "—"}</div>
                      <div className="text-xs text-slate-400">{payout.accountPhone}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {inr(payout.amount)}
                    </td>
                    <td className="px-4 py-3 uppercase text-slate-500">{payout.method || "—"}</td>
                    <td className="px-4 py-3">
                      <Pill status={payout.status} styles={PAYOUT_STATUS_STYLES} />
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
                          <span className="text-slate-400">{payout.reference || "settled"}</span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}

                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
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
              Percent of an eligible payment. Defaults: 20% direct partner, 15% agent + 5% team
              owner.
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
                <label className="text-sm font-medium text-slate-700">{label}</label>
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
                <label className="text-sm font-medium text-slate-700">{label}</label>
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
              ["commissionOnSubscriptions", "Commission on subscription payments"],
              ["commissionOnFeatures", "Commission on module purchases"],
              ["requirePartnerApproval", "Require admin approval for partners"],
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
  );
}

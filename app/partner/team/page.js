"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus, Loader2 } from "lucide-react";

import { partnerApi, getStoredPartner } from "@/components/partner/partnerApi";
import { PhoneInput } from "@/components/ui/phone-input";

const TYPE_LABELS = { partner: "Partner", manager: "Manager", agent: "Agent" };

const STATUS_STYLES = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  pending_approval: "bg-amber-50 text-amber-700 ring-amber-200",
  suspended: "bg-red-50 text-red-700 ring-red-200",
  rejected: "bg-slate-100 text-slate-600 ring-slate-200",
};

export default function PartnerTeamPage() {
  const [team, setTeam] = useState(null);
  const [canRecruit, setCanRecruit] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    accountType: "agent",
    name: "",
    phone: "",
    email: "",
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const account = getStoredPartner();

  const load = useCallback(async () => {
    try {
      const data = await partnerApi("team");

      setTeam(data.team || []);
      setCanRecruit(Boolean(data.canRecruit));
    } catch (err) {
      setError(err?.message || "Unable to load your team.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (event) => {
    event.preventDefault();

    setSaving(true);
    setNotice("");
    setError("");

    try {
      await partnerApi("team", {
        method: "POST",
        body: {
          accountType: form.accountType,
          name: form.name,
          phone: form.phone,
          email: form.email || undefined,
        },
      });

      setForm({
        accountType: form.accountType,
        name: "",
        phone: "",
        email: "",
      });
      setNotice("Team member added. Share their referral code with them.");
      await load();
    } catch (err) {
      setError(err?.message || "Could not add the team member.");
    } finally {
      setSaving(false);
    }
  };

  /* Partner and team-manager roles both build a team. An agent does not
   * (the server enforces the same rule). */
  const canAddManagers = Boolean(account && account.accountType !== "agent");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Team</h1>

        <p className="text-sm text-slate-500">
          Recruit managers and agents. Each member gets their own referral code.
          A store owner who joined as a partner can build a team the same way.
        </p>
      </div>

      {canRecruit ? (
        <form
          onSubmit={submit}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-5"
        >
          <select
            value={form.accountType}
            onChange={(e) =>
              setForm((p) => ({ ...p, accountType: e.target.value }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="agent">Agent</option>
            {canAddManagers ? <option value="manager">Manager</option> : null}
          </select>

          <input
            placeholder="Name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <PhoneInput
            value={form.phone}
            onChange={(phone) => setForm((p) => ({ ...p, phone }))}
          />

          <input
            placeholder="Email (optional)"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Add
          </button>
        </form>
      ) : null}

      {notice ? (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {!team ? (
        <div className="text-sm text-slate-500">Loading…</div>
      ) : team.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Your team is empty.
        </div>
      ) : (
        <>
          {/* MOBILE CARDS */}
          <div className="space-y-3 sm:hidden">
            {team.map((member) => (
              <div
                key={member.id}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">
                      {member.name || "-"}
                    </div>
                    <div className="text-xs text-slate-400">
                      {TYPE_LABELS[member.accountType] || member.accountType}
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                      STATUS_STYLES[member.status] ||
                      "bg-slate-50 text-slate-600 ring-slate-200"
                    }`}
                  >
                    {String(member.status || "").replace("_", " ")}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <div>
                    <span className="text-slate-400">Phone: </span>
                    <span className="text-slate-700">{member.phone}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Code: </span>
                    <span className="font-mono text-slate-600">
                      {member.referralCode}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* DESKTOP TABLE */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Referral code</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>

              <tbody>
                {team.map((member) => (
                  <tr
                    key={member.id}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {member.name || "-"}
                    </td>

                    <td className="px-4 py-3 text-slate-600">
                      {TYPE_LABELS[member.accountType] || member.accountType}
                    </td>

                    <td className="px-4 py-3 text-slate-500">{member.phone}</td>

                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {member.referralCode}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                          STATUS_STYLES[member.status] ||
                          "bg-slate-50 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {String(member.status || "").replace("_", " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

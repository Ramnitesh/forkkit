"use client";

/* Each partner's team and the stores they referred. */

import { Search } from "lucide-react";
import { ACCOUNT_STATUS_STYLES, Pill } from "./pills";
import { ReferralGroup } from "./referral-group";

export function TeamsTab({
  teamSearch,
  setTeamSearch,
  filteredTeams,
}) {
  return (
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
  );
}

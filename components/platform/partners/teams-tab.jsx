"use client";

/* Each partner's team and the stores they referred. */

import { Users } from "lucide-react";

import EmptyState from "@/components/common/empty-state";
import SearchInput from "@/components/common/search-input";
import StatusBadge from "@/components/common/status-badge";
import { Pill } from "./pills";
import { ReferralGroup } from "./referral-group";

export function TeamsTab({
  teamSearch,
  setTeamSearch,
  filteredTeams,
}) {
  return (
    <div className="space-y-4">
      <SearchInput value={teamSearch} onChange={setTeamSearch} placeholder="Search partner, team member or referred store" label="Search teams" className="max-w-sm" />

      {filteredTeams.length === 0 ? (
        <EmptyState icon={Users} title={teamSearch ? "No teams match your search" : "No partner teams yet"} />
      ) : (
        <div className="space-y-4">
          {filteredTeams.map((team) => (
            <div
              key={team.partner.id}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              {/* TEAM OWNER */}
              <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted px-4 py-3">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">
                    {team.partner.name || "-"}
                    <span className="ml-2 rounded-full bg-foreground px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-background">
                      Partner
                    </span>
                  </div>

                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {team.partner.phone} ·{" "}
                    <span className="font-mono">
                      {team.partner.referralCode}
                    </span>
                  </div>
                </div>

                <div className="ml-auto flex items-center gap-2">
                  <Pill
                    status={team.partner.status}
                  />
                  <span className="rounded-full bg-card px-2.5 py-1 text-xs text-muted-foreground ring-1 ring-border">
                    {team.members.length} team member
                    {team.members.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-border">
                {/* PARTNER'S OWN REFERRALS */}
                <ReferralGroup
                  title="Referred by partner (direct)"
                  referrals={team.referrals}
                />

                {/* TEAM MEMBERS */}
                {team.members.map((member) => (
                  <div key={member.account.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">
                        {member.account.name || "-"}
                      </span>

                      <StatusBadge tone="info" className="capitalize">{member.account.accountType}</StatusBadge>

                      <Pill
                        status={member.account.status}
                      />

                      <span className="text-xs text-muted-foreground">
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
                  <div className="px-4 py-6 text-center text-sm text-muted-foreground">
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

"use client";

import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import MemberRow from "@/components/business/team/member-row";
import EmptyState from "@/components/common/empty-state";

export default function MembersTab({
  members,
  outlets,
  me,
  openEdit,
  toggleActive,
  removeMember,
}) {
  return (
    <div className="space-y-3 sm:space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center justify-between text-[11px] text-muted-foreground sm:block sm:text-sm">
          {members.filter((m) => m.role === "staff").length} staff ·{" "}
          {members.filter((m) => m.role === "manager").length} managers
          <span className="sm:hidden">
            Total: {members.length} accounts
          </span>
        </p>
      </div>

      <Card className="space-y-2 overflow-visible border-0 bg-transparent p-0 shadow-none sm:space-y-0 sm:border sm:bg-card sm:p-5 sm:shadow-sm">
        {!members.length ? (
          <EmptyState icon={Users} title="No team members yet" description="Add your first staff member or manager." />
        ) : (
          <div className="relative space-y-2 overflow-visible sm:space-y-0 sm:divide-y">
            {members.map((member) => (
              <MemberRow
                key={member.id}
                outlets={outlets}
                member={member}
                me={me}
                openEdit={openEdit}
                toggleActive={toggleActive}
                removeMember={removeMember}
              />
            ))}
          </div>
        )}
      </Card>

      <p className="text-xs text-muted-foreground">
        Everyone logs in at /business/login with their phone number + OTP.
        Staff only see the sections granted here; managers always have full
        access except team management.
      </p>
    </div>
  );
}

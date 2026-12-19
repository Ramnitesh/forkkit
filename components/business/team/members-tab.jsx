"use client";

import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { MemberCard, memberColumns } from "@/components/business/team/member-columns";

export default function MembersTab({
  members,
  outlets,
  me,
  openEdit,
  toggleActive,
  removeMember,
}) {
  const { pageRows, pagination } = useClientPagination(members);
  const router = useRouter();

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

      <DataList
        columns={memberColumns({ me, outlets })}
        rows={pageRows}
        renderCard={(member) => <MemberCard member={member} me={me} outlets={outlets} />}
        pagination={pagination}
        onRowClick={(member) => router.push(`/business/team/${member.id}`)}
        itemLabel="members"
        empty={{ icon: Users, title: "No team members yet", description: "Add your first staff member or manager." }}
      />

      <p className="text-xs text-muted-foreground">
        Everyone logs in at /business/login with their phone number + OTP.
        Staff only see the sections granted here; managers always have full
        access except team management.
      </p>
    </div>
  );
}

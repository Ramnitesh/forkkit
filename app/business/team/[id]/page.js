"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { BackBar } from "@/components/common/back-link";
import RowActions from "@/components/common/row-actions";
import { useConfirm } from "@/components/ui/use-confirm";
import { goBackInApp } from "@/lib/business/navigation";
import MemberDetails from "@/components/business/team/member-details";
import EditMemberDialog from "@/components/business/team/edit-member-dialog";
import { memberActions } from "@/components/business/team/member-columns";
import useMemberPin from "@/components/business/team/member-pin-dialog";
import useTeamMembers from "@/components/business/team/use-team-members";

export default function TeamMemberPage() {
  const { id } = useParams();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [refreshKey, setRefreshKey] = useState(0);
  const team = useTeamMembers({ confirm });
  const { members, loadMembers } = team;
  const pin = useMemberPin({ confirm });

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const member = members.find((m) => m.id === id);
  const refresh = () => {
    loadMembers();
    setRefreshKey((k) => k + 1);
  };

  const actions = member
    ? memberActions(member, {
        openEdit: team.openEdit,
        generatePin: pin.generate,
        toggleActive: async (m) => {
          await team.toggleActive(m);
          refresh();
        },
        removeMember: async (m) => {
          if (await team.removeMember(m)) router.replace("/business/team");
        },
      })
    : [];

  return (
    <div>
      <BackBar onClick={() => goBackInApp("/business/team")} onRefresh={async () => refresh()}>Team</BackBar>
      <MemberDetails
        memberId={id}
        refreshKey={refreshKey}
        actions={<RowActions actions={actions} showLabel desktopAll />}
        onEditAccess={member && actions.length ? () => team.openEdit(member) : null}
      />
      {team.editFor && (
        <EditMemberDialog
          editFor={team.editFor}
          savingEdit={team.savingEdit}
          setEditFor={team.setEditFor}
          saveEdit={async () => {
            await team.saveEdit();
            refresh();
          }}
          editForm={team.editForm}
          setEditForm={team.setEditForm}
          outlets={team.outlets}
          editPerms={team.editPerms}
          setEditPerms={team.setEditPerms}
        />
      )}
      {pin.dialog}
      {confirmDialog}
    </div>
  );
}

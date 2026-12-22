import { Trash2, ShieldCheck, ShieldOff, Phone, Building2, Briefcase, Pencil, KeyRound } from "lucide-react";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";
import { normalizePhone } from "@/lib/core/phone";
import StatusBadge from "@/components/common/status-badge";

/* The team list: its columns, its phone card and what can be done to a member. */

const ROLE_TONES = { owner: "warning", manager: "info" };
const ACCESS_NOTES = { manager: "Full access to every feature", owner: "Full administrative permissions" };

export function memberActions(member, { openEdit, toggleActive, removeMember, generatePin }) {
  if (member.role === "owner" || member.role === "super_admin") return [];
  const off = member.isActive === false;
  return [
    { label: "Edit member", icon: Pencil, onSelect: () => openEdit(member) },
    { label: "Generate PIN", icon: KeyRound, onSelect: () => generatePin(member) },
    { label: off ? "Activate" : "Deactivate", icon: off ? ShieldCheck : ShieldOff, onSelect: () => toggleActive(member) },
    { label: "Delete", icon: Trash2, onSelect: () => removeMember(member), destructive: true },
  ];
}

function Name({ member, me }) {
  return (
    <span className="text-sm font-bold text-foreground">
      {member.name || "Unnamed"}
      {member.id === me?.id && <span className="ml-1.5 text-xs font-medium text-muted-foreground">(you)</span>}
    </span>
  );
}

function Role({ member }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      <StatusBadge tone={ROLE_TONES[member.role] || "neutral"} className="capitalize">
        {member.role}
      </StatusBadge>
      {member.role !== "owner" && member.isActive === false && <StatusBadge tone="danger">Deactivated</StatusBadge>}
    </span>
  );
}

function Contact({ member }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
      <span className="flex items-center gap-1">
        <Phone className="h-3 w-3" />
        {normalizePhone(member.phone) || "-"}
      </span>
      {member.email ? <span>· {member.email}</span> : null}
    </span>
  );
}

function Work({ member, outlets }) {
  const outlet = member.outletId && outlets.find((o) => o.id === member.outletId);
  const note = ACCESS_NOTES[member.role];
  if (!outlet && !member.responsibility && !note) return <span className="text-xs text-muted-foreground">-</span>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
      {outlet ? (
        <span className="flex items-center gap-1">
          <Building2 className="h-3 w-3" />
          {outlet.name}
        </span>
      ) : null}
      {member.responsibility ? (
        <span className="flex items-center gap-1">
          <Briefcase className="h-3 w-3" />
          {member.responsibility}
        </span>
      ) : null}
      {note && <span className="font-medium text-info">{note}</span>}
    </span>
  );
}

function Avatar({ member }) {
  return <ProfileCircle name={member.name} phone={member.phone} className="h-9 w-9 shrink-0 text-xs" />;
}

export function memberColumns({ me, outlets }) {
  return [
    {
      key: "member",
      header: "Member",
      cell: (member) => (
        <div className="flex items-center gap-2.5">
          <Avatar member={member} />
          <div className="min-w-0">
            <Name member={member} me={me} />
            <div className="mt-0.5">
              <Contact member={member} />
            </div>
          </div>
        </div>
      ),
    },
    { key: "role", header: "Role", cell: (member) => <Role member={member} /> },
    { key: "work", header: "Outlet and access", cell: (member) => <Work member={member} outlets={outlets} /> },
  ];
}

export function MemberCard({ member, me, outlets }) {
  return (
    <div className="flex items-start gap-2.5">
      <Avatar member={member} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <Name member={member} me={me} />
          <div className="shrink-0">
            <Role member={member} />
          </div>
        </div>
        <Contact member={member} />
        <div>
          <Work member={member} outlets={outlets} />
        </div>
      </div>
    </div>
  );
}

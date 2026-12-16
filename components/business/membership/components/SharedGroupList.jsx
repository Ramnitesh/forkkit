"use client";

import { Users } from "lucide-react";

import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";

import { formatMembershipDate, inr } from "../utils";

/* One row per shared group of a plan. A row opens the group's details. */

export function TermStatus({ status }) {
  return (
    <StatusBadge tone={status === "active" ? "success" : "neutral"} className="capitalize">
      {status}
    </StatusBadge>
  );
}

const dueText = (due) =>
  due > 0 ? <span className="font-semibold text-danger">{inr(due)}</span> : "-";

export default function SharedGroupList({ groups, pagination, onOpen }) {
  const columns = [
    {
      key: "group",
      header: "Group",
      cell: (group) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-foreground">{group.name}</p>
          <p className="text-[11px] text-muted-foreground">
            {group.current.memberCount} member{group.current.memberCount === 1 ? "" : "s"}
          </p>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (group) => <TermStatus status={group.current.status} /> },
    { key: "funded", header: "Paid", cell: (group) => inr(group.current.funded) },
    { key: "left", header: "Credit left", cell: (group) => inr(group.current.creditLeft) },
    { key: "due", header: "Group due", cell: (group) => dueText(group.current.due) },
    {
      key: "expiry",
      header: "Expires",
      cell: (group) =>
        group.current.expiresAt ? formatMembershipDate(group.current.expiresAt) : "No expiry",
    },
  ];

  const card = (group) => (
    <>
      <div className="flex items-start justify-between gap-2">
        {columns[0].cell(group)}
        <TermStatus status={group.current.status} />
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Paid</dt>
          <dd className="text-foreground">{inr(group.current.funded)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Credit left</dt>
          <dd className="text-foreground">{inr(group.current.creditLeft)}</dd>
        </div>
        <div className="text-right">
          <dt className="text-muted-foreground">Group due</dt>
          <dd className="text-foreground">{dueText(group.current.due)}</dd>
        </div>
      </dl>
    </>
  );

  return (
    <DataList
      columns={columns}
      rows={groups}
      renderCard={card}
      onRowClick={(group) => onOpen(group.id)}
      pagination={pagination}
      itemLabel="groups"
      empty={{ icon: Users, title: "No shared memberships match this plan and filter." }}
    />
  );
}

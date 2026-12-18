"use client";

import { BackLink } from "@/components/common/back-link";
import { RefreshCw, Trash2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useClientPagination } from "@/components/common/use-client-pagination";
import AppPagination from "@/components/ui/app-pagination";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MemberList from "../components/MemberList";
import { TermStatus } from "../components/SharedGroupList";
import { formatMembershipDate, inr } from "../utils";
import GroupUsage from "./group-usage";

/* One shared group: its current term, the members in it and earlier terms. */

const termDates = (term) =>
  `${formatMembershipDate(term.startedAt)} → ${term.expiresAt ? formatMembershipDate(term.expiresAt) : "No expiry"}`;

function TermMembers({ run, ...props }) {
  const { pageRows, pagination } = useClientPagination(run.members, run.runId, 5);

  return <MemberList shared memberships={pageRows} pagination={pagination} groupDue={run.due} {...props} />;
}

export default function SharedGroupScreen({
  group,
  plan,
  orderDetailsHref,
  onBack,
  onOpenUsage,
  onAction,
  onRenew,
  onTopup,
}) {
  const term = group.current;
  const stats = [
    ["Plan price", inr(plan.price)],
    ["Paid", inr(term.funded)],
    ["Credit used", inr(term.used)],
    ["Credit left", inr(term.creditLeft)],
    ["Group due", inr(term.due)],
  ];

  const olderPages = useClientPagination(group.older, group.id, 5);

  const members = (run, readOnly) => (
    <TermMembers
      run={run}
      readOnly={readOnly}
      planPrice={Number(plan.price || 0)}
      orderDetailsHref={orderDetailsHref}
      onOpenUsage={onOpenUsage}
      onAction={onAction}
      onTopup={onTopup}
    />
  );

  return (
    <div className="w-full min-w-0 space-y-4">
      <BackLink onClick={onBack}>Back</BackLink>

      <Card className="p-4 shadow-none sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-lg font-bold text-foreground">{group.name}</h1>
              <TermStatus status={term.status} />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {plan.name} · {term.memberCount} member{term.memberCount === 1 ? "" : "s"} · {termDates(term)}
            </p>
            {group.description && <p className="mt-1 text-xs text-muted-foreground">{group.description}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onRenew(group)}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Renew
            </Button>
            {term.status === "active" && (
              <Button size="sm" variant="outline" onClick={() => onAction({ type: "cancel-shared", group })}>
                <XCircle className="mr-1 h-3.5 w-3.5" />
                Cancel
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => onAction({ type: "delete-shared", group })} className="text-danger">
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className={`mt-0.5 text-sm font-bold ${label === "Group due" && term.due > 0 ? "text-danger" : "text-foreground"}`}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {term.due > 0 && term.status === "active" && (
          <p className="mt-2 text-xs text-muted-foreground">
            Collect the group due with “Add funds” on a member.
          </p>
        )}
      </Card>

      <Tabs defaultValue="members">
        <TabsList aria-label="Group sections" className="flex h-auto w-full sm:inline-flex sm:w-auto">
          <TabsTrigger value="members" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
            Members
          </TabsTrigger>
          <TabsTrigger value="usage" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
            Usage History
          </TabsTrigger>
        </TabsList>
        <TabsContent value="members" className="mt-3">
          {members(term, false)}
        </TabsContent>
        <TabsContent value="usage" className="mt-3">
          <GroupUsage membershipId={term.members[0]?.id} orderDetailsHref={orderDetailsHref} />
        </TabsContent>
      </Tabs>

      {group.older.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-foreground">Other terms</h2>
          {olderPages.pageRows.map((run) => (
            <details key={run.runId} className="rounded-xl border border-border bg-card">
              <summary className="cursor-pointer px-3 py-2.5 text-xs text-foreground">
                {termDates(run)} · {run.status} · {inr(run.funded)} paid · {inr(run.used)} used
              </summary>
              <div className="border-t border-border p-2">{members(run, run.status !== "active")}</div>
            </details>
          ))}
          <AppPagination {...olderPages.pagination} onPageSizeChange={undefined} itemLabel="terms" className="border-t-0 px-0" />
        </section>
      )}
    </div>
  );
}

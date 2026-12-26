"use client";

import { BackBar } from "@/components/common/back-link";
import { BadgeIndianRupee, CalendarDays, CircleDollarSign, Crown, Receipt, RefreshCw, Trash2, CreditCard, XCircle } from "lucide-react";
import StatCard from "@/components/common/stat-card";

import RowActions from "@/components/common/row-actions";
import DetailHeaderCard from "@/components/common/detail-header-card";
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
  onRefresh,
}) {
  const term = group.current;
  const stats = [
    [BadgeIndianRupee, "Plan price", inr(plan.price)],
    [CircleDollarSign, "Paid", inr(term.funded)],
    [Receipt, "Credit used", inr(term.used)],
    [CreditCard, "Credit left", inr(term.creditLeft)],
    [CreditCard, "Group due", inr(term.due)],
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
      <BackBar onClick={onBack} onRefresh={onRefresh} className="mb-0">Back</BackBar>

      <DetailHeaderCard
        label="Shared membership details"
        title={group.name}
        lines={[
          { icon: Crown, text: `${plan.name} · ${term.memberCount} member${term.memberCount === 1 ? "" : "s"}` },
          { icon: CalendarDays, text: [termDates(term), group.description].filter(Boolean).join(" · ") },
        ]}
        status={<TermStatus status={term.status} />}
        actions={
          <RowActions
            showLabel
            desktopAll
            actions={[
              { label: "Renew", icon: RefreshCw, onSelect: () => onRenew(group) },
              term.status === "active" && { label: "Cancel", icon: XCircle, onSelect: () => onAction({ type: "cancel-shared", group }) },
              { label: "Delete", icon: Trash2, onSelect: () => onAction({ type: "delete-shared", group }), destructive: true },
            ]}
          />
        }
      >
        {term.due > 0 && term.status === "active" && (
          <p className="mt-2 text-xs text-muted-foreground">Collect the group due with “Add funds” on a member.</p>
        )}
      </DetailHeaderCard>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([icon, label, value]) => (
          <StatCard key={label} icon={icon} label={label} value={value} />
        ))}
      </div>

      <Tabs defaultValue="members">
        <TabsList aria-label="Group sections" className="flex h-auto w-full sm:inline-flex sm:w-auto">
          <TabsTrigger value="members" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
            Members
          </TabsTrigger>
          <TabsTrigger value="usage" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
            Usage History
          </TabsTrigger>
          <TabsTrigger value="payments" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
            Payment History
          </TabsTrigger>
        </TabsList>
        <TabsContent value="members" className="mt-3">
          {members(term, false)}
        </TabsContent>
        <TabsContent value="usage" className="mt-3">
          <GroupUsage membershipId={term.members[0]?.id} orderDetailsHref={orderDetailsHref} />
        </TabsContent>
        <TabsContent value="payments" className="mt-3">
          <GroupUsage view="payments" membershipId={term.members[0]?.id} orderDetailsHref={orderDetailsHref} />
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
              <div className="border-t border-border p-2">
                <Tabs defaultValue="members">
                  <TabsList aria-label="Term sections" className="flex h-auto w-full sm:inline-flex sm:w-auto">
                    <TabsTrigger value="members" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
                      Members
                    </TabsTrigger>
                    <TabsTrigger value="payments" className="min-w-0 flex-1 text-xs sm:flex-none sm:text-sm">
                      Payment History
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="members" className="mt-2">
                    {members(run, run.status !== "active")}
                  </TabsContent>
                  <TabsContent value="payments" className="mt-2">
                    <GroupUsage view="payments" membershipId={run.members[0]?.id} orderDetailsHref={orderDetailsHref} />
                  </TabsContent>
                </Tabs>
              </div>
            </details>
          ))}
          <AppPagination {...olderPages.pagination} onPageSizeChange={undefined} itemLabel="terms" className="border-t-0 px-0" />
        </section>
      )}
    </div>
  );
}

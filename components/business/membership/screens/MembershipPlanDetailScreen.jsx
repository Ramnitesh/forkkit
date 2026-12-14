"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  Crown,
  LayoutGrid,
  Search,
  User,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import AppPagination from "@/components/ui/app-pagination";
import { useClientPagination } from "@/components/common/use-client-pagination";

import MemberList from "../components/MemberList";
import SharedRunCard from "../components/SharedRunCard";
import { inr } from "../utils";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "cancelled", label: "Cancelled" },
];

export default function MembershipPlanDetailScreen({
  plan,
  memberships = [],
  groups = [],
  orderDetailsHref,
  onBack,
  onAllPlans,
  onOpenUsage,
  onAction,
  onRenewShared,
  onEnroll,
  onEnrollShared,
  onTopup,
}) {
  const [activeTab, setActiveTab] = useState("enrolled");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberStatus, setMemberStatus] = useState("all");

  const scoped =
    (plan.applicableProductIds?.length || 0) > 0 ||
    (plan.applicableCategoryIds?.length || 0) > 0;

  const planMemberships = memberships.filter(
    (membership) => String(membership.planId) === String(plan.id),
  );

  const enrolledMemberships = planMemberships.filter(
    (membership) => !membership.sharedRunId,
  );

  const sharedRuns = useMemo(() => {
    const map = new Map();

    planMemberships
      .filter((membership) => membership.sharedRunId)
      .forEach((membership) => {
        const runId = String(membership.sharedRunId);

        if (!map.has(runId)) {
          map.set(runId, {
            runId,
            members: [],
            memberCount: 0,
            totalFunded: 0,
            totalUsed: 0,
            totalSaved: 0,
          });
        }

        const run = map.get(runId);

        run.members.push(membership);
        run.memberCount += 1;
        run.totalFunded += Number(membership.pricePaid || 0);
        run.totalUsed += Number(membership.discountReceived || 0);
        run.totalSaved += Number(membership.discountSaved || 0);
      });

    return [...map.values()];
  }, [planMemberships]);

  const query = memberSearch.trim().toLowerCase();

  const matchesMemberFilters = (membership) =>
    (memberStatus === "all" || membership.status === memberStatus) &&
    (!query ||
      String(membership.customerName || "")
        .toLowerCase()
        .includes(query) ||
      String(membership.customerPhone || "").includes(query));

  const visibleEnrolled = enrolledMemberships.filter(matchesMemberFilters);
  const visibleSharedRuns = sharedRuns
    .map((run) => ({
      ...run,
      members: run.members.filter(matchesMemberFilters),
    }))
    .filter((run) => run.members.length > 0);

  const filterKey = `${plan.id}|${query}|${memberStatus}`;
  const enrolledPage = useClientPagination(visibleEnrolled, filterKey);
  /* A shared group is kept whole, so these pages count groups. */
  const sharedPage = useClientPagination(visibleSharedRuns, filterKey);

  return (
    <div className="mb-8 flex flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="h-8 shrink-0 border-neutral-200 bg-white px-2 text-xs text-foreground shadow-sm hover:bg-neutral-50 sm:h-9 sm:px-3 sm:text-sm"
        >
          <ChevronLeft className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
          Back
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAllPlans}
          className="h-8 shrink-0 border-rose-200 bg-rose-50 px-2 text-xs text-rose-700 hover:bg-rose-100 sm:h-9 sm:px-3 sm:text-sm"
        >
          <LayoutGrid className="mr-1 h-3.5 w-3.5 sm:mr-1.5 sm:h-4 sm:w-4" />
          All plans
        </Button>
      </div>

      <Card className="w-full rounded-none border-0 bg-transparent p-0 text-foreground shadow-none">
        <div className="w-full p-0">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                  <Crown className="h-4 w-4" />
                </span>
                <h3 className="min-w-0 break-words font-bold">{plan.name}</h3>
                {!plan.isActive && (
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500">
                    Hidden
                  </span>
                )}
              </div>
              {plan.description && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {plan.description}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="text-2xl font-extrabold tracking-tight text-foreground">
                  {plan.price > 0 ? inr(plan.price) : "Free"}
                </p>
                <span className="text-xs text-muted-foreground">
                  {plan.durationDays
                    ? `${plan.durationDays} days validity`
                    : "No expiry"}
                </span>
                <span className="text-xs font-semibold text-emerald-700">
                  {plan.discountPercent}% off
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Applies to{" "}
                {scoped
                  ? "selected products or categories"
                  : "eligible orders and bookings"}
              </p>

              {Array.isArray(plan.benefits) && plan.benefits.length > 0 && (
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                  Benefits: {plan.benefits.join(" · ")}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-col gap-2 sm:w-52">
              <Button
                size="sm"
                onClick={() => onEnroll?.(plan.id)}
                className="h-9 w-full"
              >
                <User className="mr-1 h-3.5 w-3.5" />
                Enroll as individuals
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEnrollShared?.(plan.id)}
                className="h-9 w-full"
              >
                <Users className="mr-1 h-3.5 w-3.5" />
                Enroll in sharing
              </Button>
            </div>
          </div>

          <section className="mt-5 w-full border-t pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h4 className="text-base font-bold text-foreground">
                {plan.name} members
              </h4>
              <p className="text-xs text-muted-foreground">
                {plan.maxUsesPerMembership
                  ? `${plan.maxUsesPerMembership} benefits per member`
                  : "No overall use limit"}
                {plan.maxUsesPerItem ? ` · ${plan.maxUsesPerItem} per item` : ""}
                {plan.walletCredit > 0
                  ? ` · ${inr(plan.walletCredit)} wallet credit`
                  : ""}
              </p>
            </div>

            <div
              role="tablist"
              aria-label={`${plan.name} membership type`}
              className="mt-4 flex gap-5 border-b"
            >
              {[
                {
                  id: "enrolled",
                  label: "Enrolled",
                  count: enrolledMemberships.length,
                },
                {
                  id: "shared",
                  label: "Shared",
                  count: sharedRuns.length,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 px-1 py-2.5 text-sm font-semibold transition ${activeTab === tab.id ? "border-violet-600 text-violet-800" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative sm:max-w-xs sm:flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={memberSearch}
                  onChange={(event) => setMemberSearch(event.target.value)}
                  placeholder="Search members by name or phone"
                  className="h-9 pl-8 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setMemberStatus(option.value)}
                    className={`rounded-md px-2 py-1.5 text-[11px] font-medium sm:px-2.5 sm:text-xs ${memberStatus === option.value ? "bg-primary text-primary-foreground" : "bg-white text-muted-foreground hover:bg-neutral-100"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === "enrolled" ? (
              <div className="mt-3">
                <MemberList
                  memberships={enrolledPage.pageRows}
                  pagination={enrolledPage.pagination}
                  orderDetailsHref={orderDetailsHref}
                  onOpenUsage={onOpenUsage}
                  onAction={onAction}
                  empty={{ icon: Users, title: "No enrolled members match this plan and filter." }}
                />
              </div>
            ) : visibleSharedRuns.length ? (
              <div className="mt-3 space-y-2.5">
                {sharedPage.pageRows.map((run) => {
                  const groupName = groups.find(
                    (group) => group.id === run.members[0]?.groupId,
                  )?.name;

                  return (
                    <SharedRunCard
                      key={run.runId}
                      run={run}
                      plan={plan}
                      groupName={groupName}
                      orderDetailsHref={orderDetailsHref}
                      onRenew={onRenewShared}
                      onOpenUsage={onOpenUsage}
                      onAction={onAction}
                      onTopup={onTopup}
                    />
                  );
                })}
                <AppPagination {...sharedPage.pagination} itemLabel="groups" className="rounded-xl border border-border bg-card" />
              </div>
            ) : (
              <p className="mt-3 rounded-lg bg-white p-4 text-sm text-muted-foreground">
                No shared memberships match this plan and filter.
              </p>
            )}
          </section>
        </div>
      </Card>
    </div>
  );
}

"use client";

import { BackBar } from "@/components/common/back-link";
import StatCard from "@/components/common/stat-card";
import { useState } from "react";
import {
  BadgeIndianRupee,
  CalendarDays,
  Crown,
  ListChecks,
  ImportIcon,
  LayoutGrid,
  Pencil,
  Percent,
  Search,
  Trash2,
  User,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DetailHeaderCard from "@/components/common/detail-header-card";
import RowActions from "@/components/common/row-actions";
import StatusBadge from "@/components/common/status-badge";
import { Input } from "@/components/ui/input";
import { useClientPagination } from "@/components/common/use-client-pagination";

import PlanInfoDialog from "../dialogs/PlanInfoDialog";
import MemberList from "../components/MemberList";
import SharedGroupList from "../components/SharedGroupList";
import { sharedGroups } from "../shared-groups";
import { creditBalance, inr } from "../utils";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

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
  onRefresh,
  onAllPlans,
  onOpenUsage,
  onAction,
  onEnroll,
  onImport,
  onEnrollShared,
  activeTab = "enrolled",
  onTabChange,
  onOpenGroup,
  onEdit,
  onDelete,
  products = [],
  categories = [],
}) {
  const walletEnabled = useWalletEnabled();
  const [infoOpen, setInfoOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberStatus, setMemberStatus] = useState("all");

  const benefitCount = Array.isArray(plan.benefits) ? plan.benefits.filter(Boolean).length : 0;
  const scoped =
    (plan.applicableProductIds?.length || 0) > 0 ||
    (plan.applicableCategoryIds?.length || 0) > 0;

  const planMemberships = memberships.filter(
    (membership) => String(membership.planId) === String(plan.id),
  );

  const enrolledMemberships = planMemberships.filter(
    (membership) => !membership.sharedRunId,
  );

  const allGroups = sharedGroups(planMemberships, groups);

  const query = memberSearch.trim().toLowerCase();

  const matchesMemberFilters = (membership) =>
    (memberStatus === "all" || membership.status === memberStatus) &&
    (!query ||
      String(membership.customerName || "")
        .toLowerCase()
        .includes(query) ||
      String(membership.customerPhone || "").includes(query));

  const visibleEnrolled = enrolledMemberships.filter(matchesMemberFilters);
  const visibleGroups = allGroups.filter((group) => group.current.members.some(matchesMemberFilters));

  const filterKey = `${plan.id}|${query}|${memberStatus}`;
  const enrolledPage = useClientPagination(visibleEnrolled, filterKey);
  const sharedPage = useClientPagination(visibleGroups, filterKey);

  const limits = [
    plan.maxUsesPerMembership ? `${plan.maxUsesPerMembership} benefits per member` : "No overall use limit",
    plan.maxUsesPerItem ? `${plan.maxUsesPerItem} per item` : "",
    walletEnabled && plan.walletCredit > 0 ? `${inr(plan.walletCredit)} wallet credit` : "",
  ].filter(Boolean);
  const scope = `${scoped ? "Selected products or categories" : "All eligible orders"}${benefitCount > 0 ? ` · ${benefitCount} benefit${benefitCount === 1 ? "" : "s"}` : ""}`;

  const actions = [
    { label: "Edit plan", icon: Pencil, onSelect: () => onEdit?.(plan) },
    { label: "Enroll as individuals", icon: User, onSelect: () => onEnroll?.(plan.id) },
    { label: "Enroll in sharing", icon: Users, onSelect: () => onEnrollShared?.(plan.id) },
    { label: "Import members", icon: ImportIcon, onSelect: () => onImport?.(plan) },
    onDelete && { label: "Delete plan", icon: Trash2, onSelect: () => onDelete(plan), destructive: true },
  ];

  const activeCount = planMemberships.filter((m) => m.status === "active").length;
  const stats = [
    [BadgeIndianRupee, "Price", plan.price > 0 ? inr(plan.price) : "Free"],
    [Percent, "Discount", `${plan.discountPercent}% off`],
    [CalendarDays, "Validity", plan.durationDays ? `${plan.durationDays} days` : "No expiry"],
    [Crown, "Credit balance", inr(creditBalance(planMemberships))],
    [Users, "Active members", activeCount],
  ];

  const tabTrigger = "min-w-0 flex-1 text-xs sm:flex-none sm:text-sm";

  return (
    <div className="mb-8 w-full min-w-0">
      <div className="mb-4 flex items-center justify-between gap-2">
        <BackBar onClick={onBack} onRefresh={onRefresh} className="mb-0">Back</BackBar>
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

      <DetailHeaderCard
        label="Membership plan details"
        title={plan.name}
        lines={[
          { icon: Crown, text: `${plan.price > 0 ? inr(plan.price) : "Free"} · ${plan.discountPercent}% off` },
          {
            icon: ListChecks,
            /* The plan's scope and limits open the full details. */
            text: (
              <button type="button" onClick={() => setInfoOpen(true)} className="text-left underline-offset-2 hover:underline">
                {[scope, ...limits].join(" · ")}
              </button>
            ),
          },
          ...(plan.description ? [{ text: plan.description }] : []),
        ]}
        status={<StatusBadge tone={plan.isActive ? "success" : "neutral"}>{plan.isActive ? "Active" : "Hidden"}</StatusBadge>}
        actions={<RowActions actions={actions} showLabel desktopAll />}
      />
      {infoOpen && <PlanInfoDialog plan={plan} products={products} categories={categories} onClose={() => setInfoOpen(false)} />}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([icon, label, value]) => (
          <StatCard key={label} icon={icon} label={label} value={value} />
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={(value) => onTabChange?.(value)} className="mt-6">
        <TabsList aria-label={`${plan.name} membership type`} className="flex h-auto w-full sm:inline-flex sm:w-auto">
          <TabsTrigger value="enrolled" className={tabTrigger}>
            Enrolled ({enrolledMemberships.length})
          </TabsTrigger>
          <TabsTrigger value="shared" className={tabTrigger}>
            Shared ({allGroups.length})
          </TabsTrigger>
        </TabsList>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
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

        <TabsContent value="enrolled" className="mt-3">
          <MemberList
            memberships={enrolledPage.pageRows}
            pagination={enrolledPage.pagination}
            orderDetailsHref={orderDetailsHref}
            onOpenUsage={onOpenUsage}
            onAction={onAction}
            empty={{ icon: Users, title: "No enrolled members match this plan and filter." }}
          />
        </TabsContent>
        <TabsContent value="shared" className="mt-3">
          <SharedGroupList groups={sharedPage.pageRows} pagination={sharedPage.pagination} onOpen={onOpenGroup} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

"use client";

import { Crown, ImportIcon, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import CustomerGroupsSection from "../components/CustomerGroupsSection";
import MembershipStatCards from "../components/MembershipStatCards";
import PlanCard from "../components/PlanCard";
import { activeMemberCounts, creditBalance } from "../utils";
import EmptyState from "@/components/common/empty-state";

export default function MembershipOverviewScreen({
  plans = [],
  memberships = [],
  groups = [],
  groupsExpanded,
  onToggleGroups,
  onNewGroup,
  onDeleteGroup,
  onEditPlan,
  onOpenPlanDetail,
  onAddCustomer,
  onImport,
}) {
  return (
    <>
      <MembershipStatCards memberships={memberships} plans={plans} />

      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold sm:text-lg">Membership plans</h2>
          <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
            Compare price, validity, discount and benefits.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onImport}>
            <ImportIcon className="mr-1 h-3.5 w-3.5" />
            Import members
          </Button>
          <Button variant="outline" size="sm" onClick={onAddCustomer}>
            <UserPlus className="mr-1 h-3.5 w-3.5" />
            Add customer
          </Button>
        </div>
      </div>

      {!plans.length ? (
        <div className="mb-8">
          <EmptyState icon={Crown} title="No membership plans yet" description='Create a plan like "Gold - ₹999/year, 10% off, 12 free uses".' />
        </div>
      ) : (
        <div className="mb-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              creditLeft={creditBalance(memberships, plan.id)}
              members={activeMemberCounts(memberships, plan.id)}
              onEdit={onEditPlan}
              onMoreDetails={onOpenPlanDetail}
            />
          ))}
        </div>
      )}

      <CustomerGroupsSection
        groups={groups}
        expanded={groupsExpanded}
        onToggleExpanded={onToggleGroups}
        onDeleteGroup={onDeleteGroup}
        onNewGroup={onNewGroup}
      />
    </>
  );
}

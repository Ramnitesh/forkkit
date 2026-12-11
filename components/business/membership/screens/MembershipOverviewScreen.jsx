"use client";

import { Crown, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import CustomerGroupsSection from "../components/CustomerGroupsSection";
import MembershipStatCards from "../components/MembershipStatCards";
import PlanCard from "../components/PlanCard";

export default function MembershipOverviewScreen({
  plans = [],
  memberships = [],
  groups = [],
  groupsExpanded,
  onToggleGroups,
  onNewGroup,
  onDeleteGroup,
  onEditPlan,
  onDeletePlan,
  onOpenPlanDetail,
  onAddCustomer,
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
        <Button variant="outline" size="sm" onClick={onAddCustomer}>
          <UserPlus className="mr-1 h-3.5 w-3.5" />
          Add customer
        </Button>
      </div>

      {!plans.length ? (
        <Card className="mb-8 p-8 text-center">
          <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <h3 className="mt-3 font-semibold">No membership plans yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a plan like "Gold - ₹999/year, 10% off, 12 free uses".
          </p>
        </Card>
      ) : (
        <div className="mb-8 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              onEdit={onEditPlan}
              onDelete={onDeletePlan}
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

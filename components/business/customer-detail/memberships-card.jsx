"use client";

/* Active and cancelled memberships of the customer. */

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { date } from "./format";
import { Empty, MembershipDetail } from "./membership-detail";
import AppPagination from "@/components/ui/app-pagination";
import { useClientPagination } from "@/components/common/use-client-pagination";

export function CustomerMemberships({
  id,
  router,
  memberships,
  activeMemberships,
  cancelledMemberships,
  membershipBusy,
  renewMembership,
  openTopup,
  openCollectDue,
  withdrawMembership,
  cancelMembership,
  deleteMembership,
  showCancelledMemberships,
  setShowCancelledMemberships,
  expandedCancelledMembershipId,
  setExpandedCancelledMembershipId,
}) {
  /* Back from a membership returns here. */
  const usageHref = (membershipId) =>
    `/business/membership?membershipId=${membershipId}&returnTo=${encodeURIComponent(`/business/customers/${id}?tab=membership`)}`;

  const activePages = useClientPagination(activeMemberships, id, 3);
  const cancelledPages = useClientPagination(cancelledMemberships, id, 5);

  const editPlan = (planId) =>
    router.push(
      `/business/membership?planId=${encodeURIComponent(planId)}&edit=1&returnTo=${encodeURIComponent(`/business/customers/${id}?tab=membership`)}`,
    );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Plan benefits and membership credit.</p>
        <Link href="/business/membership" className="shrink-0 text-sm font-medium text-primary hover:underline">
          Manage plans
        </Link>
      </div>
      <div className="space-y-3">
        {activePages.pageRows.map((membership) => (
          <MembershipDetail
            key={membership.id}
            membership={membership}
            busy={membershipBusy === membership.id}
            customerId={id}
            onOpen={() =>
              router.push(usageHref(membership.id))
            }
            onRenew={() => renewMembership(membership)}
            onTopup={() => openTopup(membership)}
            onCollectDue={() => openCollectDue(membership)}
            onWithdraw={() => withdrawMembership(membership)}
            onCancel={() => cancelMembership(membership)}
            onDelete={() => deleteMembership(membership)}
            onEditPlan={() => editPlan(membership.planId)}
          />
        ))}
        <AppPagination {...activePages.pagination} onPageSizeChange={undefined} itemLabel="memberships" className="border-t-0 px-0" />
        {cancelledMemberships.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() =>
                setShowCancelledMemberships((value) => !value)
              }
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-muted px-3 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-accent"
            >
              <span>
                Cancelled memberships ({cancelledMemberships.length})
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${showCancelledMemberships ? "rotate-180" : ""}`}
              />
            </button>
            {showCancelledMemberships && (
              <div className="mt-2 space-y-2">
                {cancelledPages.pageRows.map((membership) => (
                  <div key={membership.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCancelledMembershipId((value) =>
                          value === membership.id
                            ? null
                            : membership.id,
                        )
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5 text-left text-xs hover:bg-muted"
                    >
                      <span className="min-w-0 truncate">
                        <b>{membership.planName}</b>
                        <span className="ml-2 text-muted-foreground">
                          Cancelled · {date(membership.expiresAt)}
                        </span>
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform ${expandedCancelledMembershipId === membership.id ? "rotate-180" : ""}`}
                      />
                    </button>
                    {expandedCancelledMembershipId ===
                      membership.id && (
                      <div className="mt-2">
                        <MembershipDetail
                          membership={membership}
                          busy={false}
                          customerId={id}
                          onOpen={() =>
                            router.push(usageHref(membership.id))
                          }
                          showActions={false}
                        />
                      </div>
                    )}
                  </div>
                ))}
                <AppPagination {...cancelledPages.pagination} onPageSizeChange={undefined} itemLabel="memberships" className="border-t-0 px-0" />
              </div>
            )}
          </div>
        )}
        {!memberships.length && (
          <div className="rounded-xl border border-dashed border-border">
            <Empty text="This customer has no memberships yet." />
          </div>
        )}
      </div>
    </div>
  );
}

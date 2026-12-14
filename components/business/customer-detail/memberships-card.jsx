"use client";

/* Active and cancelled memberships of the customer. */

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { date } from "./format";
import { Empty, MembershipDetail } from "./membership-detail";

export function CustomerMemberships({
  id,
  router,
  memberships,
  activeMemberships,
  cancelledMemberships,
  membershipBusy,
  renewMembership,
  openTopup,
  cancelMembership,
  deleteMembership,
  showCancelledMemberships,
  setShowCancelledMemberships,
  expandedCancelledMembershipId,
  setExpandedCancelledMembershipId,
}) {
  return (
    <Card className="border-border p-4 shadow-none sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-foreground">Memberships</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Plan benefits and membership credit.
          </p>
        </div>
        <Link
          href="/business/membership"
          className="shrink-0 text-sm font-medium text-primary hover:underline"
        >
          Manage plans
        </Link>
      </div>
      <div className="mt-4 divide-y border-t border-border">
        {activeMemberships.map((membership) => (
          <MembershipDetail
            key={membership.id}
            membership={membership}
            busy={membershipBusy === membership.id}
            customerId={id}
            onOpen={() =>
              router.push(
                `/business/membership?membershipId=${membership.id}`,
              )
            }
            onRenew={() => renewMembership(membership)}
            onTopup={() => openTopup(membership)}
            onCancel={() => cancelMembership(membership)}
            onDelete={() => deleteMembership(membership)}
          />
        ))}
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
                {cancelledMemberships.map((membership) => (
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
                            router.push(
                              `/business/membership?membershipId=${membership.id}`,
                            )
                          }
                          showActions={false}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {!memberships.length && (
          <Empty text="This customer has no memberships yet." />
        )}
      </div>
    </Card>
  );
}

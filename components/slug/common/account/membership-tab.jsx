"use client";

import { useCallback, useEffect, useState } from "react";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { AccountPager } from "./account-pager";
import Link from "next/link";
import { Loader2, Crown, Users, BadgeCheck, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getTenantUrl } from "@/lib/business/navigation";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { inr, formatDate, memberLabel } from "./format";

/* =========================================================
   MEMBERSHIP TAB

   The member's own plan, and - for a shared run - who else is
   in the pot and what everyone has redeemed. A cohort member
   shows their name, or their number when the counter enrolled
   them without one; the API sends nothing else.
   ========================================================= */

export function MembershipTab({ slug }) {
  const { primary } = useTenantTheme();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      setLoading(false);

      return;
    }

    try {
      const res = await fetch(
        `/api/tenant/${encodeURIComponent(slug)}/membership`,
        { headers: customerAuthHeaders(slug, stored.token) },
      );

      const result = await res.json();

      if (res.ok) setData(result);
    } catch {
      /* keep prior state */
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data?.enabled) {
    return (
      <Card className="p-8 text-center">
        <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          This store doesn&apos;t offer memberships.
        </p>
      </Card>
    );
  }

  const memberships = data.memberships || [];

  if (!memberships.length) {
    return (
      <Card className="p-8 text-center">
        <Crown className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">
          You&apos;re not a member yet.
        </p>

        <Link href={getTenantUrl(slug, "/membership")}>
          <Button
            size="sm"
            className="mt-4 border-0 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"

          >
            Browse plans
          </Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {memberships.map((membership) => (
        <MembershipCards key={membership.id} slug={slug} mine={membership} />
      ))}
    </div>
  );
}

/* One membership: plan, money and, for a shared run, the pool. */
function MembershipCards({ slug, mine }) {
  const shared = mine.sharedRun;
  const active = mine.status === "active";
  const due = Number((mine.isShared ? shared?.groupDue : mine.due) || 0);
  const leftPercent =
    mine.paid > 0 ? Math.max(0, Math.min(100, (mine.remaining / mine.paid) * 100)) : 0;

  const { pageRows: memberRows, pagination: memberPagination } =
    useClientPagination(shared?.members || [], "", 6);

  const { pageRows: activityRows, pagination: activityPagination } =
    useClientPagination(shared?.activity || [], "", 6);

  const { pageRows: historyRows, pagination: historyPagination } =
    useClientPagination(mine.history || [], "", 6);

  return (
    <div className="space-y-4">
      {/* PLAN CARD */}

      <Card className="border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

          <div className="min-w-0 flex-1">
            <p className="font-bold text-amber-900">
              {mine.planName} member
              {active ? null : (
                <span className="ml-2 rounded-full bg-neutral-200 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                  {mine.status}
                </span>
              )}
            </p>

            <p className="text-xs text-amber-700">
              {mine.discountPercent}% off
              {mine.applicableNames?.length
                ? " eligible items"
                : " every order & booking"}{" "}
              · valid till {formatDate(mine.expiresAt)}
            </p>

            {shared?.groupName ? (
              <p className="mt-1 text-xs font-semibold text-amber-800">
                Shared · {shared.groupName}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-3 rounded-xl bg-white p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase text-muted-foreground">Membership credit left</p>
              <p className="text-xl font-bold text-neutral-900">{inr(mine.remaining)}</p>
            </div>
            <div className="text-right text-xs">
              <p className="text-muted-foreground">
                Paid {inr(mine.paid)}
                {mine.isShared ? "" : ` of ${inr(mine.contributed)}`}
              </p>
              {due > 0 ? (
                <p className="mt-0.5 font-bold text-red-600">
                  {mine.isShared ? "Group due" : "Due"} {inr(due)}
                </p>
              ) : null}
            </div>
          </div>
          {mine.paid > 0 ? (
            <>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100">
                <div className="h-full rounded-full bg-green-600" style={{ width: `${leftPercent}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {inr(mine.used)} used of {inr(mine.paid)}
              </p>
            </>
          ) : null}
        </div>

        {mine.usesRemaining !== null && (
          <p className="mt-3 rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">
            {mine.usesRemaining} use{mine.usesRemaining === 1 ? "" : "s"}{" "}
            remaining
          </p>
        )}

        {Array.isArray(mine.benefits) && mine.benefits.length > 0 ? (
          <ul className="mt-3 space-y-1">
            {mine.benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-1.5 text-xs text-amber-900"
              >
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                {benefit}
              </li>
            ))}
          </ul>
        ) : null}

        {Array.isArray(mine.applicableNames) &&
        mine.applicableNames.length > 0 ? (
          <p className="mt-2 text-[11px] leading-relaxed text-amber-700">
            Covers: {mine.applicableNames.join(", ")}
          </p>
        ) : null}

        {mine.isShared && active ? (
          <Link
            href={getTenantUrl(slug, "/membership")}
            className="mt-3 inline-block text-xs font-bold text-amber-900 underline underline-offset-2"
          >
            Top up your share
          </Link>
        ) : null}
      </Card>

      {/* SHARED RUN - pool, members, activity */}

      {shared ? (
        <>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Users className="h-4 w-4" />
              Shared pool
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              {shared.memberCount} member
              {shared.memberCount === 1 ? "" : "s"} contributing to one balance.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Pooled
                </p>
                <p className="mt-0.5 text-sm font-bold">
                  {inr(shared.pool.contributed)}
                </p>
              </div>

              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Credit used
                </p>
                <p className="mt-0.5 text-sm font-bold text-red-600">
                  {inr(shared.pool.used)}
                </p>
              </div>

              <div className="rounded-xl bg-neutral-50 p-2.5">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Discount applied
                </p>
                <p className="mt-0.5 text-sm font-bold text-green-700">
                  {inr(shared.pool.saved)}
                </p>
              </div>

              <div className="rounded-xl bg-green-50 p-2.5">
                <p className="text-[10px] uppercase text-green-600">Left</p>
                <p className="mt-0.5 text-sm font-bold text-green-700">
                  {inr(shared.pool.remaining)}
                </p>
              </div>
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Credit used is money drawn from the pool; discount applied is the
              benefit granted on those bills.
            </p>

            {shared.pool.remaining <= 0 ? (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                The shared balance is used up. Top up to keep the discount
                going.
              </p>
            ) : null}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-bold">Members</h2>

            <div className="mt-3 divide-y rounded-xl border">
              {memberRows.map((member) => (
                <div
                  key={member.customerId}
                  className={`p-3 ${ member.isSelf ? "rounded-lg bg-amber-50 ring-1 ring-amber-200" : "" }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-medium">
                      {memberLabel(member.name, member.phone)}
                      {member.isSelf ? (
                        <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                          You
                        </span>
                      ) : null}
                    </p>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${ member.status === "active" ? "bg-green-100 text-green-700" : "bg-neutral-100 text-neutral-600" }`}
                    >
                      {member.status}
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    contributed {inr(member.contributed)} · used{" "}
                    <span className="font-semibold text-red-600">
                      {inr(member.used)}
                    </span>{" "}
                    · discount{" "}
                    <span className="font-semibold text-green-700">
                      {inr(member.saved)}
                    </span>{" "}
                    ·{" "}
                    <span className="font-semibold text-green-700">
                      {inr(member.remaining)} left
                    </span>
                  </p>
                </div>
              ))}
            </div>

            <AccountPager pagination={memberPagination} itemLabel="members" />
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-bold">Recent activity</h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Every benefit redeemed from the shared balance - the credit drawn
              from the pool, and the discount applied on the bill.
            </p>

            {!shared.activity.length ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Nothing redeemed yet.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {activityRows.map((entry) => (
                  <div key={entry.id} className="rounded-xl bg-neutral-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium">
                        {memberLabel(entry.customerName, entry.customerPhone)}
                        {entry.isSelf ? (
                          <span className="ml-1.5 text-[10px] font-bold uppercase text-muted-foreground">
                            You
                          </span>
                        ) : null}
                      </p>

                      {/*
                        Credit drawn from the pool is the money movement;
                        the discount is the benefit granted on the bill.
                        They differ on a short allowance, so both are shown
                        rather than labelling the discount as a deduction.
                      */}
                      <div className="shrink-0 text-right">
                        <span className="block text-sm font-bold text-red-600">
                          −{inr(entry.deducted)}
                        </span>
                        <span className="mt-0.5 block text-[10px] font-semibold text-green-700">
                          {inr(entry.discountAmount)} discount
                        </span>
                      </div>
                    </div>

                    {entry.items.length ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {entry.items
                          .map(
                            (item) =>
                              `${item.name}${
                                item.qty > 1 ? ` ×${item.qty}` : ""
                              }`,
                          )
                          .join(", ")}
                      </p>
                    ) : null}

                    <p className="mt-1 text-[10px] uppercase text-muted-foreground/70">
                      {entry.type} · {formatDate(entry.createdAt)}
                    </p>
                  </div>
                ))}

                <AccountPager
                  pagination={activityPagination}
                  itemLabel="entries"
                />
              </div>
            )}
          </Card>
        </>
      ) : (
        /* Solo member - their own contribution ledger. */

        <Card className="p-5">
          <h2 className="text-sm font-bold">Your balance</h2>

          <div className="mt-3 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Paid
              </p>
              <p className="mt-0.5 text-sm font-bold">
                {inr(mine.paid)}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Credit used
              </p>
              <p className="mt-0.5 text-sm font-bold text-red-600">
                {inr(mine.deducted ?? mine.used)}
              </p>
            </div>

            <div className="rounded-xl bg-neutral-50 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">
                Discount applied
              </p>
              <p className="mt-0.5 text-sm font-bold text-green-700">
                {inr(mine.saved)}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 p-2.5">
              <p className="text-[10px] uppercase text-green-600">Left</p>
              <p className="mt-0.5 text-sm font-bold text-green-700">
                {inr(mine.remaining)}
              </p>
            </div>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Credit used is what was drawn from your prepaid balance; discount
            applied is the benefit you received on those bills.
          </p>

          <h3 className="mt-4 text-sm font-bold">Where it was used</h3>

          {!historyRows.length ? (
            <p className="mt-2 text-sm text-muted-foreground">Nothing redeemed yet.</p>
          ) : (
            <div className="mt-2 space-y-2.5">
              {historyRows.map((entry) => (
                <Link
                  key={entry.id}
                  href={getTenantUrl(slug, `/account/order/${entry.orderId}`)}
                  className="block rounded-xl bg-neutral-50 p-3 hover:bg-neutral-100"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-medium">
                      {(entry.itemsUsed || []).map((item) => item.name).filter(Boolean).join(", ") ||
                        (entry.type === "booking" ? "Booking" : "Order")}
                    </p>

                    <div className="shrink-0 text-right">
                      <span className="block text-sm font-bold text-green-700">
                        {inr(entry.discountAmount)} discount
                      </span>
                      {Number(entry.balanceDraw) > 0 && (
                        <span className="mt-0.5 block text-[10px] font-semibold text-red-600">
                          {inr(entry.balanceDraw)} from balance
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-1 text-[10px] uppercase text-muted-foreground">
                    {entry.type} · {formatDate(entry.createdAt)}
                  </p>
                </Link>
              ))}

              <AccountPager pagination={historyPagination} itemLabel="entries" />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

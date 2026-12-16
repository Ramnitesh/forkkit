"use client";

/*
 * One membership on the account page: what is left, then benefits, usage and,
 * for a shared run, the members - one section at a time.
 */

import Link from "next/link";
import { BadgeCheck, CheckCircle2, ChevronLeft } from "lucide-react";

import { useClientPagination } from "@/components/common/use-client-pagination";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { Card } from "@/components/ui/card";
import { getTenantUrl } from "@/lib/business/navigation";

import { AccountPager } from "./account-pager";
import { inr, formatDate, memberLabel } from "./format";

export default function MembershipView({ slug, mine, section, onSection, onBack }) {
  const { primary } = useTenantTheme();
  const shared = mine.sharedRun;
  const active = mine.status === "active";
  const due = Number((mine.isShared ? shared?.groupDue : mine.due) || 0);
  const leftPercent =
    mine.paid > 0 ? Math.max(0, Math.min(100, (mine.remaining / mine.paid) * 100)) : 0;

  const { pageRows: memberRows, pagination: memberPagination } =
    useClientPagination(shared?.members || [], mine.id, 5);

  const { pageRows: activityRows, pagination: activityPagination } =
    useClientPagination(shared?.activity || [], mine.id, 5);

  const { pageRows: historyRows, pagination: historyPagination } =
    useClientPagination(mine.history || [], mine.id, 5);

  const sections = [
    ["benefits", "Benefits"],
    ["usage", "Usage"],
    ...(shared ? [["members", `Members (${shared.memberCount})`]] : []),
  ];
  const current = sections.some(([key]) => key === section) ? section : "benefits";

  return (
    <div className="space-y-4">
      {onBack ? (
        <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm font-semibold">
          <ChevronLeft className="h-4 w-4" />
          All memberships
        </button>
      ) : null}

      <Card className="border-amber-200 bg-amber-50 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="break-words font-bold text-amber-900">
              {mine.planName}
              {active ? null : (
                <span className="ml-2 rounded-full bg-neutral-200 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                  {mine.status}
                </span>
              )}
            </p>
            <p className="text-xs text-amber-700">valid till {formatDate(mine.expiresAt)}</p>
            {shared?.groupName ? (
              <p className="mt-1 text-xs font-semibold text-amber-800">Shared · {shared.groupName}</p>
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

        {mine.isShared && active ? (
          <Link
            href={getTenantUrl(slug, "/membership")}
            className="mt-3 inline-block text-xs font-bold text-amber-900 underline underline-offset-2"
          >
            Top up your share
          </Link>
        ) : null}
      </Card>

      <div role="tablist" aria-label="Membership sections" className="flex gap-5 border-b">
        {sections.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={current === key}
            onClick={() => onSection(key)}
            className={`border-b-2 px-1 py-2.5 text-sm font-semibold ${current === key ? "" : "border-transparent text-muted-foreground"}`}
            style={current === key ? { color: primary, borderColor: primary } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      {current === "benefits" && (
        <Card className="space-y-3 p-5">
          <p className="text-sm font-semibold">
            {mine.discountPercent}% off
            {mine.applicableNames?.length ? " eligible items" : " every order & booking"}
          </p>
          {mine.usesRemaining !== null && (
            <p className="rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">
              {mine.usesRemaining} use{mine.usesRemaining === 1 ? "" : "s"} remaining
            </p>
          )}
          {Array.isArray(mine.benefits) && mine.benefits.length > 0 ? (
            <ul className="space-y-1">
              {mine.benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-1.5 text-sm">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
                  {benefit}
                </li>
              ))}
            </ul>
          ) : null}
          {Array.isArray(mine.applicableNames) && mine.applicableNames.length > 0 ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Covers: {mine.applicableNames.join(", ")}
            </p>
          ) : null}
        </Card>
      )}

      {current === "usage" && shared && (
        <Card className="p-5">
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
      )}

      {current === "usage" && !shared && (
        <Card className="p-5">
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

      {current === "members" && shared && (
        <Card className="p-5">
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
      )}
    </div>
  );
}

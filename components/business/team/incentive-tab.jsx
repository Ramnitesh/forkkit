"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, HandCoins, Target } from "lucide-react";
import StatCard from "@/components/common/stat-card";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StatusBadge from "@/components/common/status-badge";
import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import { inr } from "@/components/pos/shared/pos-utils";
import { payoutParts } from "@/lib/business/payout-methods";
import { periodLabel } from "@/lib/business/staff-incentive-math";
import { token } from "@/components/business/team/helpers";
import { KIND_LABELS, PayOutDialog, when } from "@/components/business/team/commission-tab";

/* The period a bonus row belongs to, read from its note: "Dec 2026", "Q4 2026", "21 Dec – 27 Dec 2026", or "Per item". */
const periodName = (note) => {
  const key = String(note || "").slice("incentive:".length);

  return key === "item" ? "Per item" : periodLabel(key);
};

const orderRef = (id) => `#${String(id || "").slice(0, 8).toUpperCase()}`;
const entryHref = (entry) => `/business/orders?type=all&view=pos&orderId=${encodeURIComponent(entry.orderId)}`;
const isPayout = (entry) => entry.kind === "incentive_payout";

/* Each incentive row belongs to the order it came from; a payout belongs to none. */
const forOrder = (e) =>
  isPayout(e) ? (
    <span className="text-sm font-semibold text-foreground">
      Payout{payoutParts(e.note).text ? <span className="font-normal text-muted-foreground"> · {payoutParts(e.note).text}</span> : null}
    </span>
  ) : (
    <span className="text-sm font-semibold text-foreground">
      <Link href={entryHref(e)} className="text-primary hover:underline">
        {orderRef(e.orderId)}
      </Link>
      {e.services ? ` ${e.services}` : ""}
    </span>
  );

const amountCell = (entry) => (
  <span className={`text-sm font-bold ${Number(entry.amount) < 0 ? "text-danger" : "text-success"}`}>
    {Number(entry.amount) < 0 ? "-" : "+"}
    {inr(Math.abs(Number(entry.amount)))}
  </span>
);

const columns = [
  { key: "date", header: "Date", cell: (e) => <span className="whitespace-nowrap text-sm">{when(e.createdAt)}</span> },
  { key: "what", header: "Order", cell: forOrder },
  { key: "month", header: "Period", cell: (e) => <span className="text-sm text-muted-foreground">{isPayout(e) ? "-" : periodName(e.note)}</span> },
  { key: "customer", header: "Customer", cell: (e) => <span className="text-sm text-muted-foreground">{e.customerName || "-"}</span> },
  { key: "method", header: "Paid by", cell: (e) => <span className="text-sm text-muted-foreground">{isPayout(e) ? payoutParts(e.note).method || "-" : "-"}</span> },
  {
    key: "type",
    header: "Type",
    cell: (e) => (
      <StatusBadge tone={e.kind === "earned" ? "success" : e.kind === "incentive_payout" ? "info" : "warning"}>
        {KIND_LABELS[e.kind] || e.kind}
      </StatusBadge>
    ),
  },
  { key: "amount", header: "Amount", className: "text-right", cell: amountCell },
];

function EntryCard({ e }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className="truncate">{forOrder(e)}</p>
        <p className="text-xs text-muted-foreground">
          {[when(e.createdAt), isPayout(e) ? `Paid by ${payoutParts(e.note).method || "-"}` : `Incentive · ${periodName(e.note)}`, e.customerName, KIND_LABELS[e.kind]].filter(Boolean).join(" · ")}
        </p>
      </div>
      {amountCell(e)}
    </div>
  );
}

function EntriesList({ entries }) {
  const { pageRows, pagination } = useClientPagination(entries, String(entries.length));

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      renderCard={(e) => <EntryCard e={e} />}
      pagination={pagination}
      itemLabel="entries"
      empty={{
        icon: Target,
        title: "No incentive yet",
        description: "Bonuses show here against the orders that earned them, once sales reach a target or a product with an incentive is sold. Set them in Team → Settings.",
      }}
    />
  );
}

/* Darkest grey for the first target, lightest for the last. */
const greyFor = (index, count) => `hsl(0 0% ${count > 1 ? 55 + (30 * index) / (count - 1) : 70}%)`;

/* This month's sales against every target on one bar: a grey segment per target, green as far as sales reach, a marker at each target. */
function Progress({ progress }) {
  const { sales, reached, next, scoped, slabs = [] } = progress;
  const top = slabs.length ? slabs[slabs.length - 1].target : next?.target || 1;
  const soldAt = Math.min(100, (sales / top) * 100);

  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Target className="h-3.5 w-3.5" />
          {progress.when ? progress.when[0].toUpperCase() + progress.when.slice(1) : "This month"}
          {scoped ? " · selected items" : ""}
        </p>
      </div>

      <div className="relative mt-3 pb-6">
        {/* Sales so far, sitting on the bar at the point they have reached. */}
        <div className="relative h-5">
          <span
            className={`absolute top-0 whitespace-nowrap text-xs font-bold text-primary ${soldAt < 15 ? "" : soldAt > 85 ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: `${soldAt}%` }}
          >
            {inr(sales)}
          </span>
        </div>
        {/* One segment per target, each in its own shade of grey, turning green as sales fill it. */}
        <div className="flex h-2.5 overflow-hidden rounded-full">
          {slabs.map((slab, index) => {
            const from = index ? slabs[index - 1].target : 0;
            const filled = Math.min(1, Math.max(0, (sales - from) / (slab.target - from)));

            return (
              <div
                key={slab.target}
                className="relative border-r-2 border-card last:border-r-0"
                style={{ width: `${((slab.target - from) / top) * 100}%`, backgroundColor: greyFor(index, slabs.length) }}
              >
                <div className="h-full bg-primary transition-all" style={{ width: `${filled * 100}%` }} />
              </div>
            );
          })}
        </div>

        {slabs.map((slab) => {
          const done = sales + 0.001 >= slab.target;
          const left = Math.min(100, (slab.target / top) * 100);

          return (
            <div
              key={slab.target}
              className="absolute top-5 flex -translate-x-full flex-col items-end text-right"
              style={{ left: `${left}%` }}
              title={`${inr(slab.target)} earns ${inr(slab.bonus)}`}
            >
              <span className={`h-2.5 w-0.5 ${done ? "bg-primary" : "bg-border"}`} />
              <span className={`mt-1 whitespace-nowrap text-[10px] font-semibold leading-tight ${done ? "text-primary" : "text-muted-foreground"}`}>
                {inr(slab.target)} (+{inr(slab.bonus)})
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        {next ? `${inr(next.target - sales)} more to earn ${inr(next.bonus)}.` : "Top target reached."}
      </p>
    </div>
  );
}

/* A member's incentive on its own: this month's progress, what is earned, paid out and due. */
export default function IncentiveTab({ memberId, refreshKey = 0, self = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);

  const load = useCallback(() => {
    setError("");
    fetch(self ? "/api/business/me/incentive" : `/api/business/team/${memberId}/incentive`, {
      headers: { Authorization: `Bearer ${token()}` },
    })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Failed to load incentive");
        setData(payload);
      })
      .catch((e) => setError(e.message));
  }, [memberId, self]);

  useEffect(load, [load, refreshKey]);

  if (error) return <ErrorAlert>{error}</ErrorAlert>;
  /* The incentive is worked out when the tab opens, which can take a moment. */
  if (!data) return <ListSkeleton rows={4} />;

  const { progress } = data;

  return (
    <div className="space-y-3">
      {progress?.enabled ? (
        <Progress progress={progress} />
      ) : progress?.perItem ? null : (
        <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
          {self
            ? "No incentive is set up for you right now."
            : `Incentive is off for ${progress?.role === "manager" ? "managers" : "staff"}. Turn it on in Team → Settings. What was already earned stays below.`}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard icon={Target} label="Incentive earned" value={inr(data.earned)} />
        <StatCard icon={Banknote} label="Paid out" value={inr(data.paidOut)} valueClassName={data.paidOut > 0 ? "text-success" : undefined} />
        <StatCard
          icon={HandCoins}
          label="Due"
          value={inr(data.due)}
          valueClassName={data.due > 0 ? "text-danger" : undefined}
          action={
            data.due > 0 && !self ? (
              <button
                type="button"
                onClick={() => setPaying(true)}
                className="shrink-0 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Pay out
              </button>
            ) : null
          }
        />
      </div>

      <EntriesList entries={data.entries} />

      {!self && (
        <PayOutDialog
          open={paying}
          onClose={() => setPaying(false)}
          memberId={memberId}
          due={data.due}
          onDone={load}
          path="incentive"
          title="Pay out incentive"
        />
      )}
    </div>
  );
}

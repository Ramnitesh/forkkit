"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Banknote, HandCoins, Percent, ReceiptText, Wallet } from "lucide-react";
import Modal from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import StatCard from "@/components/common/stat-card";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StatusBadge from "@/components/common/status-badge";
import ErrorAlert from "@/components/common/error-alert";
import { inr } from "@/components/pos/shared/pos-utils";
import { token } from "@/components/business/team/helpers";

const KIND_LABELS = { earned: "Earned", reversal: "Reversed", payout: "Paid out" };
const when = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
    : "-";
const orderRef = (id) => `#${String(id || "").slice(0, 8).toUpperCase()}`;

function PayOutDialog({ open, onClose, memberId, due, onDone }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setAmount(String(due));
      setNote("");
    }
  }, [open, due]);

  const value = Math.round(Number(amount) * 100) / 100;
  const invalid = !(value > 0) || value > due + 0.001;

  async function save() {
    if (invalid) {
      toast.error(`Enter an amount up to ${inr(due)}`);
      return;
    }

    try {
      const response = await fetch(`/api/business/team/${memberId}/commission`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ amount: value, note: note.trim() || undefined }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not record the payout");

      toast.success(`${inr(value)} paid out`);
      onClose();
      onDone?.();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pay out commission"
      description={`${inr(due)} is due.`}
      maxWidth="max-w-md"
      placement="center"
      onSave={save}
      saveLabel="Record payout"
      saveDisabled={invalid}
    >
      <div className="space-y-3">
        <label className="block text-xs font-semibold text-foreground">
          Amount
          <Input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-1 h-10"
          />
          <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
            A part payout keeps the rest due.
          </span>
        </label>
        <label className="block text-xs font-semibold text-foreground">
          Note (optional)
          <Input value={note} onChange={(event) => setNote(event.target.value)} className="mt-1 h-10" maxLength={300} />
        </label>
      </div>
    </Modal>
  );
}

const entryHref = (entry) =>
  `/business/orders?type=all&view=pos&orderId=${encodeURIComponent(entry.orderId)}`;

const columns = [
  { key: "date", header: "Date", cell: (e) => <span className="whitespace-nowrap text-sm">{when(e.createdAt)}</span> },
  {
    key: "service",
    header: "Service",
    cell: (e) =>
      e.services && e.orderId ? (
        <span className="text-sm font-semibold text-foreground">
          <Link href={entryHref(e)} className="text-primary hover:underline">
            {orderRef(e.orderId)}
          </Link>{" "}
          {e.services}
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">{e.note || "-"}</span>
      ),
  },
  { key: "customer", header: "Customer", cell: (e) => <span className="text-sm text-muted-foreground">{e.customerName || "-"}</span> },
  { key: "bill", header: "Bill", cell: (e) => <span className="text-sm text-muted-foreground">{e.token || "-"}</span> },
  {
    key: "type",
    header: "Type",
    cell: (e) => (
      <StatusBadge tone={e.kind === "earned" ? "success" : e.kind === "payout" ? "info" : "warning"}>
        {KIND_LABELS[e.kind] || e.kind}
      </StatusBadge>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    className: "text-right",
    cell: (e) => (
      <span className={`text-sm font-bold ${Number(e.amount) < 0 ? "text-danger" : "text-success"}`}>
        {Number(e.amount) < 0 ? "-" : "+"}
        {inr(Math.abs(Number(e.amount)))}
      </span>
    ),
  },
];

function EntryCard({ e }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        {e.services && e.orderId ? (
          <p className="truncate font-semibold text-foreground">
            <Link href={entryHref(e)} className="text-primary hover:underline">
              {orderRef(e.orderId)}
            </Link>{" "}
            {e.services}
          </p>
        ) : (
          <p className="truncate font-semibold text-foreground">{KIND_LABELS[e.kind] || e.kind}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {[when(e.createdAt), KIND_LABELS[e.kind], e.customerName, e.token ? `Bill ${e.token}` : "", e.note]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <span className={`shrink-0 font-bold ${Number(e.amount) < 0 ? "text-danger" : "text-success"}`}>
        {Number(e.amount) < 0 ? "-" : "+"}
        {inr(Math.abs(Number(e.amount)))}
      </span>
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
        icon: Percent,
        title: "No commission yet",
        description: "Commission is earned on services this member is tagged on in the POS cart, once they are paid.",
      }}
    />
  );
}

/* Commission earned on tagged services, what was paid out, and what is due. */
export default function CommissionTab({ memberId, refreshKey = 0, self = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [days, setDays] = useState(30);

  const load = useCallback(() => {
    setError("");
    fetch(self ? `/api/business/me/commission?days=${days}` : `/api/business/team/${memberId}/commission`, {
      headers: { Authorization: `Bearer ${token()}` },
    })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Failed to load commission");
        setData(payload);
      })
      .catch((e) => setError(e.message));
  }, [memberId, self, days]);

  useEffect(load, [load, refreshKey]);

  if (error) return <ErrorAlert>{error}</ErrorAlert>;
  if (!data) return null;

  const work = data.work;

  return (
    <div className="space-y-3">
      {self && work && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{days === 1 ? "Today" : `Last ${days} days`}</p>
            <div className="flex gap-1.5">
              {[1, 7, 30, 90].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDays(value)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${days === value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                >
                  {value === 1 ? "Today" : `${value} days`}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard icon={ReceiptText} label={data.labels?.records || "Services"} value={work.count} />
            <StatCard icon={Banknote} label="Billed" value={inr(work.revenue)} />
            <StatCard icon={Wallet} label="Collected" value={inr(work.collected)} />
            {work.pending > 0 && (
              <StatCard icon={Wallet} label="Pending" value={inr(work.pending)} valueClassName="text-danger" />
            )}
            <StatCard
              icon={Percent}
              label="Commission"
              value={
                work.commissionEarned === null
                  ? "Not set"
                  : `${inr(work.commissionEarned)} · ${work.commissionRate}%`
              }
            />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard icon={Percent} label="Total earned" value={inr(data.earned)} />
        <StatCard icon={Banknote} label="Paid out" value={inr(data.paidOut)} />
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

      {self && (
        <p className="text-xs text-muted-foreground">
          {data.commissionRate === null
            ? "No commission rate is set for you yet. Ask the owner."
            : `Your rate is ${data.commissionRate}% of the value of services you are tagged on, once the bill is paid. Payouts appear here when the owner records them.`}
        </p>
      )}

      <EntriesList entries={data.entries} />

      {!self && <PayOutDialog open={paying} onClose={() => setPaying(false)} memberId={memberId} due={data.due} onDone={load} />}
    </div>
  );
}

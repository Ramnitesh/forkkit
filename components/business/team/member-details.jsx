"use client";

import { useEffect, useState } from "react";
import { Banknote, Briefcase, Building2, CalendarCheck, CalendarDays, Clock, Percent, ReceiptText, Target, Wallet } from "lucide-react";
import Link from "next/link";
import DetailHeaderCard from "@/components/common/detail-header-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ListSkeleton from "@/components/common/list-skeleton";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StatCard from "@/components/common/stat-card";
import StatusBadge from "@/components/common/status-badge";
import ErrorAlert from "@/components/common/error-alert";
import { inr } from "@/components/pos/shared/pos-utils";
import { normalizePhone } from "@/lib/core/phone";
import { DAY_LABELS } from "@/components/business/team/constants";
import { token } from "@/components/business/team/helpers";
import CommissionTab from "@/components/business/team/commission-tab";
import IncentiveTab from "@/components/business/team/incentive-tab";

const PERIODS = [
  [1, "Today"],
  [7, "7 days"],
  [30, "30 days"],
  [90, "90 days"],
];

const PAY_TONES = { paid: "success", unpaid: "danger" };
const when = (v) => (v ? new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "-");

function Header({ member, outletName, actions, onEditAccess }) {
  const roleName = member.role === "manager" ? "Manager" : "Staff member";
  /* The job title when there is one, else the role: each is said once. */
  const accessText = member.role === "manager" ? "Full access" : `${(member.permissions || []).length} permissions`;
  /* The permission count opens the edit popup, where the permissions are changed. */
  const access =
    onEditAccess && member.role !== "manager" ? (
      <button type="button" onClick={onEditAccess} className="font-semibold underline-offset-2 hover:underline">
        {accessText}
      </button>
    ) : (
      accessText
    );
  const meta = [outletName, normalizePhone(member.phone), member.email].filter(Boolean);
  return (
    <DetailHeaderCard
      label={member.responsibility || roleName}
      title={member.name || "Unnamed"}
      lines={[
        {
          icon: Briefcase,
          text: (
            <>
              {member.responsibility ? `${roleName} · ` : ""}
              {access}
            </>
          ),
        },
        { icon: CalendarDays, text: [`Joined ${when(member.createdAt)}`, ...meta].join(" · ") },
      ]}
      status={
        <StatusBadge tone={member.isActive === false ? "danger" : "success"}>
          {member.isActive === false ? "Deactivated" : "Active"}
        </StatusBadge>
      }
      actions={actions}
    />
  );
}

function AttendanceTab({ att }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <StatCard icon={CalendarCheck} label="Present" value={att.present} />
      <StatCard icon={Clock} label="Late" value={att.late} />
      <StatCard icon={CalendarCheck} label="Absent" value={att.absent} valueClassName={att.absent ? "text-danger" : undefined} />
      <StatCard icon={CalendarCheck} label="Leave" value={att.leave} />
      <StatCard icon={Clock} label="Hours worked" value={`${att.hours}h`} />
    </div>
  );
}

function ShiftsTab({ shifts }) {
  if (!shifts.length) return <p className="text-sm text-muted-foreground">No shifts set.</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {shifts.map((s) => (
        <StatusBadge key={s.id} tone="info">
          {DAY_LABELS[s.dayOfWeek]} {s.startTime}–{s.endTime}
        </StatusBadge>
      ))}
    </div>
  );
}

const whenTime = (v) =>
  v
    ? new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
    : "-";
const orderRef = (id) => `#${String(id || "").slice(0, 8).toUpperCase()}`;

const orderHref = (id) => `/business/orders?type=all&view=pos&orderId=${encodeURIComponent(id)}`;

const itemsText = (r) =>
  r.items.map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(", ") || r.mode || "Record";

const payLabel = (r) =>
  String(r.paymentStatus).toLowerCase() === "unpaid" && r.collected > 0 ? `Part ${inr(r.collected)}` : r.paymentStatus;

const recordColumns = (labels) => [
  { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap text-sm">{whenTime(r.scheduledAt || r.createdAt)}</span> },
  { key: "what", header: labels.records, cell: (r) => (
      <span className="text-sm font-semibold text-foreground">
        <Link href={orderHref(r.id)} className="text-primary hover:underline">
          {orderRef(r.id)}
        </Link>{" "}
        {itemsText(r)}
      </span>
    ),
  },
  { key: "client", header: "Customer", cell: (r) => <span className="text-sm text-muted-foreground">{r.customerName || "-"}</span> },
  { key: "total", header: "Amount", className: "text-right", cell: (r) => <span className="text-sm font-bold">{inr(r.total)}</span> },
  {
    key: "payment",
    header: "Payment",
    cell: (r) => (
      <span className="flex flex-col items-start gap-0.5">
        <StatusBadge tone={PAY_TONES[String(r.paymentStatus).toLowerCase()] || "warning"} className="capitalize">
          {payLabel(r)}
        </StatusBadge>
        {r.paymentMethod ? <span className="text-xs capitalize text-muted-foreground">{r.paymentMethod}</span> : null}
      </span>
    ),
  },
];

function RecordCard({ r }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        <p className="truncate font-semibold text-foreground">
          <Link href={orderHref(r.id)} className="text-primary hover:underline">
            {orderRef(r.id)}
          </Link>{" "}
          {itemsText(r)}
        </p>
        <p className="text-xs text-muted-foreground">
          {whenTime(r.scheduledAt || r.createdAt)}
          {r.customerName ? ` · ${r.customerName}` : ""}
          {r.paymentMethod ? ` · ${r.paymentMethod}` : ""}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-bold text-foreground">{inr(r.total)}</p>
        <StatusBadge tone={PAY_TONES[String(r.paymentStatus).toLowerCase()] || "warning"} className="capitalize">
          {payLabel(r)}
        </StatusBadge>
      </div>
    </div>
  );
}

function Records({ data }) {
  const { labels } = data;
  const { pageRows, pagination } = useClientPagination(data.records, String(data.days));
  return (
    <DataList
      columns={recordColumns(labels)}
      rows={pageRows}
      renderCard={(r) => <RecordCard r={r} />}
      pagination={pagination}
      itemLabel={labels.records.toLowerCase()}
      empty={{ icon: ReceiptText, title: `No ${labels.records.toLowerCase()} in this period`, description: "Nothing was assigned to this member." }}
    />
  );
}

export default function MemberDetails({ memberId, actions = null, refreshKey = 0, onEditAccess = null }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    setError("");
    fetch(`/api/business/team/${memberId}/details?days=${days}`, {
      headers: { Authorization: `Bearer ${token()}` },
      signal: ctrl.signal,
    })
      .then(async (res) => {
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || "Failed to load details");
        setData(payload);
      })
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctrl.abort();
  }, [memberId, days, refreshKey]);

  const work = data?.work;
  const att = data?.attendance?.summary;
  const labels = data?.labels;

  const trigger = "min-w-0 flex-1 gap-1.5 px-2 text-xs sm:flex-none sm:text-sm";

  return (
    <div className="w-full min-w-0">
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {!data && !error && <ListSkeleton />}
      {data && (
        <>
          <Header member={data.member} outletName={data.outletName} actions={actions} onEditAccess={onEditAccess} />

          <div className="mt-6 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{days === 1 ? "Today" : `Last ${days} days`}</p>
            <div className="flex gap-1.5">
              {PERIODS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDays(value)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${days === value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard icon={ReceiptText} label={labels.records} value={work.count} />
            <StatCard icon={Banknote} label="Billed" value={inr(work.revenue)} />
            <StatCard icon={Wallet} label="Collected" value={inr(work.collected)} />
            {work.pending > 0 && <StatCard icon={Wallet} label="Pending" value={inr(work.pending)} valueClassName="text-danger" />}
            <StatCard
              icon={Percent}
              label="Commission"
              value={work.commissionEarned === null ? "Not set" : `${inr(work.commissionEarned)} · ${work.commissionRate}%`}
            />
          </div>

          {data.outlet && (
            <div className="mt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Outlet · {data.outlet.outletName}</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <StatCard icon={Building2} label="Outlet revenue" value={inr(data.outlet.revenue)} hint={`${data.outlet.orders} ${labels.records.toLowerCase()}`} />
                <StatCard icon={Percent} label="Outlet commission" value={`${inr(data.outlet.commissionEarned)} · ${data.outlet.rate}%`} />
              </div>
            </div>
          )}

          <Tabs defaultValue="work" className="mt-6">
            <TabsList aria-label="Team member sections" className="flex h-auto w-full sm:inline-flex sm:w-auto">
              <TabsTrigger value="work" className={trigger}>
                <ReceiptText className="hidden h-4 w-4 sm:block" />
                <span className="truncate">{labels.records} &amp; Payments</span>
              </TabsTrigger>
              <TabsTrigger value="commission" className={trigger}>
                <Percent className="hidden h-4 w-4 sm:block" />
                <span className="truncate">Commission</span>
              </TabsTrigger>
              <TabsTrigger value="incentive" className={trigger}>
                <Target className="hidden h-4 w-4 sm:block" />
                <span className="truncate">Incentive</span>
              </TabsTrigger>
              <TabsTrigger value="attendance" className={trigger}>
                <CalendarCheck className="hidden h-4 w-4 sm:block" />
                <span className="truncate">Attendance</span>
              </TabsTrigger>
              <TabsTrigger value="shifts" className={trigger}>
                <Clock className="hidden h-4 w-4 sm:block" />
                <span className="truncate">Shifts</span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="work" className="mt-3">
              <Records data={data} />
            </TabsContent>
            <TabsContent value="commission" className="mt-3">
              <CommissionTab memberId={memberId} refreshKey={refreshKey} />
            </TabsContent>
            <TabsContent value="incentive" className="mt-3">
              <IncentiveTab memberId={memberId} refreshKey={refreshKey} />
            </TabsContent>
            <TabsContent value="attendance" className="mt-3">
              <AttendanceTab att={att} />
            </TabsContent>
            <TabsContent value="shifts" className="mt-3">
              <ShiftsTab shifts={data.shifts} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}

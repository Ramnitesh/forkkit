"use client";

/* Usage history, linked payments and shares of one membership: tabs over standard paged lists. */

import { useRouter } from "next/navigation";
import { IndianRupee, ReceiptText, ShoppingBag, Users, Wallet } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { formatMembershipDate, inr } from "../utils";
import PaymentHistory from "./payment-history";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

const muted = (value) => <span className="text-muted-foreground">{value}</span>;
const money = (value) => <span className="tabular-nums text-foreground">{inr(value)}</span>;
/* Credit below zero is overdrawn. */
const signed = (value) => (Number(value) < 0 ? `−${inr(Math.abs(value))}` : inr(value));
const balanceTone = (value) => (Number(value) < 0 ? "text-danger" : Number(value) > 0 ? "text-success" : "text-muted-foreground");
const PAYMENT_KIND = { enrol: "Paid on joining", due: "Due collected", topup: "Credit added", earlier: "Paid earlier" };
const PAYMENT_TYPE = { wallet: "from wallet", manual: "cash / UPI" };
const isPayment = (entry) => entry.entryType === "payment";
const paymentNote = (entry) => [PAYMENT_KIND[entry.kind] || "Payment", PAYMENT_TYPE[entry.paymentType]].filter(Boolean).join(" · ");
/* The bill is stored after the discount. */
const beforeDiscount = (entry) => Number(entry.totalAmount || 0) + Number(entry.discountAmount || 0);
const orderRef = (id) => `#${String(id || "—").slice(-8).toUpperCase()}`;
const itemsText = (items) =>
  (Array.isArray(items) ? items : [])
    .map((item) => (item.qty > 1 ? `${item.qty}× ${item.name || "item"}` : item.name || "item"))
    .join(", ");

export function UsageList({ usage, orderDetailsHref, balanceLabel = "Credit balance" }) {
  const router = useRouter();
  const rows = (usage.usages || []).map((entry, index) => ({ ...entry, rowId: `${entry.entryType}-${entry.id ?? index}` }));
  const { pageRows, pagination } = useClientPagination(rows, "", 10);
  /* Names only where the list mixes members: a group view, not one member's own. */
  const mixed = new Set(rows.map((row) => row.customerName).filter(Boolean)).size > 1;
  const who = (entry) => (mixed && entry.customerName ? `${entry.customerName} · ` : "");
  const paid = (entry) => <span className="font-semibold tabular-nums text-success">+{inr(entry.amount)}</span>;
  const kind = (entry) => (entry.type === "booking" ? "Booking" : "Order");

  const columns = [
    { key: "date", header: "Date", cell: (e) => muted(formatMembershipDate(e.createdAt)) },
    {
      key: "ref",
      header: "Order",
      cell: (e) =>
        isPayment(e) ? (
          <span className="font-medium text-success">
            {who(e)}Payment received
          </span>
        ) : (
          <span className="font-medium text-foreground">
            {who(e)}
            {kind(e)} <span className="text-blue-600">{orderRef(e.orderId)}</span>
          </span>
        ),
    },
    { key: "items", header: "Items", cell: (e) => muted(isPayment(e) ? paymentNote(e) : itemsText(e.itemsUsed) || "—") },
    { key: "paid", header: "Paid", className: "text-right", cell: (e) => (isPayment(e) ? paid(e) : muted("—")) },
    { key: "gross", header: "Before discount", className: "text-right", cell: (e) => (isPayment(e) ? muted("—") : money(beforeDiscount(e))) },
    {
      key: "discount",
      header: "Discount",
      className: "text-right",
      cell: (e) => (isPayment(e) ? muted("—") : <span className="font-semibold tabular-nums text-success">{inr(e.discountAmount)}</span>),
    },
    { key: "bill", header: "Bill", className: "text-right", cell: (e) => (isPayment(e) ? muted("—") : money(e.totalAmount)) },
    {
      key: "balance",
      header: balanceLabel,
      className: "text-right",
      cell: (e) => (
        <span className="block leading-tight">
          <span className={`font-semibold tabular-nums ${balanceTone(e.balanceAfter)}`}>{signed(e.balanceAfter)}</span>
          <span className="block text-[11px] text-muted-foreground">from {signed(e.balanceBefore)}</span>
        </span>
      ),
    },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      rowKey="rowId"
      itemLabel="entries"
      empty={{ icon: ShoppingBag, title: "No benefits used yet." }}
      pagination={pagination}
      onRowClick={(e) => router.push(orderDetailsHref(e.orderId))}
      isRowClickable={(e) => Boolean(e.orderId)}
      renderCard={(e) =>
        isPayment(e) ? (
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-success">{who(e)}Payment received</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formatMembershipDate(e.createdAt)} · {paymentNote(e)}
                </p>
              </div>
              <p className="shrink-0 text-sm">{paid(e)}</p>
            </div>
            <p className="mt-1.5 flex items-center justify-between gap-3 rounded-lg bg-muted px-2.5 py-1.5 text-xs">
              <span className="text-muted-foreground">{balanceLabel}</span>
              <span>
                <span className="text-muted-foreground">{signed(e.balanceBefore)} → </span>
                <span className={`font-semibold tabular-nums ${balanceTone(e.balanceAfter)}`}>{signed(e.balanceAfter)}</span>
              </span>
            </p>
          </div>
        ) : (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {who(e)}
                {kind(e)} <span className="text-blue-600">{orderRef(e.orderId)}</span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{formatMembershipDate(e.createdAt)}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-semibold tabular-nums">{inr(e.totalAmount)}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">bill</p>
            </div>
          </div>
          {itemsText(e.itemsUsed) && <p className="mt-1.5 truncate text-xs text-muted-foreground">{itemsText(e.itemsUsed)}</p>}
          <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
            <span className="text-muted-foreground">{inr(beforeDiscount(e))} before discount</span>
            <span className="font-semibold text-success">{inr(e.discountAmount)} discount</span>
          </div>
          <p className="mt-1.5 flex items-center justify-between gap-3 rounded-lg bg-muted px-2.5 py-1.5 text-xs">
            <span className="text-muted-foreground">{balanceLabel}</span>
            <span>
              <span className="text-muted-foreground">{signed(e.balanceBefore)} → </span>
              <span className={`font-semibold tabular-nums ${balanceTone(e.balanceAfter)}`}>{signed(e.balanceAfter)}</span>
            </span>
          </p>
        </div>
        )
      }
    />
  );
}

function PaymentsList({ usage }) {
  const rows = (usage.payments || []).map((payment, index) => ({ ...payment, rowId: `${payment.createdAt || "p"}-${index}` }));
  const { pageRows, pagination } = useClientPagination(rows, "", 10);
  const amount = (p) => (
    <span className={`font-semibold tabular-nums ${p.type === "credit" ? "text-success" : "text-danger"}`}>
      {p.type === "credit" ? "+" : "−"}
      {inr(p.amount)}
    </span>
  );

  const columns = [
    { key: "date", header: "Date", cell: (p) => muted(formatMembershipDate(p.createdAt)) },
    { key: "reason", header: "Description", cell: (p) => <span className="font-medium text-foreground">{p.reason || p.type}</span> },
    { key: "type", header: "Type", cell: (p) => <span className="capitalize text-foreground">{p.type}</span> },
    { key: "amount", header: "Amount", className: "text-right", cell: amount },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      rowKey="rowId"
      itemLabel="payments"
      empty={{ icon: Wallet, title: "No wallet payments recorded." }}
      pagination={pagination}
      renderCard={(p) => (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{p.reason || p.type}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{formatMembershipDate(p.createdAt)}</p>
          </div>
          <p className="shrink-0 text-sm">{amount(p)}</p>
        </div>
      )}
    />
  );
}

function SharesList({ usage }) {
  const rows = (usage.shares || []).map((share, index) => ({ ...share, rowId: share.membershipId ?? index }));
  const { pageRows, pagination } = useClientPagination(rows, "", 10);
  const name = (s) => s.customerName || s.customerPhone;
  const status = (s) => <StatusBadge tone={s.status === "active" ? "success" : "neutral"} className="capitalize">{s.status}</StatusBadge>;

  const columns = [
    { key: "member", header: "Member", cell: (s) => <span className="font-medium text-foreground">{name(s)}</span> },
    { key: "paid", header: "Paid", className: "text-right", cell: (s) => money(s.contributed) },
    { key: "used", header: "Used", className: "text-right", cell: (s) => money(s.used) },
    {
      key: "saved",
      header: "Discount",
      className: "text-right",
      cell: (s) => <span className="tabular-nums text-success">{inr(s.saved)}</span>,
    },
    { key: "left", header: "Left", className: "text-right", cell: (s) => money(s.remaining) },
    { key: "status", header: "Status", cell: status },
  ];

  return (
    <DataList
      columns={columns}
      rows={pageRows}
      rowKey="rowId"
      itemLabel="members"
      empty={{ icon: Users, title: "No members yet." }}
      pagination={pagination}
      renderCard={(s) => (
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-medium text-foreground">{name(s)}</p>
            {status(s)}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>Paid {inr(s.contributed)}</span>
            <span>Used {inr(s.used)}</span>
            <span>Disc. {inr(s.saved)}</span>
            <span>Left {inr(s.remaining)}</span>
          </div>
        </div>
      )}
    />
  );
}

export default function UsageTabs({ usage, orderDetailsHref }) {
  const walletEnabled = useWalletEnabled();
  const trigger = "min-w-0 flex-1 gap-1.5 px-2 text-xs sm:flex-none sm:text-sm";
  return (
    <Tabs defaultValue="usage" className="mt-6">
      <TabsList aria-label="Membership sections" className="flex h-auto w-full sm:inline-flex sm:w-auto">
        <TabsTrigger value="usage" className={trigger}>
          <ReceiptText className="hidden h-4 w-4 sm:block" />
          <span className="truncate">Usage History</span>
        </TabsTrigger>
        <TabsTrigger value="paid" className={trigger}>
          <IndianRupee className="hidden h-4 w-4 sm:block" />
          <span className="truncate">Payment History</span>
        </TabsTrigger>
        {walletEnabled && (
          <TabsTrigger value="payments" className={trigger}>
            <Wallet className="hidden h-4 w-4 sm:block" />
            <span className="truncate">Wallet Payments</span>
          </TabsTrigger>
        )}
        {usage.isShared && (
          <TabsTrigger value="shares" className={trigger}>
            <Users className="hidden h-4 w-4 sm:block" />
            <span className="truncate">Shares</span>
          </TabsTrigger>
        )}
      </TabsList>
      <TabsContent value="usage" className="mt-3">
        <UsageList usage={usage} orderDetailsHref={orderDetailsHref} />
      </TabsContent>
      <TabsContent value="paid" className="mt-3">
        <PaymentHistory usage={usage} />
      </TabsContent>
      {walletEnabled && (
        <TabsContent value="payments" className="mt-3">
        <PaymentsList usage={usage} />
      </TabsContent>
      )}
      {usage.isShared && (
        <TabsContent value="shares" className="mt-3">
          <SharesList usage={usage} />
        </TabsContent>
      )}
    </Tabs>
  );
}

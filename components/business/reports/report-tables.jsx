"use client";

import { BarChart3, CreditCard, IndianRupee, ShoppingBag, UserRound } from "lucide-react";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StatCard from "@/components/common/stat-card";
import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import { inr } from "@/components/business/wallet/wallet-format";

const right = "text-right tabular-nums";
const METHOD_LABELS = { cash: "Cash", upi: "UPI", card: "Card", wallet: "Wallet", membership: "Membership", outstanding: "On account", other: "Other" };

/* A report's list, ten rows to a page. The page goes back to the first when the figures change. */
function PagedList({ rows, resetKey, ...props }) {
  const { pageRows, pagination } = useClientPagination(rows, resetKey);

  return <DataList rows={pageRows} pagination={pagination} {...props} />;
}

function Frame({ state, children }) {
  if (state.loading && !state.data) return <ListSkeleton />;
  if (state.error) return <ErrorAlert>{state.error}</ErrorAlert>;

  return children(state.data);
}

export function SalesReport({ state }) {
  return (
    <Frame state={state}>
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <StatCard icon={IndianRupee} label="Revenue (completed)" value={inr(data.revenue)} />
            <StatCard icon={ShoppingBag} label="Records" value={data.orders} />
            <StatCard icon={BarChart3} label="Completed" value={data.completed} />
            <StatCard icon={IndianRupee} label="Average bill" value={inr(data.average)} />
          </div>

          <h3 className="text-sm font-semibold">By day</h3>
          <PagedList
            rowKey="day"
            rows={data.byDay}
            resetKey={`day|${data.byDay.length}|${data.revenue}`}
            itemLabel="days"
            columns={[
              { key: "day", header: "Day", cell: (r) => <span className="font-medium">{r.day}</span> },
              { key: "orders", header: "Records", className: right, cell: (r) => r.orders },
              { key: "revenue", header: "Revenue", className: right, cell: (r) => inr(r.revenue) },
            ]}
            empty={{ icon: BarChart3, title: "No sales in this period" }}
          />

          <h3 className="text-sm font-semibold">Top items</h3>
          <PagedList
            rowKey="name"
            rows={data.topItems}
            resetKey={`item|${data.topItems.length}|${data.revenue}`}
            itemLabel="items"
            columns={[
              { key: "name", header: "Item", cell: (r) => <span className="font-medium">{r.name}</span> },
              { key: "qty", header: "Qty", className: right, cell: (r) => r.qty },
              { key: "revenue", header: "Revenue", className: right, cell: (r) => inr(r.revenue) },
            ]}
            empty={{ icon: ShoppingBag, title: "No items sold in this period" }}
          />
        </div>
      )}
    </Frame>
  );
}

export function PaymentsReport({ state }) {
  return (
    <Frame state={state}>
      {(data) => (
        <div className="space-y-4">
          <StatCard icon={CreditCard} label="Total received" value={inr(data.total)} />
          <PagedList
            rowKey="method"
            rows={data.methods}
            resetKey={`method|${data.total}`}
            itemLabel="methods"
            columns={[
              { key: "method", header: "Method", cell: (r) => <span className="font-medium">{METHOD_LABELS[r.method] || r.method}</span> },
              { key: "count", header: "Payments", className: right, cell: (r) => r.count },
              { key: "amount", header: "Amount", className: right, cell: (r) => inr(r.amount) },
            ]}
            empty={{ icon: CreditCard, title: "No payments in this period" }}
          />
        </div>
      )}
    </Frame>
  );
}

export function StaffReport({ state }) {
  return (
    <Frame state={state}>
      {(data) => (
        <PagedList
          rowKey="name"
          rows={data.staff}
          resetKey={`staff|${data.staff.length}`}
          itemLabel="staff"
          columns={[
            { key: "name", header: "Staff", cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: "orders", header: "Records", className: right, cell: (r) => r.orders },
            { key: "revenue", header: "Revenue", className: right, cell: (r) => inr(r.revenue) },
            { key: "commission", header: "Commission", className: right, cell: (r) => inr(r.commission) },
          ]}
          empty={{ icon: UserRound, title: "No staff activity in this period" }}
        />
      )}
    </Frame>
  );
}

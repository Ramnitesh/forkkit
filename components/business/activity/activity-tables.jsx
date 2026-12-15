"use client";

/* The activity lists: one table per tab, paged like the other business lists. */

import { Activity as ActivityIcon, Eye, LogIn, MousePointerClick, ShieldAlert } from "lucide-react";
import DataList from "@/components/common/data-list";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { DeviceIcon, fmt, shortHost } from "./activity-format";

const muted = (value) => <span className="text-muted-foreground">{value}</span>;

function Table({ columns, rows, rowKey, itemLabel, empty }) {
  const { pageRows, pagination } = useClientPagination(rows);

  return <DataList columns={columns} rows={pageRows} rowKey={rowKey} itemLabel={itemLabel} pagination={pagination} empty={empty} />;
}

export function LoginsTable({ rows }) {
  return (
    <Table
      rows={rows}
      rowKey="id"
      itemLabel="logins"
      empty={{ icon: LogIn, title: "No logins in this range." }}
      columns={[
        { key: "customer", header: "Customer", cell: (r) => <span className="font-medium text-foreground">{r.customerName || "Unnamed customer"}</span> },
        { key: "phone", header: "Phone", cell: (r) => muted(r.phone || "-") },
        { key: "time", header: "Time", className: "text-right", cell: (r) => muted(fmt(r.createdAt)) },
      ]}
    />
  );
}

export function FailedTable({ rows }) {
  return (
    <Table
      rows={rows}
      rowKey="id"
      itemLabel="attempts"
      empty={{ icon: ShieldAlert, title: "No failed attempts in this range." }}
      columns={[
        { key: "phone", header: "Phone", cell: (r) => <span className="font-medium text-foreground">{r.phone || "Unknown number"}</span> },
        { key: "reason", header: "Reason", cell: (r) => muted(r.reason || "Verification failed") },
        { key: "time", header: "Time", className: "text-right", cell: (r) => muted(fmt(r.createdAt)) },
      ]}
    />
  );
}

export function VisitorsTable({ rows }) {
  return (
    <Table
      rows={rows}
      rowKey="visitorId"
      itemLabel="visitors"
      empty={{ icon: Eye, title: "No storefront visits yet." }}
      columns={[
        {
          key: "visitor",
          header: "Visitor",
          cell: (r) => (
            <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
              <span className="text-muted-foreground">
                <DeviceIcon device={r.device} />
              </span>
              <span className="truncate">
                {r.customerId ? r.customerName || r.customerPhone || "Logged-in customer" : "Anonymous visitor"}
              </span>
            </span>
          ),
        },
        { key: "phone", header: "Phone", cell: (r) => muted(r.customerId && r.customerPhone ? r.customerPhone : "-") },
        { key: "path", header: "Last page", cell: (r) => muted(r.path || "/") },
        { key: "time", header: "Time", className: "text-right", cell: (r) => muted(fmt(r.createdAt)) },
      ]}
    />
  );
}

export function PagesTable({ rows }) {
  return (
    <Table
      rows={rows}
      rowKey="path"
      itemLabel="pages"
      empty={{ icon: MousePointerClick, title: "No page data yet." }}
      columns={[
        { key: "path", header: "Page", cell: (r) => <span className="break-all font-medium text-foreground">{r.path}</span> },
        { key: "views", header: "Views", className: "text-right", cell: (r) => <span className="tabular-nums">{r.views}</span> },
        { key: "visitors", header: "Visitors", className: "text-right", cell: (r) => <span className="tabular-nums">{r.visitors}</span> },
      ]}
    />
  );
}

export function SourcesTable({ rows }) {
  return (
    <Table
      rows={rows}
      rowKey="referrer"
      itemLabel="sources"
      empty={{ icon: ActivityIcon, title: "No referrer data yet." }}
      columns={[
        { key: "source", header: "Source", cell: (r) => <span className="break-all font-medium text-foreground">{shortHost(r.referrer)}</span> },
        { key: "hits", header: "Visits", className: "text-right", cell: (r) => <span className="tabular-nums">{r.hits}</span> },
      ]}
    />
  );
}

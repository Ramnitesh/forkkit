"use client";

/* The traffic breakdowns: one paged table per tab. */

import {
  CalendarDays,
  Eye,
  Globe,
  Lightbulb,
  Megaphone,
  Search,
  Store,
  Target,
  Tags,
} from "lucide-react";
import DataList from "@/components/common/data-list";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useClientPagination } from "@/components/common/use-client-pagination";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { templateLabel } from "@/components/platform/analytics/constants";
import { shortDate } from "@/components/platform/analytics/format";

const num = (value) => Number(value || 0).toLocaleString("en-IN");
const muted = (value) => <span className="text-muted-foreground">{value}</span>;
const right = "text-right";

function PagedTable({ columns, rows, rowKey, itemLabel, empty }) {
  const { pageRows, pagination } = useClientPagination(rows);

  return <DataList columns={columns} rows={pageRows} rowKey={rowKey} itemLabel={itemLabel} pagination={pagination} empty={empty} />;
}

export default function TrafficTabs({ traffic, topStores, topPages, templates, topCountries, sourceConversion, attention }) {
  const daily = (traffic?.daily || []).slice().reverse();
  const sources = (traffic?.sources || []).map((item) => ({
    ...item,
    id: `${item.source}-${item.medium || ""}-${item.campaign || ""}`,
  }));
  const interest = attention?.featureInterest || [];

  const dailyCount = (key, header) => ({ key, header, className: right, cell: (day) => num(day[key]) });

  const tabs = [
    {
      value: "daily",
      label: "Daily activity",
      icon: CalendarDays,
      node: (
        <PagedTable
          rows={daily}
          rowKey="date"
          itemLabel="days"
          empty={{ icon: CalendarDays, title: "No activity in this period" }}
          columns={[
            { key: "date", header: "Date", cell: (day) => <span className="font-medium text-foreground">{shortDate(day.date)}</span> },
            dailyCount("views", "Views"),
            dailyCount("visitors", "Visitors"),
            dailyCount("signupAttempts", "Signups"),
            dailyCount("activeTenants", "Active tenants"),
            dailyCount("tenantEvents", "Tenant events"),
            dailyCount("tenantLogins", "Logins"),
          ]}
        />
      ),
    },
    {
      value: "stores",
      label: "Top stores",
      icon: Store,
      node: (
        <PagedTable
          rows={topStores}
          rowKey="slug"
          itemLabel="stores"
          empty={{ icon: Store, title: "No storefront views yet." }}
          columns={[
            {
              key: "store",
              header: "Store",
              cell: (store) => (
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{store.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    <StoreSlugLink slug={store.slug} />
                  </div>
                </div>
              ),
            },
            { key: "type", header: "Type", cell: (store) => muted(templateLabel(store.template)) },
            { key: "views", header: "Views", className: right, cell: (store) => <span className="font-semibold">{num(store.views)}</span> },
            { key: "visitors", header: "Unique visitors", className: right, cell: (store) => num(store.visitors) },
          ]}
        />
      ),
    },
    {
      value: "pages",
      label: "Top pages",
      icon: Eye,
      node: (
        <PagedTable
          rows={topPages.map((page) => ({ ...page, id: `${page.path}-${page.views}` }))}
          rowKey="id"
          itemLabel="pages"
          empty={{ icon: Eye, title: "No page views yet." }}
          columns={[
            { key: "path", header: "Page", cell: (page) => <span className="break-all font-mono text-xs text-muted-foreground">{page.path}</span> },
            { key: "views", header: "Views", className: right, cell: (page) => <span className="font-semibold">{num(page.views)}</span> },
          ]}
        />
      ),
    },
    {
      value: "types",
      label: "Storefront types",
      icon: Tags,
      node: (
        <PagedTable
          rows={templates}
          rowKey="template"
          itemLabel="types"
          empty={{ icon: Tags, title: "No data yet." }}
          columns={[
            { key: "template", header: "Storefront type", cell: (item) => <span className="font-medium text-foreground">{templateLabel(item.template)}</span> },
            { key: "views", header: "Views", className: right, cell: (item) => <span className="font-semibold">{num(item.views)}</span> },
          ]}
        />
      ),
    },
    {
      value: "countries",
      label: "Top countries",
      icon: Globe,
      node: (
        <PagedTable
          rows={topCountries}
          rowKey="country"
          itemLabel="countries"
          empty={{ icon: Globe, title: "No geo data yet." }}
          columns={[
            { key: "country", header: "Country", cell: (item) => <span className="font-medium text-foreground">{item.country}</span> },
            { key: "views", header: "Views", className: right, cell: (item) => <span className="font-semibold">{num(item.views)}</span> },
            { key: "visitors", header: "Visitors", className: right, cell: (item) => num(item.visitors) },
          ]}
        />
      ),
    },
    {
      value: "sources",
      label: "Visitor sources",
      icon: Megaphone,
      node: (
        <PagedTable
          rows={sources}
          rowKey="id"
          itemLabel="sources"
          empty={{ icon: Megaphone, title: "No source data in this period yet." }}
          columns={[
            { key: "source", header: "Source", cell: (item) => <span className="font-medium text-foreground">{item.source}</span> },
            { key: "campaign", header: "Campaign", cell: (item) => muted(item.campaign || item.medium || "-") },
            { key: "visitors", header: "Visitors", className: right, cell: (item) => num(item.visitors) },
            { key: "views", header: "Views", className: right, cell: (item) => num(item.views) },
          ]}
        />
      ),
    },
    {
      value: "searches",
      label: "Searches",
      icon: Search,
      node: (
        <PagedTable
          rows={traffic?.searches || []}
          rowKey="query"
          itemLabel="searches"
          empty={{ icon: Search, title: "No catalog searches in this period yet." }}
          columns={[
            { key: "query", header: "Search term", cell: (item) => <span className="font-medium text-foreground">{item.query}</span> },
            { key: "searches", header: "Searches", className: right, cell: (item) => num(item.searches) },
            { key: "visitors", header: "Visitors", className: right, cell: (item) => num(item.visitors) },
          ]}
        />
      ),
    },
    {
      value: "conversion",
      label: "Source conversion",
      icon: Target,
      node: (
        <PagedTable
          rows={sourceConversion}
          rowKey="source"
          itemLabel="sources"
          empty={{ icon: Target, title: "Source conversion data appears after tracked signup journeys are collected." }}
          columns={[
            { key: "source", header: "Source", cell: (item) => <span className="font-medium text-foreground">{item.source}</span> },
            { key: "visitors", header: "Visitors", className: right, cell: (item) => num(item.visitors) },
            { key: "started", header: "Started", className: right, cell: (item) => num(item.signupStarts) },
            { key: "created", header: "Created", className: right, cell: (item) => <span className="font-semibold">{num(item.signupCompleted)}</span> },
            {
              key: "rate",
              header: "Rate",
              className: right,
              cell: (item) => `${item.signupStarts ? Math.round((item.signupCompleted / item.signupStarts) * 100) : 0}%`,
            },
          ]}
        />
      ),
    },
    {
      value: "interest",
      label: "Feature interest",
      icon: Lightbulb,
      node: (
        <PagedTable
          rows={interest}
          rowKey="featureKey"
          itemLabel="features"
          empty={{ icon: Lightbulb, title: "Feature interest appears after tenants explore the Features page." }}
          columns={[
            { key: "feature", header: "Feature", cell: (item) => <span className="font-medium text-foreground">{item.featureKey}</span> },
            { key: "count", header: "Interest actions", className: right, cell: (item) => <span className="font-semibold">{num(item.count)}</span> },
          ]}
        />
      ),
    },
  ];

  return (
    <Tabs defaultValue="daily">
      <TabsList aria-label="Traffic breakdown" className="flex h-auto w-full justify-start overflow-x-auto sm:inline-flex sm:w-auto">
        {tabs.map(({ value, label, icon: Icon }) => (
          <TabsTrigger key={value} value={value} className="shrink-0 gap-1.5 text-xs sm:text-sm">
            <Icon className="h-4 w-4" />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>

      {tabs.map(({ value, node }) => (
        <TabsContent key={value} value={value} className="mt-3">
          {node}
        </TabsContent>
      ))}
    </Tabs>
  );
}

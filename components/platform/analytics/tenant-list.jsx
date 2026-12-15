"use client";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useClientPagination } from "@/components/common/use-client-pagination";
import DataList from "@/components/common/data-list";
import SearchInput from "@/components/common/search-input";
import StatusBadge from "@/components/common/status-badge";

import { Activity, ArrowUpToLine, Store } from "lucide-react";
import StoreSlugLink from "@/components/ui/store-slug-link";
import { templateLabel } from "@/components/platform/analytics/constants";
import { formatLastActivity } from "@/components/platform/analytics/format";
import RecentActivity from "@/components/platform/analytics/recent-activity";

export default function TenantList({
  recent,
  exportTenantActivity,
  exportingActivity,
  searchTerm,
  setSearchTerm,
  handleSearch,
  tenants,
  exportNotice,
  loading,
  setSelectedTenant,
}) {
  const { pageRows, pagination } = useClientPagination(tenants, searchTerm);

  const columns = [
    {
      key: "store",
      header: "Store",
      cell: (tenant) => (
        <>
          <div className="font-medium text-foreground">{tenant.name || "Unnamed store"}</div>
          <div className="text-xs text-muted-foreground">
            <StoreSlugLink slug={tenant.slug} />
          </div>
        </>
      ),
    },
    {
      key: "type",
      header: "Type",
      className: "text-xs text-muted-foreground",
      cell: (tenant) => templateLabel(tenant.template),
    },
    {
      key: "logins",
      header: "Sign-ins",
      className: "text-right",
      cell: (tenant) => <StatusBadge tone="success">{tenant.logins}</StatusBadge>,
    },
    { key: "events", header: "Activity", className: "text-right", cell: (tenant) => tenant.events },
    {
      key: "active",
      header: "Last active",
      className: "text-right text-xs text-muted-foreground",
      cell: (tenant) => formatLastActivity(tenant.lastActivityAt),
    },
  ];

  return (
    <Tabs defaultValue="stores">
      <TabsList aria-label="Tenant activity" className="flex h-auto w-full justify-start overflow-x-auto sm:inline-flex sm:w-auto">
        <TabsTrigger value="stores" className="shrink-0 gap-1.5 text-xs sm:text-sm">
          <Store className="h-4 w-4" />
          Stores
        </TabsTrigger>
        <TabsTrigger value="latest" className="shrink-0 gap-1.5 text-xs sm:text-sm">
          <Activity className="h-4 w-4" />
          Latest activity
        </TabsTrigger>
      </TabsList>

      <TabsContent value="stores" className="mt-3 space-y-3">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            handleSearch();
          }}
        >
          <SearchInput
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search stores by name or slug…"
            label="Search stores"
            className="max-w-sm"
          />
          <Button type="submit">Search</Button>
          <Button type="button" variant="outline" onClick={exportTenantActivity} disabled={exportingActivity}>
            <ArrowUpToLine className="h-3.5 w-3.5" />
            {exportingActivity ? "Exporting…" : "Export activity CSV"}
          </Button>
        </form>

        {exportNotice && <p className="text-xs text-muted-foreground">{exportNotice}</p>}

        <DataList
          columns={columns}
          rows={pageRows}
          loading={loading}
          onRowClick={setSelectedTenant}
          itemLabel="stores"
          pagination={pagination}
          empty={{
            icon: Store,
            title: "No stores found",
            description: "Once tenants sign in and explore their dashboard, their activity shows up here.",
          }}
        />
      </TabsContent>

      <TabsContent value="latest" className="mt-3">
        <RecentActivity recent={recent} />
      </TabsContent>
    </Tabs>
  );
}

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Loader2, ShoppingBag } from "lucide-react";
import PosWorkspace from "@/components/pos/layout/pos-workspace";
import { useOrdersState } from "@/components/business/orders/use-orders-state";
import { useOrderQuery } from "@/components/business/orders/use-order-query";
import { useFilterActions } from "@/components/business/orders/use-filter-actions";
import { useCreateFormState } from "@/components/business/orders/use-create-form-state";
import { useTeamState } from "@/components/business/orders/use-team-state";
import { useResourceViewState } from "@/components/business/orders/use-resource-view-state";
import { useResourceBrowseState } from "@/components/business/orders/use-resource-browse-state";
import { useCreateChoices } from "@/components/business/orders/use-create-choices";
import { useCreateData } from "@/components/business/orders/use-create-data";
import { useResourceData } from "@/components/business/orders/use-resource-data";
import { usePermissions } from "@/components/business/orders/use-permissions";
import { useCreateEffects } from "@/components/business/orders/use-create-effects";
import { useDeleteDialogState } from "@/components/business/orders/use-delete-dialog-state";
import { useOrderLoading } from "@/components/business/orders/use-order-loading";
import { useStageSummary } from "@/components/business/orders/use-stage-summary";
import { createDialogActions } from "@/components/business/orders/create-dialog-actions";
import { useVisibleOrders } from "@/components/business/orders/use-visible-orders";
import { useResourceRecords } from "@/components/business/orders/use-resource-records";
import { createRecordDelete } from "@/components/business/orders/delete-record";
import { createOrderActions } from "@/components/business/orders/create-order-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TypeTabs } from "@/components/business/orders/type-tabs";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { getRecordKind } from "@/lib/auth/record-access";
import { WorkflowStages } from "@/components/business/orders/workflow-stages";
import { FilterToolbar } from "@/components/business/orders/filter-toolbar";
import { ResourceDirectory } from "@/components/business/orders/resource-directory";
import { OrderList } from "@/components/business/orders/order-list";
import { ResourceBookings } from "@/components/business/orders/resource-bookings";
import { CreateOrderDialog } from "@/components/business/orders/create-order-dialog";
import ServiceProductPicker from "@/components/business/orders/ServiceProductPicker";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import { CustomerPickerDialog } from "@/components/business/orders/customer-picker-dialog";

export default function BusinessOrders() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const view = searchParams.get("view");
  const legacyOrderId = searchParams.get("id");

  useEffect(() => {
    if (view === "pos" || !legacyOrderId) return;

    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");
    params.delete("view");
    params.set("view", "pos");
    params.set("orderId", legacyOrderId);
    router.replace(`/business/orders?${params.toString()}`);
  }, [legacyOrderId, router, searchParams, view]);

  if (view === "pos" || legacyOrderId) {
    return <PosWorkspace orderIdOverride={legacyOrderId || undefined} />;
  }

  return <OrdersWorkspace />;
}

function OrdersWorkspace() {
  const router = useRouter();

  const searchParams = useSearchParams();

  /*
   * Each step takes what it needs from `workspace` and adds what it makes, so the
   * order here matters: React hooks and effects run in this sequence.
   */
  const workspace = { router, searchParams };
  Object.assign(workspace, useOrdersState());
  Object.assign(workspace, useOrderQuery(workspace));
  Object.assign(workspace, useFilterActions(workspace));
  Object.assign(workspace, useCreateFormState());
  Object.assign(workspace, useTeamState());
  Object.assign(workspace, useResourceViewState(workspace));
  Object.assign(workspace, useResourceBrowseState());
  Object.assign(workspace, useCreateChoices());
  useCreateData(workspace);
  Object.assign(workspace, useResourceData(workspace));
  Object.assign(workspace, usePermissions(workspace));
  useCreateEffects(workspace);
  Object.assign(workspace, useDeleteDialogState());
  Object.assign(workspace, useOrderLoading(workspace));
  Object.assign(workspace, useStageSummary(workspace));
  Object.assign(workspace, createDialogActions(workspace));
  Object.assign(workspace, useVisibleOrders(workspace));
  Object.assign(workspace, useResourceRecords(workspace));
  Object.assign(workspace, createRecordDelete(workspace));
  Object.assign(workspace, createOrderActions(workspace));

  const {
    tenantInfo,
    loading,
    refreshing,
    total,
    totalPages,
    scopeTotal,
    typeCounts,
    filtersOpen,
    setFiltersOpen,
    dateCustomMode,
    setDateCustomMode,
    rangeDraft,
    setRangeDraft,
    dateFrom,
    dateTo,
    paymentFilter,
    searchTerm,
    searchInput,
    setSearchInput,
    debounceTimer,
    applyFiltersRef,
    page,
    pageSize,
    typeFilter,
    resolvedStatusConfig,
    stages,
    activeStage,
    activePreset,
    hasActiveFilters,
    applyFilters,
    setDatePreset,
    setDateRange,
    setPaymentFilter,
    setTypeFilter,
    setActiveStage,
    setPage,
    setPageSize,
    clearFilters,
    catalogProducts,
    catalogCategories,
    pickerOpen,
    setPickerOpen,
    pickerTarget,
    setPickerTarget,
    createOpen,
    setCreateOpen,
    creating,
    createForm,
    setCreateForm,
    me,
    resourcesEnabled,
    staffList,
    resourceList,
    unmappedResource,
    selectedResource,
    resourceBookings,
    resourceBookingsOpen,
    resourceBookingsLoading,
    resourceBookingView,
    resourceStageFilter,
    setResourceStageFilter,
    resourceSearch,
    setResourceSearch,
    resourcePay,
    resourceDateRange,
    resourceFiltersOpen,
    setResourceFiltersOpen,
    resourceBookingFiltersOpen,
    setResourceBookingFiltersOpen,
    resourceDateCustomMode,
    setResourceDateCustomMode,
    resourceRangeDraft,
    setResourceRangeDraft,
    resourcePage,
    setResourcePage,
    resourcePageSize,
    setResourcePageSize,
    stageStripRef,
    activeStageRef,
    resourceStageStripRef,
    activeResourceStageRef,
    resourceDetailTab,
    setResourceDetailTab,
    resourceCalendarMonth,
    setResourceCalendarMonth,
    resourceCalendarDate,
    setResourceCalendarDate,
    resourceQuery,
    setResourceQuery,
    resourceFloorFilter,
    setResourceFloorFilter,
    resourceTypeFilter,
    setResourceTypeFilter,
    resourceStatusFilter,
    setResourceStatusFilter,
    resourceSort,
    setResourceSort,
    resourceDetailRef,
    resourceNow,
    customerQuery,
    setCustomerQuery,
    customerResults,
    customerSearching,
    customerPickerFor,
    setCustomerPickerFor,
    customerPickerOpen,
    setCustomerPickerOpen,
    createStaffId,
    setCreateStaffId,
    createResourceIds,
    setCreateResourceIds,
    createCustomerId,
    setCreateCustomerId,
    createAvailability,
    availabilityChecking,
    useCreateMembership,
    setUseCreateMembership,
    createCustomerMembership,
    setCreateCustomerMembership,
    canAssignStaff,
    canEditResources,
    statusConfig,
    staffNameById,
    confirmDelete,
    setConfirmDelete,
    deleting,
    loadOrders,
    getRecordType,
    stageCounts,
    workflowStages,
    isSalon,
    recordCaps,
    canCreateResourceBookings,
    access,
    orderLabel,
    bookingModes,
    orderModes,
    resourceNamesForIds,
    openCreateBookingForResource,
    applyCustomerPick,
    removeCreateItem,
    activeStageDef,
    stageOrders,
    openOrder,
    openInvoice,
    openResourceBookings,
    closeResourceBookings,
    openResourceBookingOrder,
    setResourceDatePreset,
    setResourceCustomRange,
    setResourcePayFilter,
    clearResourceFilters,
    getTimeAgo,
    closeConfirmDelete,
    handleConfirmDelete,
    addCreateItemFromCatalog,
    submitCreateOrder,
  } = workspace;

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="orders-page space-y-2">
        <div className="flex h-8 items-center gap-2">
          <Badge variant="secondary" className="shrink-0 text-[10px]">
            …
          </Badge>
        </div>

        <Card className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </Card>
      </div>
    );
  }

  // ============================================================
  // LIST VIEW
  // ============================================================

  return (
    <div className="orders-page space-y-3">
      {/* TYPE FILTER TABS - icon-led on every size, stacked on mobile, with
          the count badged onto the icon. */}
      <TypeTabs
        scopeTotal={scopeTotal}
        access={access}
        orderLabel={orderLabel}
        typeCounts={typeCounts}
        isSalon={isSalon}
        resourcesEnabled={resourcesEnabled}
        resourceList={resourceList}
        typeFilter={typeFilter}
        setTypeFilter={setTypeFilter}
        loading={loading}
        refreshing={refreshing}
        loadOrders={loadOrders}
      />

      {typeFilter !== "resource" && (
        <>
          {/* DELETE CONFIRMATION DIALOG */}
          <ConfirmDialog
            open={confirmDelete.open}
            title={
              getRecordKind(confirmDelete.order) === "booking"
                ? "Delete Booking"
                : "Delete Order"
            }
            message="Are you sure you want to delete this record? This action cannot be undone."
            confirmText={deleting ? "Deleting…" : "Delete"}
            cancelText="Cancel"
            busy={deleting}
            onCancel={closeConfirmDelete}
            onConfirm={() => {
              const order = confirmDelete.order;
              if (order) {
                handleConfirmDelete(order.id);
              }
            }}
          />

          {/* WORKFLOW STEPPER TABS */}
          <WorkflowStages
            stageStripRef={stageStripRef}
            stages={stages}
            stageCounts={stageCounts}
            activeStage={activeStage}
            activeStageRef={activeStageRef}
            setActiveStage={setActiveStage}
          />

          {/* FILTER TOOLBAR - one search field and one filter sheet, so
              mobile never stacks a separate box per filter. */}
          <FilterToolbar
            searchInput={searchInput}
            setSearchInput={setSearchInput}
            debounceTimer={debounceTimer}
            applyFiltersRef={applyFiltersRef}
            applyFilters={applyFilters}
            filtersOpen={filtersOpen}
            setFiltersOpen={setFiltersOpen}
            setRangeDraft={setRangeDraft}
            dateFrom={dateFrom}
            dateTo={dateTo}
            paymentFilter={paymentFilter}
            searchTerm={searchTerm}
            dateCustomMode={dateCustomMode}
            activePreset={activePreset}
            setDateCustomMode={setDateCustomMode}
            setDatePreset={setDatePreset}
            setPaymentFilter={setPaymentFilter}
            rangeDraft={rangeDraft}
            setDateRange={setDateRange}
            hasActiveFilters={hasActiveFilters}
            clearFilters={clearFilters}
          />
        </>
      )}

      {/* RESOURCE DIRECTORY — clicking a card swaps this directory for that
          resource's bookings in the same spot. */}
      {typeFilter === "resource" && !resourceBookingsOpen && (
        <ResourceDirectory
          unmappedResource={unmappedResource}
          resourceList={resourceList}
          resourceNow={resourceNow}
          resourceQuery={resourceQuery}
          resourceFloorFilter={resourceFloorFilter}
          resourceTypeFilter={resourceTypeFilter}
          resourceStatusFilter={resourceStatusFilter}
          resourceSort={resourceSort}
          setResourceQuery={setResourceQuery}
          resourceFiltersOpen={resourceFiltersOpen}
          setResourceFiltersOpen={setResourceFiltersOpen}
          setResourceFloorFilter={setResourceFloorFilter}
          setResourceTypeFilter={setResourceTypeFilter}
          setResourceStatusFilter={setResourceStatusFilter}
          setResourceSort={setResourceSort}
          canEditResources={canEditResources}
          resourceBookingsOpen={resourceBookingsOpen}
          selectedResource={selectedResource}
          openResourceBookings={openResourceBookings}
          canCreateResourceBookings={canCreateResourceBookings}
          openCreateBookingForResource={openCreateBookingForResource}
        />
      )}

      {/* LIST */}
      {typeFilter !== "resource" &&
        (stageOrders.length === 0 ? (
          <Card className="p-8 text-center border-border shadow-none">
            <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-muted text-muted-foreground/60 mb-3">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              No records in this stage
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {activeStageDef && (stageCounts[activeStageDef.key] || 0) > 0
                ? `${stageCounts[activeStageDef.key]} in ${activeStageDef.label}, but none match the selected date/payment filters.`
                : "Nothing matches the current filters."}
            </p>
          </Card>
        ) : (
          <OrderList
            activeStageDef={activeStageDef}
            stageOrders={stageOrders}
            total={total}
            stageCounts={stageCounts}
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            setPage={setPage}
            setPageSize={setPageSize}
            getRecordType={getRecordType}
            stages={stages}
            tenantInfo={tenantInfo}
            getTimeAgo={getTimeAgo}
            openOrder={openOrder}
            isSalon={isSalon}
            openInvoice={openInvoice}
            me={me}
            setConfirmDelete={setConfirmDelete}
            workflowStages={workflowStages}
          />
        ))}

      {/* RESOURCE BOOKINGS — replaces the resource directory in place, so
          the detail opens exactly where the cards were instead of below them. */}
      {typeFilter === "resource" && resourceBookingsOpen && (
        <ResourceBookings
          resourceDetailRef={resourceDetailRef}
          selectedResource={selectedResource}
          resourceNow={resourceNow}
          resourceBookings={resourceBookings}
          resolvedStatusConfig={resolvedStatusConfig}
          resourceSearch={resourceSearch}
          resourceDateRange={resourceDateRange}
          resourcePay={resourcePay}
          resourceStageFilter={resourceStageFilter}
          resourceBookingView={resourceBookingView}
          resourcePageSize={resourcePageSize}
          resourcePage={resourcePage}
          resourceCalendarMonth={resourceCalendarMonth}
          setResourceCalendarMonth={setResourceCalendarMonth}
          setResourceCalendarDate={setResourceCalendarDate}
          resourceCalendarDate={resourceCalendarDate}
          resourceDetailTab={resourceDetailTab}
          resourceBookingsLoading={resourceBookingsLoading}
          closeResourceBookings={closeResourceBookings}
          canCreateResourceBookings={canCreateResourceBookings}
          openCreateBookingForResource={openCreateBookingForResource}
          canEditResources={canEditResources}
          setResourceDetailTab={setResourceDetailTab}
          resourceStageStripRef={resourceStageStripRef}
          activeResourceStageRef={activeResourceStageRef}
          setResourceStageFilter={setResourceStageFilter}
          setResourceSearch={setResourceSearch}
          setResourcePage={setResourcePage}
          resourceBookingFiltersOpen={resourceBookingFiltersOpen}
          setResourceBookingFiltersOpen={setResourceBookingFiltersOpen}
          resourceDateCustomMode={resourceDateCustomMode}
          setResourceDateCustomMode={setResourceDateCustomMode}
          setResourceRangeDraft={setResourceRangeDraft}
          setResourceDatePreset={setResourceDatePreset}
          setResourcePayFilter={setResourcePayFilter}
          resourceRangeDraft={resourceRangeDraft}
          setResourceCustomRange={setResourceCustomRange}
          clearResourceFilters={clearResourceFilters}
          setResourcePageSize={setResourcePageSize}
          openResourceBookingOrder={openResourceBookingOrder}
          isSalon={isSalon}
          stages={stages}
          openInvoice={openInvoice}
          statusConfig={statusConfig}
          staffNameById={staffNameById}
        />
      )}

      {/* CREATE ORDER / APPOINTMENT DIALOG */}

      <CreateOrderDialog
        createOpen={createOpen}
        setCreateOpen={setCreateOpen}
        createForm={createForm}
        recordCaps={recordCaps}
        setCreateForm={setCreateForm}
        resourcesEnabled={resourcesEnabled}
        canAssignStaff={canAssignStaff}
        staffList={staffList}
        createStaffId={createStaffId}
        setCreateStaffId={setCreateStaffId}
        createAvailability={createAvailability}
        availabilityChecking={availabilityChecking}
        creating={creating}
        submitCreateOrder={submitCreateOrder}
        setCustomerPickerFor={setCustomerPickerFor}
        setCustomerPickerOpen={setCustomerPickerOpen}
        createCustomerId={createCustomerId}
        setCreateCustomerId={setCreateCustomerId}
        setCreateCustomerMembership={setCreateCustomerMembership}
        setUseCreateMembership={setUseCreateMembership}
        createCustomerMembership={createCustomerMembership}
        useCreateMembership={useCreateMembership}
        orderModes={orderModes}
        bookingModes={bookingModes}
        resourceList={resourceList}
        createResourceIds={createResourceIds}
        setCreateResourceIds={setCreateResourceIds}
        resourceNamesForIds={resourceNamesForIds}
        tenantInfo={tenantInfo}
        removeCreateItem={removeCreateItem}
        setPickerTarget={setPickerTarget}
        setPickerOpen={setPickerOpen}
      />

      {/* SEARCHABLE CATALOG PICKER (create view) */}

      <ServiceProductPicker
        open={pickerOpen && pickerTarget === "create"}
        onOpenChange={setPickerOpen}
        products={catalogProducts}
        categories={catalogCategories}
        title={`Add ${recordCaps.isService ? "service" : "product"}`}
        messageLabel={resolveProductMessage(tenantInfo || {}).label}
        onSelect={addCreateItemFromCatalog}
      />

      <CustomerPickerDialog
        open={customerPickerOpen && customerPickerFor === "create"}
        onOpenChange={(next) => {
          setCustomerPickerOpen(next);
          if (!next) setCustomerPickerFor(null);
        }}
        query={customerQuery}
        onQueryChange={setCustomerQuery}
        results={customerResults}
        searching={customerSearching}
        onSelect={applyCustomerPick}
      />
    </div>
  );
}

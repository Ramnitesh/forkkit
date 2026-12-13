"use client";

import PosHeader from "@/components/pos/header/pos-header";
import { StaffControl } from "./staff-control";

export function WorkspaceHeader({
  draft,
  loadOrderId,
  mode,
  statusConfig,
  readOnlyOrderView,
  setStatusOpen,
  teamsEnabled,
  assignedStaffId,
  saving,
  hasUnsavedChanges,
  saveBlocked,
  assignmentLocked,
  headerQuickActions,
  handleSave,
  handleResetUnsaved,
  handleClearCart,
  clearDisabled,
  cart,
  success,
  handleOpenInvoice,
  exit,
  setActivityOpen,
  assignmentSaving,
  canAssignStaff,
  handleAssignStaff,
  staffList,
  assignedStaffName,
  user,
  isStaffUser,
}) {
  return (
    <PosHeader
      orderId={draft?.id || loadOrderId}
      status={draft?.status}
      statusMode={draft?.mode || mode}
      statusConfig={statusConfig}
      onStatusClick={
        readOnlyOrderView ? undefined : () => setStatusOpen(true)
      }
      statusDisabled={readOnlyOrderView}
      staffControl={
        teamsEnabled || assignedStaffId ? (
          <StaffControl
            assignmentSaving={assignmentSaving}
            canAssignStaff={canAssignStaff}
            readOnlyOrderView={readOnlyOrderView}
            assignedStaffId={assignedStaffId}
            handleAssignStaff={handleAssignStaff}
            assignmentLocked={assignmentLocked}
            staffList={staffList}
            assignedStaffName={assignedStaffName}
            user={user}
            isStaffUser={isStaffUser}
            draft={draft}
          />
        ) : null
      }
      saving={saving}
      hasUnsavedChanges={hasUnsavedChanges}
      saveDisabled={saveBlocked}
      saveDisabledTitle={
        assignmentLocked
          ? "This order is locked"
          : "Add an item before saving"
      }
      quickActions={headerQuickActions}
      onSave={handleSave}
      onResetUnsaved={handleResetUnsaved}
      onClear={readOnlyOrderView ? null : handleClearCart}
      clearDisabled={clearDisabled}
      activityEnabled={Boolean(draft?.id)}
      invoiceAvailable={
        !readOnlyOrderView &&
        !draft &&
        cart.length === 0 &&
        Boolean(success?.invoiceId)
      }
      onOpenInvoice={readOnlyOrderView ? null : handleOpenInvoice}
      onExit={exit}
      onActivity={() => setActivityOpen(true)}
    />
  );
}

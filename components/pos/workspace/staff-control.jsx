"use client";

import { Loader2 } from "lucide-react";
import { HeaderStaffSelect } from "./header-staff-select";

export function StaffControl({
  assignmentSaving,
  canAssignStaff,
  readOnlyOrderView,
  assignedStaffId,
  handleAssignStaff,
  assignmentLocked,
  staffList,
  assignedStaffName,
  user,
  isStaffUser,
  draft,
}) {
  return (
    <div className="flex items-center gap-1.5">
      {assignmentSaving && (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
      )}

      {canAssignStaff && !readOnlyOrderView ? (
        <HeaderStaffSelect
          value={assignedStaffId}
          label={assignedStaffName}
          staff={staffList}
          disabled={assignmentSaving || assignmentLocked}
          title={
            assignmentLocked
              ? "Assignment is locked on a completed or cancelled order"
              : "Assign staff"
          }
          onChange={(id) => handleAssignStaff(id || "__unassigned")}
        />
      ) : (
        <div
          className="inline-flex max-w-[120px] shrink-0 items-center rounded-full border border-input px-2 py-1 text-[10px] font-semibold text-muted-foreground sm:max-w-[150px]"
          title="Assigned staff"
        >
          <span className="truncate">
            {assignedStaffId
              ? assignedStaffId === user?.id
                ? "You"
                : assignedStaffName || "Assigned"
              : isStaffUser && !draft
                ? "You"
                : "Unassigned"}
          </span>
        </div>
      )}
    </div>
  );
}

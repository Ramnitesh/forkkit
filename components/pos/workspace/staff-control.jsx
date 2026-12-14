"use client";

import { Loader2 } from "lucide-react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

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
        <Select
          value={assignedStaffId || "__unassigned"}
          onValueChange={handleAssignStaff}
          disabled={assignmentSaving || assignmentLocked}
        >
          <SelectTrigger
            className="h-8 w-auto max-w-[104px] justify-start gap-1 rounded-lg px-2 pr-1.5 text-[10px] sm:h-9 sm:max-w-[160px] sm:rounded-xl sm:px-2.5 sm:pr-2 sm:text-xs [&>span]:truncate [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0"
            title={
              assignmentLocked
                ? "Assignment is locked on a completed or cancelled order"
                : "Assign staff"
            }
          >
            <SelectValue placeholder="Assign staff" />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="__unassigned">Unassigned</SelectItem>

            {staffList.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}

            {assignedStaffId &&
              !staffList.some(
                (member) => member.id === assignedStaffId,
              ) && (
                <SelectItem value={assignedStaffId}>
                  {assignedStaffName || "Owner"}
                </SelectItem>
              )}
          </SelectContent>
        </Select>
      ) : (
        <div
          className="inline-flex max-w-[104px] items-center rounded-lg border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground sm:max-w-[160px] sm:rounded-xl sm:px-2.5 sm:py-1.5 sm:text-xs"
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

"use client";

import { FolderOpen, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";

import { inr } from "../utils";

export default function CustomerGroupsSection({
  groups = [],
  expanded,
  onToggleExpanded,
  onDeleteGroup,
  onNewGroup,
}) {
  return (
    <section className="mb-8 border-t pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-foreground">Customer groups</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Organize members and manage shared plans.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {groups.length > 0 ? (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => onToggleExpanded?.()}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {expanded ? "Hide groups" : `Show ${groups.length} groups`}
            </button>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={onNewGroup}>
            <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
            New group
          </Button>
        </div>
      </div>
      {groups.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
          No customer groups yet.
        </p>
      ) : (
        expanded && (
          <div className="divide-y border-y">
            {groups.map((group) => (
              <div
                key={group.id}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold">
                      {group.name}
                    </p>
                    {group.isShared && (
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                        Shared
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {group.memberCount} customer
                    {group.memberCount === 1 ? "" : "s"}
                    {group.planName ? ` · ${group.planName}` : ""}
                    {group.isShared
                      ? ` · funded ${inr(group.funded)} / ${inr(
                          group.planPrice || group.funded,
                        )}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteGroup?.(group.id)}
                  aria-label={`Delete ${group.name}`}
                  className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )
      )}
    </section>
  );
}

"use client";

import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";

export function UnsavedPill({ handleResetUnsaved, handleSave, saving, saveBlocked, assignmentLocked }) {
  return (
    <div className="fixed bottom-3 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-warning/20 bg-card/95 px-3 py-1.5 shadow-lg backdrop-blur sm:bottom-4 sm:flex">
      <button
        type="button"
        onClick={handleResetUnsaved}
        className="whitespace-nowrap text-[10px] font-semibold text-warning-foreground underline-offset-2 hover:underline"
        title="Discard unsaved changes"
      >
        Unsaved changes
      </button>
      <Button
        type="button"
        size="sm"
        className="h-7 rounded-full px-3 text-[10px]"
        onClick={handleSave}
        disabled={saving || saveBlocked}
        title={
          saveBlocked
            ? assignmentLocked
              ? "This order is locked"
              : "Add an item before saving"
            : "Save all changes to this order"
        }
      >
        {saving ? (
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
        ) : (
          <Save className="mr-1.5 h-3.5 w-3.5" />
        )}
        Save order
      </Button>
    </div>
  );
}

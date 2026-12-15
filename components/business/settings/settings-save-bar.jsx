import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/* Shown only while there is something to save: fixed on phones, sticky on desktop. */
export function SettingsSaveBar({
  message,
  saveLabel,
  saving,
  uploading,
  disabled,
  onSave,
  onDiscard,
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-border bg-card/95 p-3 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between lg:sticky lg:bottom-4 lg:mt-6 lg:rounded-xl lg:border lg:pb-3">
      <p role="status" className="text-sm font-medium text-foreground">
        {message}
      </p>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-11 flex-1 sm:h-10 sm:min-w-[110px]"
          disabled={disabled}
          onClick={onDiscard}
        >
          Discard
        </Button>

        <Button
          type="button"
          variant="primary"
          className="h-11 flex-1 sm:h-10 sm:min-w-[140px]"
          disabled={disabled}
          onClick={onSave}
        >
          {saving || uploading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {saving ? "Saving..." : "Uploading..."}
            </>
          ) : (
            saveLabel
          )}
        </Button>
      </div>
    </div>
  );
}

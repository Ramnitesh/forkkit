import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function LoadErrorAlert({ dashboardError, setReloadKey }) {
  return (
    <Alert
      variant="danger"
      className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-danger text-danger-foreground">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div>
          <AlertTitle>Dashboard data is not loading</AlertTitle>
          <AlertDescription>{dashboardError}</AlertDescription>
        </div>
      </div>

      <Button
        size="sm"
        variant="secondary"
        onClick={() => setReloadKey((key) => key + 1)}
      >
        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
        Retry
      </Button>
    </Alert>
  );
}

import Link from "next/link";
import { X, AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function PlanExpiredBanner({
  plan,
  canManageFeatures,
  setHideExpiredBanner,
}) {
  return (
    <Alert variant="danger" className="mb-4">
      <button
        type="button"
        onClick={() => setHideExpiredBanner(true)}
        className="absolute right-3 top-3 text-danger hover:opacity-80"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-danger text-danger-foreground">
          <AlertTriangle className="h-4 w-4" />
        </span>

        <div className="min-w-0">
          <AlertTitle>Your plan has expired</AlertTitle>

          <AlertDescription>
            Your {plan.planName || "paid"} plan expired
            {plan.expiresAt
              ? ` on ${new Date(plan.expiresAt).toLocaleString()}`
              : ""}
            .{" "}
            {canManageFeatures
              ? "Renew now to keep your storefront and all features active."
              : "Ask the account owner to renew it."}
          </AlertDescription>

          {canManageFeatures && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <Link href="/business/features">
                <Button size="sm" variant="danger">
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Renew Plan
                </Button>
              </Link>

              <Link href="/business/features">
                <Button size="sm" variant="secondary">
                  View plans
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </Alert>
  );
}

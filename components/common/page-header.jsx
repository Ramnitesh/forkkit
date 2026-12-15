"use client";

import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { titleChildren } from "@/lib/core/title-case.mjs";

/*
 * Title row for platform and partner pages. Business pages get their title
 * from the app header (components/business/header/app-header.jsx).
 */
export default function PageHeader({ title, description, actions, onRefresh, refreshing = false }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-black text-foreground sm:text-2xl">{titleChildren(title)}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>

      {(onRefresh || actions) && (
        <div className="flex shrink-0 items-center gap-2">
          {onRefresh && (
            <Button type="button" variant="secondary" onClick={onRefresh} disabled={refreshing}>
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </Button>
          )}
          {actions}
        </div>
      )}
    </div>
  );
}

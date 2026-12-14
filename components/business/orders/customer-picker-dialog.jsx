"use client";

import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

/**
 * Shared searchable customer picker used by the create + edit forms.
 * The search itself is debounced in the parent (customerQuery /
 * customerResults); this component is purely presentational.
 */
export function CustomerPickerDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
  results,
  searching,
  onSelect,
  customerLabel = "customer",
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Select a customer</DialogTitle>

          <DialogDescription>
            Search the customer directory, or close this and type the details of
            a new {customerLabel}.
          </DialogDescription>
        </DialogHeader>

        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search by name or phone…"
          autoFocus
        />

        <div className="max-h-72 space-y-2 overflow-y-auto">
          {searching && (
            <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching…
            </div>
          )}

          {!searching && query.trim().length >= 2 && results.length === 0 && (
            <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              No matching customers. Close this and create a new one.
            </div>
          )}

          {results.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => onSelect(customer)}
              className="w-full rounded-lg border p-3 text-left transition hover:border-primary/50 hover:bg-muted/40"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ProfileCircle
                    name={customer.name}
                    phone={customer.phone}
                    className="h-8 w-8 text-[11px]"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {customer.name || "Unnamed customer"}
                    </div>

                    <div className="truncate text-xs text-muted-foreground">
                      {customer.phone || "No phone"}
                    </div>
                  </div>
                </div>

                {Number(customer.lifetimeSpend || 0) > 0 && (
                  <div className="shrink-0 text-xs font-semibold">
                    ₹
                    {Number(customer.lifetimeSpend || 0).toLocaleString(
                      "en-IN",
                    )}
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

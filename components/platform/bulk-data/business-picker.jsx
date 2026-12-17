"use client";

/* Chooses the business to import into, and offers the Excel template. */

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function BusinessPicker({
  tenants,
  selectedTenantId,
  setSelectedTenantId,
  selectedTenant,
  tenantDetails,
  downloadTemplate,
  hideSelect = false,
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
        {!hideSelect && (
        <div className="space-y-2">
          <Label htmlFor="tenant-select">Select Business</Label>

          <Select
            value={selectedTenantId}
            onValueChange={setSelectedTenantId}
          >
            <SelectTrigger id="tenant-select" className="w-full">
              <SelectValue placeholder="Select Business" />
            </SelectTrigger>

            <SelectContent>
              {tenants.map((tenant) => (
                <SelectItem key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        )}

        <div className="flex items-end justify-end">
          <Button
            variant="outline"
            onClick={downloadTemplate}
            className="w-full sm:w-auto border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <Download className="mr-2 h-4 w-4" />
            Download Excel Template
          </Button>
        </div>
      </div>

      {selectedTenant && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-border bg-muted p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              Business Name
            </div>
            <div className="mt-1 font-semibold text-foreground">
              {selectedTenant.name || "-"}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              Business Type
            </div>
            <div className="mt-1 font-semibold text-foreground">
              {selectedTenant.template ||
                selectedTenant.type ||
                selectedTenant.businessType ||
                "-"}
            </div>
          </div>

          {/* <div className="rounded-xl border border-border bg-muted p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              Email
            </div>
            <div className="mt-1 font-semibold text-foreground">
              {selectedTenant.email || "-"}
            </div>
          </div> */}

          <div className="rounded-xl border border-border bg-muted p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              Current Categories
            </div>
            <div className="mt-1 font-semibold text-foreground">
              {tenantDetails?.categories?.length || 0}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

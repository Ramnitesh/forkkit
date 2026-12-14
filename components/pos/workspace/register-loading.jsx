"use client";

import { Loader2 } from "lucide-react";

export function RegisterLoading() {
  return (
    <div className="text-center">
      <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
      <p className="mt-2 text-xs font-medium text-muted-foreground">
        Opening the register...
      </p>
    </div>
  );
}

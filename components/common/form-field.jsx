"use client";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/* A label, its control, and a hint or error below. Give the control `id={htmlFor}`. */
export default function FormField({ label, htmlFor, required = false, hint, error, className, children }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && " *"}
      </Label>
      {children}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

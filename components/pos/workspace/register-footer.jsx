"use client";

import { Printer, Wifi, Loader2, MonitorSmartphone } from "lucide-react";

export function RegisterFooter({ printerReady, quoteLoading }) {
  return (
    <footer className="hidden flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-card px-3 py-1.5 text-[9px] text-muted-foreground sm:px-4 lg:flex">
      <span className="inline-flex items-center gap-1">
        <Printer className="h-3 w-3" />
        {printerReady ? "Thermal printer available" : "Browser print"}
      </span>
      <span className="hidden items-center gap-1 sm:inline-flex">
        <Wifi className="h-3 w-3" />
        Register synced
      </span>
      {quoteLoading && (
        <span className="inline-flex items-center gap-1 text-primary">
          <Loader2 className="h-2.5 w-2.5 animate-spin" />
          Recalculating
        </span>
      )}
      <span className="ml-auto hidden items-center gap-1 md:inline-flex">
        <MonitorSmartphone className="h-3 w-3" />
        F1 Search · F2 Barcode · F7 KOT · F8 Bill · F9 Hold
      </span>
      <span className="hidden font-semibold text-muted-foreground lg:inline">
        Ctrl+Enter to charge
      </span>
    </footer>
  );
}

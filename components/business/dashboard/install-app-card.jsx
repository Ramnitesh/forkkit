"use client";

import { useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  dismissInstall,
  isIos,
  promptInstall,
  shouldOfferInstall,
  subscribeInstall,
} from "@/lib/business/install-prompt";

/* Shown until the app is installed or the card is closed. */
export default function InstallAppCard() {
  const visible = useSyncExternalStore(
    subscribeInstall,
    shouldOfferInstall,
    () => false,
  );

  if (!visible) return null;

  async function install() {
    if (await promptInstall()) return;
    /* iOS has no install call for web pages; this is its only route. */
    if (isIos()) {
      toast.info("To finish installing, tap Share, then “Add to Home Screen”.");
      return;
    }
    toast.error("This browser can't install the app right now.");
  }

  return (
    <Card className="relative mb-3 flex items-center justify-between gap-3 p-3 shadow-none">
      <p className="text-xs font-semibold text-foreground">
        Install the Indocia app on this device
      </p>
      <Button size="sm" className="shrink-0" onClick={install}>
        <Download className="mr-1.5 h-3.5 w-3.5" />
        Install app
      </Button>
      <button
        type="button"
        onClick={dismissInstall}
        className="absolute -left-1.5 -top-1.5 rounded-full border border-border bg-background p-0.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
        aria-label="Hide install card"
      >
        <X className="h-3 w-3" />
      </button>
    </Card>
  );
}

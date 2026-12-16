"use client";

import { useSyncExternalStore } from "react";
import { Download, Share } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  isInstalledApp,
  isIos,
  promptInstall,
  subscribeInstall,
} from "@/lib/business/install-prompt";

/* Shown in every environment, except inside the installed app itself. */
export default function InstallAppCard() {
  const visible = useSyncExternalStore(
    subscribeInstall,
    () => !isInstalledApp(),
    () => false,
  );
  const ios = useSyncExternalStore(subscribeInstall, isIos, () => false);

  if (!visible) return null;

  async function install() {
    if (await promptInstall()) return;
    toast.error("This browser can't install the app right now.");
  }

  return (
    <Card className="mb-3 flex items-center justify-between gap-3 p-3 shadow-none">
      <p className="text-xs font-semibold text-foreground">
        Install the Indocia app on this device
        {ios && (
          <span className="mt-0.5 block font-normal text-muted-foreground">
            Tap <Share className="inline h-3.5 w-3.5" aria-label="Share" />{" "}
            Share, then “Add to Home Screen”.
          </span>
        )}
      </p>
      {!ios && (
        <Button size="sm" className="shrink-0" onClick={install}>
          <Download className="mr-1.5 h-3.5 w-3.5" />
          Install app
        </Button>
      )}
    </Card>
  );
}

"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CONFIGURABLE } from "./catalog";

export function ConfigPanel({ configKey, byKey, closeConfig }) {
  return (
    <Card className="mt-6 p-5">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">
            {CONFIGURABLE[configKey].label}
          </h2>

          <p className="mt-0.5 text-xs text-muted-foreground">
            {byKey[configKey]?.description}
          </p>
        </div>

        <Button size="sm" variant="ghost" onClick={closeConfig}>
          Close
        </Button>
      </div>

      {(() => {
        const Panel = CONFIGURABLE[configKey].Component;

        return <Panel embedded />;
      })()}
    </Card>
  );
}

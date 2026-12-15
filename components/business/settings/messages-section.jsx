"use client";

import { useTenantStore } from "@/lib/business/tenant-store";
import { WHATSAPP_CONNECT_KEY } from "@/lib/business/modules";
import Link from "next/link";

import { WhatsAppIcon } from "@/components/landing/whatsapp-support-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FEATURE_DETAILS_PARAM } from "@/lib/growth/feature-upgrade";
import { WhatsappConnect } from "./whatsapp-connect";
import { InvoiceMessage } from "./invoice-message";

export function MessagesSection(props) {
  const hasWhatsappConnect = useTenantStore((state) =>
    Array.isArray(state.tenant?.enabledModules)
      ? state.tenant.enabledModules.includes(WHATSAPP_CONNECT_KEY)
      : false,
  );

  return (
    <div className="space-y-4">
      {hasWhatsappConnect ? (
        <WhatsappConnect />
      ) : (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <WhatsAppIcon className="mt-0.5 h-5 w-5 text-success" />
            <div>
              <p className="font-medium">WhatsApp Connect</p>
              <p className="text-sm text-muted-foreground">
                Enable this feature to connect your own WhatsApp number.
              </p>
            </div>
          </div>
          <Button asChild>
            <Link
              href={`/business/features?${FEATURE_DETAILS_PARAM}=${WHATSAPP_CONNECT_KEY}`}
            >
              Enable feature
            </Link>
          </Button>
        </Card>
      )}
      <InvoiceMessage {...props} />
    </div>
  );
}

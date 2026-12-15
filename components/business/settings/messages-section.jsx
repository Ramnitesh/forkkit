"use client";

import { WhatsAppIcon } from "@/components/landing/whatsapp-support-button";
import { ComingSoonCard } from "./coming-soon-card";
import { InvoiceMessage } from "./invoice-message";

export function MessagesSection(props) {
  return (
    <div className="space-y-4">
      <ComingSoonCard
        icon={<WhatsAppIcon className="h-5 w-5 shrink-0 text-success" />}
        title="WhatsApp message integration"
        description="Send order updates and invoices to customers on WhatsApp automatically."
      />
      <InvoiceMessage {...props} />
    </div>
  );
}

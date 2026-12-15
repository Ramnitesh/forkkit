"use client";

import { WhatsappConnect } from "./whatsapp-connect";
import { InvoiceMessage } from "./invoice-message";

export function MessagesSection(props) {
  return (
    <div className="space-y-4">
      <WhatsappConnect />
      <InvoiceMessage {...props} />
    </div>
  );
}

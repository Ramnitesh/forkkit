"use client";

import { requiresScheduling, supportsScheduling } from "@/lib/business/business-capabilities";
import { CheckoutBehaviour } from "./checkout-behaviour";
import { ScheduleSetting } from "./schedule-setting";
import { WhatsappSection } from "./whatsapp-section";

/* What the customer can do in the cart, and what happens once they order. */
export function CheckoutSection(props) {
  const { t, isBusy, setBusinessField } = props;

  /* Appointments always need a time, so there is nothing to switch for them. */
  const offersScheduleSetting =
    supportsScheduling(t?.template) && !requiresScheduling(t?.template);

  return (
    <div className="space-y-6">
      <WhatsappSection {...props} />

      {offersScheduleSetting && (
        <section>
          <h3 className="text-sm font-semibold">Date and time</h3>
          <ScheduleSetting
            t={t}
            isBusy={isBusy}
            setBusinessField={setBusinessField}
            className="mt-3 rounded-lg border border-border bg-card"
          />
        </section>
      )}

      <CheckoutBehaviour {...props} />
    </div>
  );
}

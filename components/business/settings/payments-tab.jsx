"use client";

import { ComingSoonCard } from "./coming-soon-card";
import { PaymentMethods } from "./payment-methods";

export function PaymentsTab({
  paymentSettings,
  isBusy,
  setCod,
  setUpi,
  setOnline,
  upiIdMissing,
  upiIdInvalid,
  t,
  uploading,
  uploadImage,
}) {
  return (
    <div>
      {/* PAYMENT METHODS */}

      <PaymentMethods
        paymentSettings={paymentSettings}
        isBusy={isBusy}
        setCod={setCod}
        setUpi={setUpi}
        setOnline={setOnline}
        upiIdMissing={upiIdMissing}
        upiIdInvalid={upiIdInvalid}
        t={t}
        uploading={uploading}
        uploadImage={uploadImage}
      />

      <div className="mt-6">
        <ComingSoonCard
          icon={
            /* The Cashfree wordmark is white, so it needs a dark backdrop. */
            <span className="rounded-md bg-neutral-800 px-2 py-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://cashfreelogo.cashfree.com/cashfreepayments/logopng4x/Cashfree_Payments_Logo.png"
                alt="Cashfree Payments"
                className="h-5 w-auto"
              />
            </span>
          }
          title="Online payments"
          description="Accept cards, UPI and net banking at checkout, with payments confirmed automatically."
        />
      </div>
    </div>
  );
}

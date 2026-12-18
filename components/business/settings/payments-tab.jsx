"use client";

import { CashfreeCard } from "./cashfree-card";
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
        <CashfreeCard
          paymentSettings={paymentSettings}
          isBusy={isBusy}
          setOnline={setOnline}
        />
      </div>
    </div>
  );
}

"use client";

import { PaymentMethods } from "./payment-methods";
import { CheckoutBehaviour } from "./checkout-behaviour";
import { WhatsappSection } from "./whatsapp-section";
import { InvoiceMessage } from "./invoice-message";

export function PaymentsTab({
  canSaveBusiness,
  renderBusinessActions,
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
  upiReadyForPayment,
  paymentsAdvancedOpen,
  setPaymentsAdvancedOpen,
  statusOnPayment,
  savePosSettings,
  paymentStatusOptions,
  whatsappSettings,
  setEnquirySettings,
  setAfterOrderSettings,
  invoiceMessageOpen,
  setInvoiceMessageOpen,
  setInvoiceMessage,
}) {
  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Payments</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Choose how customers pay and what happens after checkout.
          </p>
        </div>

        {canSaveBusiness && renderBusinessActions()}
      </div>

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

      {/* CHECKOUT BEHAVIOUR */}

      <CheckoutBehaviour
        paymentSettings={paymentSettings}
        isBusy={isBusy}
        upiReadyForPayment={upiReadyForPayment}
        setOnline={setOnline}
        paymentsAdvancedOpen={paymentsAdvancedOpen}
        setPaymentsAdvancedOpen={setPaymentsAdvancedOpen}
        statusOnPayment={statusOnPayment}
        savePosSettings={savePosSettings}
        paymentStatusOptions={paymentStatusOptions}
      />

      {/* WHATSAPP */}

      <WhatsappSection
        whatsappSettings={whatsappSettings}
        isBusy={isBusy}
        setEnquirySettings={setEnquirySettings}
        t={t}
        setAfterOrderSettings={setAfterOrderSettings}
      />

      {/* INVOICE MESSAGE */}

      <InvoiceMessage
        invoiceMessageOpen={invoiceMessageOpen}
        setInvoiceMessageOpen={setInvoiceMessageOpen}
        isBusy={isBusy}
        paymentSettings={paymentSettings}
        setInvoiceMessage={setInvoiceMessage}
      />
    </div>
  );
}

"use client";

import PosCart from "@/components/pos/cart/pos-cart";

export function CartPane({
  readOnlyOrderView,
  showCatalog,
  mobilePane,
  tenant,
  showingPaidBill,
  paidCart,
  cart,
  draft,
  paidBill,
  customer,
  membership,
  memberships,
  setMembershipChoice,
  loadAccounts,
  accountsLoading,
  splitOpen,
  walletInfo,
  modules,
  membershipTender,
  paidPricing,
  pricing,
  mode,
  handleModeChange,
  posConfig,
  deliveryAvailable,
  bookingRecord,
  taxRate,
  setTaxRate,
  billing,
  setBilling,
  changeQty,
  addNewLine,
  changeNotes,
  staffList,
  canAssignStaff,
  isStaffUser,
  assignedStaffId,
  saveItemNote,
  setCustomerOpen,
  clearCustomer,
  customerChanged,
  setSplitPayments,
  setPaymentMode,
  setDiscountOpen,
  setMobilePane,
  paymentMode,
  tender,
  setTender,
  splitPayments,
  handleOpenSplit,
  handleCharge,
  handleOpenInvoice,
  handleSendInvoice,
  handlePrintSlip,
  printing,
  busy,
  charging,
  alreadyPaid,
  topUpDue,
  paidAmount,
  linePayments,
  chargedMode,
  success,
  handleProofUploaded,
  draftPaymentStateKey,
  posAddress,
  posSchedule,
  posNotes,
  registerEditLocked,
  isCompletedDraft,
  completedEditUnlocked,
  setCompletedEditUnlocked,
}) {
  return (
    <div
      className={`${readOnlyOrderView || !showCatalog || mobilePane === "cart" ? "flex" : "hidden"} min-h-0 flex-1 flex-col overflow-hidden rounded-t-2xl bg-card shadow-none lg:flex lg:flex-none lg:rounded-none lg:shadow-none ${readOnlyOrderView || !showCatalog ? "w-full" : ""}`}
    >
      <PosCart
        tenant={tenant}
        cart={showingPaidBill && paidCart.length ? paidCart : cart}
        customer={
          showingPaidBill && !draft ? paidBill?.customer || null : customer
        }
        membership={membership}
        memberships={memberships}
        onMembershipChange={setMembershipChoice}
        onOpenPayment={() => loadAccounts(customer?.id)}
        accountsLoading={accountsLoading}
        splitDialogOpen={splitOpen}
        walletInfo={walletInfo}
        membershipFeatureEnabled={modules.includes("membership")}
        walletFeatureEnabled={modules.includes("customerWallet")}
        applyMembership={membershipTender}
        pricing={showingPaidBill && paidCart.length ? paidPricing : pricing}
        mode={mode}
        onModeChange={handleModeChange}
        supportsDelivery={
          posConfig?.modes?.includes("delivery") || deliveryAvailable
        }
        bookingRecord={bookingRecord}
        taxRate={taxRate}
        onTaxRateChange={setTaxRate}
        billing={billing}
        onBillingChange={setBilling}
        invoiced={draft?.invoiceStatus === "issued"}
        onQtyChange={changeQty}
        onAddLine={addNewLine}
        onRemove={(id) => changeQty(id, 0)}
        onNotes={changeNotes}
        onSaveNotes={saveItemNote}
        staffList={staffList}
        canAssignStaff={canAssignStaff}
        defaultStaffId={assignedStaffId}
        onPickCustomer={() => setCustomerOpen(true)}
        onClearCustomer={clearCustomer}
        onCustomerChanged={customerChanged}
        onToggleMembership={() => {
          setSplitPayments([]);
          setPaymentMode(membershipTender ? "cash" : "membership");
        }}
        onOpenDiscount={() => setDiscountOpen(true)}
        onOpenProducts={
          showCatalog ? () => setMobilePane("products") : null
        }
        posConfig={posConfig}
        paymentMode={paymentMode}
        onPaymentModeChange={setPaymentMode}
        tender={tender}
        onTenderChange={setTender}
        splitPayments={splitPayments}
        onOpenSplit={handleOpenSplit}
        onClearSplit={() => setSplitPayments([])}
        onCharge={handleCharge}
        onOpenInvoice={readOnlyOrderView ? null : handleOpenInvoice}
        onSendInvoice={readOnlyOrderView ? null : handleSendInvoice}
        onPrintSlip={readOnlyOrderView ? null : handlePrintSlip}
        printingSlip={printing}
        busy={busy}
        charging={charging}
        alreadyPaid={showingPaidBill || alreadyPaid}
        topUpDue={showingPaidBill ? 0 : topUpDue}
        collectedAmount={showingPaidBill ? 0 : paidAmount}
        linePayments={showingPaidBill ? null : linePayments}
        chargedMode={chargedMode}
        paymentRecord={showingPaidBill ? paidBill : draft}
        paymentType={
          draft?.paymentType ||
          paidBill?.paymentType ||
          success?.paymentType ||
          ""
        }
        orderId={draft?.id || paidBill?.id || null}
        paymentScreenshot={
          draft?.paymentScreenshot || paidBill?.paymentScreenshot || ""
        }
        onProofUploaded={readOnlyOrderView ? null : handleProofUploaded}
        draftStatus={draft?.status || ""}
        paymentStateKey={draftPaymentStateKey}
        posAddress={posAddress}
        posSchedule={posSchedule}
        posNotes={posNotes}
        editLocked={registerEditLocked}
        readOnly={readOnlyOrderView}
        canUnlockEdit={
          !readOnlyOrderView &&
          !isStaffUser &&
          isCompletedDraft &&
          !completedEditUnlocked
        }
        onUnlockEdit={() => setCompletedEditUnlocked(true)}
      />
    </div>
  );
}

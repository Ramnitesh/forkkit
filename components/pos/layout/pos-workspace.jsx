"use client";

import { isFreeResourceLine } from "@/components/pos/shared/pos-utils";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useMemo } from "react";
import { Loader2 } from "lucide-react";
import { useOutletStore } from "@/lib/business/outlet-context";
import { hasPermission } from "@/lib/auth/permissions";
import { getPosConfig } from "@/lib/pos/industry-config";
import {
  resolveOrderStatusSettings,
  withCurrentStatusOption,
  statusOptionsForKind,
  canonicalStatusKey,
} from "@/lib/orders/order-status-config";
import { isResourceMode } from "@/components/pos/workspace/helpers";
import { useRegisterState } from "@/components/pos/workspace/use-register-state";
import { useUnsavedGuard } from "@/components/pos/workspace/use-unsaved-guard";
import { usePosCustomer } from "@/components/pos/workspace/use-pos-customer";
import { useRegisterLoad } from "@/components/pos/workspace/use-register-load";
import { useCartPricing } from "@/components/pos/workspace/use-cart-pricing";
import { useDraftPayload } from "@/components/pos/workspace/use-draft-payload";
import { useCartActions } from "@/components/pos/workspace/use-cart-actions";
import { useBillActions } from "@/components/pos/workspace/use-bill-actions";
import { usePaidBill } from "@/components/pos/workspace/use-paid-bill";
import { useCharge } from "@/components/pos/workspace/use-charge";
import { previousDuesFor } from "@/lib/pos/customer-dues";
import { useHeldOrders } from "@/components/pos/workspace/use-held-orders";
import { useLocalHeld } from "@/components/pos/workspace/use-local-held";
import { useOrderSave } from "@/components/pos/workspace/use-order-save";
import { useNewOrder } from "@/components/pos/workspace/use-new-order";
import { useRegisterControls } from "@/components/pos/workspace/use-register-controls";
import LoadingScreen from "@/components/common/loading-screen";
import { RegisterError } from "@/components/pos/workspace/register-error";
import { RegisterDenied } from "@/components/pos/workspace/register-denied";
import { HeaderQuickActions } from "@/components/pos/workspace/header-quick-actions";
import { WorkspaceHeader } from "@/components/pos/workspace/workspace-header";
import { RegisterPanes } from "@/components/pos/workspace/register-panes";
import { RegisterFooter } from "@/components/pos/workspace/register-footer";
import { PaidBillBar } from "@/components/pos/workspace/paid-bill-bar";
import { CurrentOrderBar } from "@/components/pos/workspace/current-order-bar";
import { NewRecordDialog } from "@/components/pos/workspace/new-record-dialog";
import {
  CustomerPickerDialog,
  DiscountDialog,
  BarcodeDialog,
  SplitPaymentDialog,
  HeldOrdersDialog,
  OrderActivityDialog,
  PaymentSuccessDialog,
  ConfirmDialog,
} from "@/components/pos/shared/pos-dialogs";
import { findCustomerById, searchCustomers } from "@/lib/pos/api";import PosProductOptionsDialog from "@/components/pos/catalog/pos-product-options-dialog";
import { resolvePaymentSettings } from "@/lib/payments/payment-settings";
import { StatusDialog } from "@/components/pos/workspace/status-dialog";
import { UnsavedPill } from "@/components/pos/workspace/unsaved-pill";

export default function PosWorkspace({ orderIdOverride } = {}) {
  const router = useRouter();

  const searchParams = useSearchParams();

  const outletId = useOutletStore((state) => state.outletId);

  const loadOrderId = orderIdOverride || searchParams.get("orderId");

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState(null);

  const [tenant, setTenant] = useState(null);

  const [user, setUser] = useState(null);

  const hasFullPosAccess =
    Boolean(user) &&
    hasPermission(user, "orders", "read") &&
    hasPermission(user, "orders", "create") &&
    hasPermission(user, "orders", "edit") &&
    hasPermission(user, "products", "read");

  const canViewLinkedOrder =
    Boolean(loadOrderId) && hasPermission(user, "orders", "read");

  const canEditLinkedOrder =
    canViewLinkedOrder && hasPermission(user, "orders", "edit");

  const readOnlyOrderView = canViewLinkedOrder && !canEditLinkedOrder;

  const canReadProducts = hasPermission(user, "products", "read");

  const [modules, setModules] = useState([]);

  const [access, setAccess] = useState(null);

  const [products, setProducts] = useState([]);

  const [categories, setCategories] = useState([]);

  const [resources, setResources] = useState([]);

  const showCatalog = canReadProducts || resources.length > 0;

  /*
   * Per-resource units still free at the register's chosen slot. `/api/
   * business/resources` supplies the catalog; this endpoint answers the
   * narrower "what is free at THIS date/time" question.
   */
  const [resourceAvailability, setResourceAvailability] = useState({});

  const [heldOrders, setHeldOrders] = useState([]);

  const [statusOpen, setStatusOpen] = useState(false);

  const [activityOpen, setActivityOpen] = useState(false);

  const [mobilePane, setMobilePane] = useState("products");

  const posConfig = useMemo(() => getPosConfig(tenant), [tenant]);

  /*
   * The tenant's resolved status workflows (lib/orders/order-status-config.js):
   * the register's status stepper and its change dialog follow the same
   * renamed / hidden steps the orders list reads. Falls back to the
   * canonical workflow until the bootstrap answers.
   */
  const statusConfig = useMemo(
    () => resolveOrderStatusSettings(tenant),
    [tenant],
  );

  const teamsEnabled = modules.includes("teams");

  const bookingsEnabled = modules.includes("bookings");

  const canOpenSale = Boolean(
    posConfig?.caps?.hasOrders ||
    posConfig?.modes?.some((configuredMode) => !isResourceMode(configuredMode)),
  );

  const canOpenBooking = bookingsEnabled;

  const showNewPosChoice = canOpenSale && canOpenBooking;

  const saleMode =
    posConfig?.modes?.find(
      (configuredMode) => !isResourceMode(configuredMode),
    ) || "pickup";

  const bookingMode =
    posConfig?.modes?.find(isResourceMode) ||
    (posConfig?.allowAppointments ? "appointment" : "booking");

  const bookingTypeLabel = posConfig?.allowAppointments
    ? "Appointment"
    : posConfig?.allowBookings || posConfig?.requireTable
      ? `${posConfig.resourceType[0].toUpperCase()}${posConfig.resourceType.slice(1)} Booking`
      : "Booking";

  const isStaffUser = String(user?.role || "").toLowerCase() === "staff";

  /* Staff follow what the owner granted them on the Team page: they assign and tag only with orders edit access. */
  const canAssignStaff =
    teamsEnabled &&
    ["owner", "manager", "super_admin", "staff"].includes(
      String(user?.role || "").toLowerCase(),
    ) &&
    hasPermission(user, "orders", "edit");

  /*
   * Each hook takes what it needs from `pos` and adds what it makes, so the
   * order here matters: React hooks and effects run in this sequence.
   */
  const pos = {
    router,
    searchParams,
    outletId,
    loadOrderId,
    loading,
    setLoading,
    setLoadError,
    tenant,
    setTenant,
    user,
    setUser,
    readOnlyOrderView,
    setModules,
    setAccess,
    products,
    setProducts,
    setCategories,
    resources,
    setResources,
    resourceAvailability,
    setResourceAvailability,
    heldOrders,
    setHeldOrders,
    setStatusOpen,
    mobilePane,
    setMobilePane,
    posConfig,
    statusConfig,
    bookingsEnabled,
    canOpenBooking,
    showNewPosChoice,
    saleMode,
    bookingMode,
    canAssignStaff,
    isStaffUser,
    teamsEnabled,
  };
  Object.assign(pos, useRegisterState(pos));
  Object.assign(pos, useUnsavedGuard(pos));
  Object.assign(pos, usePosCustomer(pos));
  Object.assign(pos, useRegisterLoad(pos));
  Object.assign(pos, useCartPricing(pos));
  Object.assign(pos, useDraftPayload(pos));
  Object.assign(pos, useCartActions(pos));
  Object.assign(pos, useLocalHeld(pos));
  Object.assign(pos, useBillActions(pos));
  Object.assign(pos, usePaidBill(pos));
  Object.assign(pos, useCharge(pos));
  Object.assign(pos, useHeldOrders(pos));
  Object.assign(pos, useOrderSave(pos));
  Object.assign(pos, useNewOrder(pos));
  Object.assign(pos, useRegisterControls(pos));

  const {
    mode,
    search,
    setSearch,
    cart,
    customer,
    membership,
    memberships,
    setMembershipChoice,
    loadAccounts,
    accountsLoading,
    walletInfo,
    manualDiscount,
    setManualDiscount,
    taxRate,
    setTaxRate,
    billing,
    setBilling,
    paymentMode,
    setPaymentMode,
    tender,
    setTender,
    splitPayments,
    setSplitPayments,
    draft,
    statusKind,
    visibleHeldOrders,
    posAddress,
    setPosAddress,
    posSchedule,
    setPosSchedule,
    posNotes,
    setPosNotes,
    quoteLoading,
    staffList,
    assignedStaffId,
    assignmentSaving,
    completedEditUnlocked,
    setCompletedEditUnlocked,
    isCompletedDraft,
    isCancelledDraft,
    assignmentLocked,
    saveBlocked,
    busy,
    charging,
    printing,
    printerReady,
    customerOpen,
    setCustomerOpen,
    newPosChoiceOpen,
    setNewPosChoiceOpen,
    discountOpen,
    setDiscountOpen,
    barcodeOpen,
    setBarcodeOpen,
    optionProduct,
    setOptionProduct,
    splitOpen,
    setSplitOpen,
    heldOpen,
    setHeldOpen,
    success,
    setSuccess,
    successOpen,
    setSuccessOpen,
    statusNote,
    setStatusNote,
    pendingStatus,
    setPendingStatus,
    statusSaving,
    confirmAction,
    setConfirmAction,
    saving,
    statusNoteDirty,
    statusDirty,
    hasUnsavedChanges,
    draftRef,
    selectCustomer,
    clearCustomer,
    customerChanged,
    performNewOrder,
    deliveryAvailable,
    membershipTender,
    pricing,
    maxDiscount,
    cartQuantities,
    bookingRecord,
    changeNotes,
    saveItemNote,
    changeQty,
    addNewLine,
    changeProductQty,
    addProduct,
    addResource,
    changeResourceQty,
    handleModeChange,
    handleKot,
    handlePrintBill,
    handleOpenInvoice,
    handleSendInvoice,
    handleHold,
    alreadyPaid,
    paidAmount,
    topUpDue,
    topUpActive,
    linePayments,
    paidBill,
    showMobilePaidStrip,
    paidCart,
    paidPricing,
    showingPaidBill,
    draftPaymentStateKey,
    chargedMode,
    handleCharge,
    handleOpenSplit,
    recallOrder,
    discardHeld,
    saveStatusDialog,
    handleResetUnsaved,
    handleSave,
    handleAssignStaff,
    assignedStaffName,
    scanBarcode,
    startNewPos,
    handleClearCart,
    exit,
    requestStatusClose,
    handlePrintPaymentSlip,
    successHasUpi,
    handleProofUploaded,
  } = pos;

  const canUsePos = hasFullPosAccess || canViewLinkedOrder;

  if (loading) {
    return (
      <div data-pos-view className="fixed inset-0 z-[60] overflow-y-auto">
        <LoadingScreen title="Opening the register..." subtitle="Loading products and order details" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div data-pos-view className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-muted p-6 sm:-m-6">
        <RegisterError loadError={loadError} exit={exit} />
      </div>
    );
  }

  if (!canUsePos) {
    return (
      <div data-pos-view className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-muted p-6 sm:-m-6">
        <RegisterDenied exit={exit} />
      </div>
    );
  }

  /*
   * The change dialog's options come from the same workflow as the stepper:
   * every enabled step in Settings order, plus the terminal states. The mode
   * only chooses the workflow (orders vs bookings/appointments); it does not
   * restrict individual steps - an owner can still move a pickup record into
   * an order step left visible in Settings, or a booking into any booking
   * step. Hide unused steps in Settings instead.
   *
   * If the record still carries a step that was hidden later, it is added as
   * a disabled current value so the Select never renders blank.
   */
  const statusOptions = withCurrentStatusOption(
    statusOptionsForKind(statusConfig, statusKind) || [],
    statusConfig,
    statusKind,
    draft?.status,
  );

  const currentStatusValue = canonicalStatusKey(draft?.status);

  const cartItemCount = cart.reduce(
    (sum, item) => sum + (isFreeResourceLine(item) ? 0 : Number(item.qty || 0)),
    0,
  );

  const showMobileBillBar =
    !readOnlyOrderView &&
    showCatalog &&
    mobilePane === "products" &&
    (showMobilePaidStrip || cart.length > 0);

  /*
   * Phones and tablets hide the app header here (globals.css), so the register
   * gets the full height; desktop keeps the header and its 3.5rem.
   *
   * iOS Safari sizes 100vh from the *large* viewport (toolbar hidden), while
   * the business layout's <main> uses min-h-[calc(100vh-3.5rem)]. Sizing the
   * register itself with 100dvh left the toolbar-height difference as blank,
   * scrollable space underneath it: the POS box was short, but <main> still
   * reserved the full 100vh. Keep the box at the 100vh height <main> expects
   * so no gap is left behind, and absorb the toolbar-sized difference as
   * bottom padding behind Safari's toolbar. The flex content box therefore
   * stays exactly 100dvh - 3.5rem tall: the nav/bill bar still sits directly
   * above the toolbar while it is visible, and the padding collapses to 0 as
   * soon as Safari hides the toolbar on scroll. Android/desktop (where
   * 100dvh === 100vh) see no change at all.
   */
  const clearDisabled =
    charging ||
    busy ||
    !cart.length ||
    readOnlyOrderView ||
    showingPaidBill ||
    (isCompletedDraft && !completedEditUnlocked);

  /*
   * Payment alone never locks the register. The record is read-only only when
   * it actually reached a terminal status (or when the mobile paid-bill view
   * is deliberately showing a snapshot). A paid-but-open order can still be
   * edited; the charge guard below still prevents collecting money twice.
   */
  const registerEditLocked =
    readOnlyOrderView ||
    showingPaidBill ||
    (isCompletedDraft && !completedEditUnlocked);

  const quickActionsDisabled = busy || charging || registerEditLocked;

  const headerQuickActions =
    cart.length > 0 && !registerEditLocked && !isCancelledDraft ? (
      <HeaderQuickActions
        posConfig={posConfig}
        handleKot={handleKot}
        quickActionsDisabled={quickActionsDisabled}
        handlePrintBill={handlePrintBill}
        handleHold={handleHold}
      />
    ) : null;

  /*
   * On phones the header stays in flow (sticky) and the bill bar is fixed at
   * the bottom. Reserve only the bill bar's height; giving the header its own
   * top padding pushed the catalog/cart underneath it and hid content.
   */
  return (
    <div
      data-pos-view
      className={`-m-4 flex h-[100vh] flex-col overflow-y-auto bg-muted sm:-m-6 lg:h-[calc(100vh-3.5rem)] lg:overflow-hidden lg:pb-0 ${
        showMobileBillBar
          ? "pb-[calc(4.5rem+env(safe-area-inset-bottom))]"
          : "pb-[env(safe-area-inset-bottom)]"
      }`}
    >
      {charging && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-foreground/40 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-xl bg-card px-4 py-3 text-xs font-semibold text-muted-foreground shadow-none">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Processing payment...
          </div>
        </div>
      )}

      <WorkspaceHeader
        draft={draft}
        loadOrderId={loadOrderId}
        mode={mode}
        statusConfig={statusConfig}
        readOnlyOrderView={readOnlyOrderView}
        setStatusOpen={setStatusOpen}
        teamsEnabled={teamsEnabled}
        assignedStaffId={assignedStaffId}
        saving={saving}
        hasUnsavedChanges={hasUnsavedChanges}
        saveBlocked={saveBlocked}
        assignmentLocked={assignmentLocked}
        headerQuickActions={headerQuickActions}
        handleSave={handleSave}
        handleResetUnsaved={handleResetUnsaved}
        handleClearCart={handleClearCart}
        clearDisabled={clearDisabled}
        cart={cart}
        success={success}
        handleOpenInvoice={handleOpenInvoice}
        exit={exit}
        setActivityOpen={setActivityOpen}
        assignmentSaving={assignmentSaving}
        canAssignStaff={canAssignStaff}
        handleAssignStaff={handleAssignStaff}
        staffList={staffList}
        assignedStaffName={assignedStaffName}
        user={user}
        isStaffUser={isStaffUser}
      />

      {readOnlyOrderView && (
        <div className="border-b border-border bg-card px-3 py-2 text-center text-xs text-muted-foreground">
          Viewing this assigned order. Orders &amp; Appointments edit access is
          required to make changes.
        </div>
      )}

      <RegisterPanes
        showCatalog={showCatalog}
        mobilePane={mobilePane}
        products={products}
        categories={categories}
        resources={resources}
        resourceAvailability={resourceAvailability}
        search={search}
        setSearch={setSearch}
        bookingRecord={bookingRecord}
        cartQuantities={cartQuantities}
        changeProductQty={changeProductQty}
        addProduct={addProduct}
        addResource={addResource}
        changeResourceQty={changeResourceQty}
        setBarcodeOpen={setBarcodeOpen}
        posConfig={posConfig}
        draft={draft}
        cart={cart}
        readOnlyOrderView={readOnlyOrderView}
        tenant={tenant}
        showingPaidBill={showingPaidBill}
        paidCart={paidCart}
        paidBill={paidBill}
        customer={customer}
        membership={membership}
        memberships={memberships}
        setMembershipChoice={setMembershipChoice}
        loadAccounts={loadAccounts}
        accountsLoading={accountsLoading}
        splitOpen={splitOpen}
        walletInfo={walletInfo}
        modules={modules}
        membershipTender={membershipTender}
        paidPricing={paidPricing}
        pricing={pricing}
        mode={mode}
        handleModeChange={handleModeChange}
        deliveryAvailable={deliveryAvailable}
        taxRate={taxRate}
        setTaxRate={setTaxRate}
        billing={billing}
        setBilling={setBilling}
        changeQty={changeQty}
        addNewLine={addNewLine}
        changeNotes={changeNotes}
        staffList={staffList}
        canAssignStaff={canAssignStaff}
        isStaffUser={isStaffUser}
        assignedStaffId={assignedStaffId}
        saveItemNote={saveItemNote}
        setCustomerOpen={setCustomerOpen}
        clearCustomer={clearCustomer}
        customerChanged={customerChanged}
        setSplitPayments={setSplitPayments}
        setPaymentMode={setPaymentMode}
        setDiscountOpen={setDiscountOpen}
        setMobilePane={setMobilePane}
        paymentMode={paymentMode}
        tender={tender}
        setTender={setTender}
        splitPayments={splitPayments}
        handleOpenSplit={handleOpenSplit}
        handleCharge={handleCharge}
        handleOpenInvoice={handleOpenInvoice}
        handleSendInvoice={handleSendInvoice}
        handlePrintSlip={handlePrintPaymentSlip}
        printing={printing}
        busy={busy}
        charging={charging}
        alreadyPaid={alreadyPaid}
        topUpDue={topUpDue}
        paidAmount={paidAmount}
        linePayments={linePayments}
        chargedMode={chargedMode}
        success={success}
        handleProofUploaded={handleProofUploaded}
        draftPaymentStateKey={draftPaymentStateKey}
        posAddress={posAddress}
        posSchedule={posSchedule}
        posNotes={posNotes}
        registerEditLocked={registerEditLocked}
        isCompletedDraft={isCompletedDraft}
        completedEditUnlocked={completedEditUnlocked}
        setCompletedEditUnlocked={setCompletedEditUnlocked}
      />

      <RegisterFooter printerReady={printerReady} quoteLoading={quoteLoading} />

      {showMobileBillBar &&
        (showMobilePaidStrip ? (
          /*
           * Keep both paid-bill actions together in the menu layout: "Bill"
           * reopens the payment layout (slip, invoice, WhatsApp) and "View
           * bill" shows the read-only itemized bill. Neither needs the live
           * cart, which is cleared when payment is collected.
           */
          <PaidBillBar
            paidBill={paidBill}
            pricing={pricing}
            setSuccess={setSuccess}
            tenant={tenant}
            setSuccessOpen={setSuccessOpen}
            setMobilePane={setMobilePane}
          />
        ) : cartItemCount > 0 ? (
          <CurrentOrderBar
            setMobilePane={setMobilePane}
            cartItemCount={cartItemCount}
            pricing={pricing}
          />
        ) : null)}

      <NewRecordDialog
        newPosChoiceOpen={newPosChoiceOpen}
        setNewPosChoiceOpen={setNewPosChoiceOpen}
        bookingTypeLabel={bookingTypeLabel}
        startNewPos={startNewPos}
        saleMode={saleMode}
        bookingMode={bookingMode}
      />

      <CustomerPickerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        customersEnabled={modules.includes("customers")}
        onSelect={selectCustomer}
        searchCustomers={searchCustomers}
        qrEnabled={modules.includes("customerQr")}
        findCustomerById={findCustomerById}
        posAddress={posAddress}
        onPosAddressChange={setPosAddress}
        posSchedule={posSchedule}
        onPosScheduleChange={setPosSchedule}
        posNotes={posNotes}
        onPosNotesChange={setPosNotes}
      />

      <DiscountDialog
        open={discountOpen}
        onOpenChange={setDiscountOpen}
        maximum={maxDiscount}
        current={manualDiscount}
        onApply={setManualDiscount}
      />

      <BarcodeDialog
        open={barcodeOpen}
        onOpenChange={setBarcodeOpen}
        products={products}
        barcodeEnabled={modules.includes("productBarcode")}
        onScan={scanBarcode}
      />

      <PosProductOptionsDialog
        product={optionProduct}
        tenant={tenant}
        onOpenChange={(open) => {
          if (!open) setOptionProduct(null);
        }}
        onConfirm={(selection) => {
          if (!optionProduct) return;

          addProduct(optionProduct, selection);
          setOptionProduct(null);
        }}
      />

      <SplitPaymentDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        total={
          !showingPaidBill && topUpActive
            ? topUpDue
            : Math.max(0, pricing.total - (pricing.pointsValue || 0)) +
              previousDuesFor({
                customer,
                paymentMode,
                blocked:
                  showingPaidBill ||
                  ["completed", "cancelled"].includes(String(draft?.status || "").toLowerCase()),
              })
        }
        allowOutstanding={Boolean(customer?.id || customer?.phone)}
        initial={splitPayments}
        onSave={setSplitPayments}
      />

      <HeldOrdersDialog
        open={heldOpen}
        onOpenChange={setHeldOpen}
        orders={visibleHeldOrders}
        statusConfig={statusConfig}
        onRecall={recallOrder}
        onDiscard={discardHeld}
      />

      <OrderActivityDialog
        open={activityOpen}
        onOpenChange={setActivityOpen}
        orderId={draft?.id || null}
      />

      <PaymentSuccessDialog
        open={successOpen}
        onOpenChange={(open) => {
          setSuccessOpen(open);

          /* Once the payment dialog is closed on a completed bill, the register is ready for the next one. */
          if (!open && isCompletedDraft && !completedEditUnlocked) performNewOrder();
        }}
        order={success}
        tenantSlug={tenant?.slug}
        invoiceMessage={resolvePaymentSettings(tenant).invoiceMessage}
        printing={printing}
        onPrintSlip={handlePrintPaymentSlip}
        onOpenInvoice={handleOpenInvoice}
        showUpiProof={successHasUpi || Boolean(success?.paymentScreenshot)}
        onProofUploaded={handleProofUploaded}
        statusConfig={statusConfig}
        statusMode={success?.mode || draft?.mode || mode}
      />

      <StatusDialog
        statusOpen={statusOpen}
        requestStatusClose={requestStatusClose}
        setStatusOpen={setStatusOpen}
        setStatusNote={setStatusNote}
        draftRef={draftRef}
        setPendingStatus={setPendingStatus}
        draft={draft}
        pendingStatus={pendingStatus}
        mode={mode}
        statusKind={statusKind}
        statusConfig={statusConfig}
        currentStatusValue={currentStatusValue}
        statusOptions={statusOptions}
        statusNote={statusNote}
        statusDirty={statusDirty}
        statusNoteDirty={statusNoteDirty}
        saveStatusDialog={saveStatusDialog}
        statusSaving={statusSaving}
        saving={saving}
      />

      {hasUnsavedChanges && (
        <UnsavedPill
          handleResetUnsaved={handleResetUnsaved}
          handleSave={handleSave}
          saving={saving}
          saveBlocked={saveBlocked}
          assignmentLocked={assignmentLocked}
        />
      )}

      {/*
       * Last in the tree so it opens above the status editor and the held
       * orders dialog too: it replaces window.confirm() for every destructive
       * register action, with the pending action held in confirmAction.
       */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={confirmAction?.title}
        description={confirmAction?.description}
        confirmLabel={confirmAction?.confirmLabel}
        onConfirm={confirmAction?.onConfirm}
      />
    </div>
  );
}

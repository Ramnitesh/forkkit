"use client";

import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, useMemo, useRef } from "react";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { useCart } from "@/lib/storefront/cart-store";
import { useCheckoutPersistence } from "@/components/slug/cart/use-checkout-persistence";
import { useCartStoreConfig } from "@/components/slug/cart/use-cart-store-config";
import { useCartCustomer } from "@/components/slug/cart/use-cart-customer";
import { useCartDelivery } from "@/components/slug/cart/use-cart-delivery";
import { useLinkedResource } from "@/components/slug/cart/use-linked-resource";
import { getCartTotals } from "@/components/slug/cart/cart-totals";
import { createCartActions } from "@/components/slug/cart/cart-actions";
import { CheckoutHeader } from "@/components/slug/cart/checkout-header";
import { EmptyCart } from "@/components/slug/cart/empty-cart";
import { OrderReview } from "@/components/slug/cart/order-review";
import { StoreLoading } from "@/components/slug/cart/store-loading";
import { FulfillmentCard } from "@/components/slug/cart/fulfillment-card";
import { OrderDetailsCard } from "@/components/slug/cart/order-details-card";
import { InstructionsCard } from "@/components/slug/cart/instructions-card";
import { OrderSummary } from "@/components/slug/cart/order-summary";
import { TrustStrip } from "@/components/slug/cart/trust-strip";
import { MobileActionBar } from "@/components/slug/cart/mobile-action-bar";
import { GuestOrderDone } from "@/components/slug/cart/guest-order-done";
import { allowsGuestDineIn, offersScheduling } from "@/lib/pos/pos-settings";
import DeliveryLocationPicker from "@/components/slug/common/delivery-location-picker";
import { getTenantCoordinates } from "@/lib/orders/delivery";

function CartPageContent() {
  const { slug } = useParams();

  /*
   * The gate in front of the submit button. Only `openSoftLogin` is needed
   * here - the session it hands back arrives as a callback argument, because
   * the token has to reach `placeOrder` in the same tick and state does not
   * get there in time.
   */
  const { openSoftLogin, openProduct } = useStorefrontSession();

  /*
   * Outlet choice made on the storefront (localStorage, per slug).
   * Sent along at checkout so the order lands on the right branch.
   */
  const [outletId, setOutletId] = useState(null);

  useEffect(() => {
    if (!slug) return;

    try {
      setOutletId(localStorage.getItem(`indocia-outlet-${slug}`) || null);
    } catch {
      setOutletId(null);
    }
  }, [slug]);

  const router = useRouter();

  const { items, updateQty, removeItem, clear } = useCart();

  const [mode, setMode] = useState("pickup");

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    addressDetails: "",
    /*
     * Retail-style delivery verification. Food businesses use the coordinates
     * below instead; both flow through evaluateDelivery so the cart and the
     * checkout API apply the same rule.
     */
    pincode: "",
    tableNumber: "",
    notes: "",
    occasion: "",
    staffId: "",
    scheduledAt: "",
    googleMapsUrl: "",
    /*
     * Map/current-location coordinates measure the delivery radius and fee.
     * They survive address edits (for example, adding flat/building details)
     * and reset only when a different saved address is selected.
     */
    latitude: null,
    longitude: null,
    /*
     * How the customer chose to settle - "whatsapp" (confirm/pay in chat)
     * or "cod" (cash on delivery). Only offered when the business has
     * switched COD on; see resolvePaymentSettings.
     */
    paymentMethod: "whatsapp",
  });

  const fullDeliveryAddress = useMemo(
    () =>
      [form.addressDetails.trim(), form.address.trim()]
        .filter(Boolean)
        .join(", "),
    [form.address, form.addressDetails],
  );

  const [placing, setPlacing] = useState(false);

  const placingRef = useRef(false);

  /*
   * The payment choice is kept in a ref as well as form state so an explicit
   * COD click survives the verification detour: React state has not caught up
   * by the time the just-verified session retries the order in the same tick.
   */
  const paymentMethodRef = useRef("whatsapp");

  /*
   * Store UPI is the payment rail when the business added a UPI ID in Settings
   * -> Payments. After Order Now the customer lands on the order's own
   * checkout URL rather than an in-page popup.
   */
  const [brokenImages, setBrokenImages] = useState({});

  /*
   * Saved addresses are managed inside the delivery details sheet. `useNewAddress`
   * marks a freshly pinned address that is not in the saved list yet.
   */
  const [useNewAddress, setUseNewAddress] = useState(false);

  const [useWallet, setUseWallet] = useState(false);

  const [usePoints, setUsePoints] = useState(false);

  const [useMembership, setUseMembership] = useState(false);

  /*
   * Has the server asked for a name?
   *
   * The name is a label on the phone, and a label the store already holds
   * should never be typed twice - worse, typing it lets one person's order be
   * filed under a spelling their account doesn't use. So it isn't asked for
   * up front: the phone is submitted on its own, and /api/checkout either
   * takes the name from the account or answers 400 `name_required`, which is
   * the only thing that reveals this field.
   *
   * There is deliberately no client-side check for whether the number is on
   * file. That question was asked here before, and asking it made the form
   * announce "we already have your details" to anyone who typed a number -
   * including someone who simply mistyped and landed on a real customer. The
   * phone is not a credential, so the form has nothing to say about it until
   * the number is proved.
   */
  const [nameAsked, setNameAsked] = useState(false);

  const { checkoutClearedRef } = useCheckoutPersistence({
    slug,
    setMode,
    setForm,
    setUseWallet,
    setUsePoints,
    setUseMembership,
    setUseNewAddress,
    setNameAsked,
    mode,
    form,
    useWallet,
    usePoints,
    useMembership,
    useNewAddress,
    nameAsked,
  });

  const {
    tenant,
    staffList,
    isSalon,
    showStaffPreference,
    productLabel,
    cod,
    online,
    upi,
    storeUpiReady,
    brandColor,
    brandSolidStyle,
    brandSoftStyle,
    whatsappSettings,
    returnSettings,
    storefrontModes,
    orderConfig,
  } = useCartStoreConfig({ setMode, slug, setForm });

  useLinkedResource({ slug, storefrontModes, setMode, setForm });

  const {
    customerAuth,
    setCustomerAuth,
    savedAddresses,
    setSavedAddresses,
    wallet,
    myMembership,
    loadCustomerExtras,
  } = useCartCustomer({ setUseWallet, slug, setForm });

  /*
   * A signed-in customer already has both fields answered, so they aren't
   * shown at all. The number comes from the verified token, which is the
   * whole reason /api/checkout trusts it over anything typed here.
   */
  const isLinked = Boolean(
    customerAuth?.token && customerAuth?.customer?.phone,
  );

  const {
    savingAddress,
    deliveryDetailsOpen,
    setDeliveryDetailsOpen,
    locationPickerOpen,
    setLocationPickerOpen,
    handleSelectDeliveryLocation,
    deliverySettings,
    deliveryVerificationMode,
    deliveryCoords,
    deliveryLocationRequired,
    needsPinnedDeliveryLocation,
    shouldSaveDeliveryAddress,
    deliveryPincode,
    deliveryEvaluation,
    displayDeliveryAddress,
    selectSavedAddress,
    enterNewAddress,
    handleDeliveryDetailsDone,
  } = useCartDelivery({
    slug,
    fullDeliveryAddress,
    savedAddresses,
    setSavedAddresses,
    setCustomerAuth,
    setForm,
    setUseNewAddress,
    tenant,
    form,
    isLinked,
    isSalon,
    mode,
    storefrontModes,
    setMode,
  });

  const {
    subtotal,
    deliveryFee,
    total,
    membershipDiscount,
    membershipEstimate,
    pointsValue,
    walletApplied,
    payable,
    belowMin,
  } = getCartTotals({
    items,
    tenant,
    isSalon,
    mode,
    deliveryEvaluation,
    customerAuth,
    myMembership,
    useMembership,
    usePoints,
    wallet,
    useWallet,
  });

  const guest = !isSalon && !isLinked && mode === "dine-in" && allowsGuestDineIn(tenant);

  const [guestOrder, setGuestOrder] = useState(null);

  /* A time typed for another mode must not travel with an order that has none. */
  const canSchedule = offersScheduling(tenant, mode);
  const orderForm = canSchedule ? form : { ...form, scheduledAt: "" };

  const { selectPaymentMethod, handlePlaceOrder, sendEnquiry } = createCartActions({
    openSoftLogin,
    guest,
    onGuestOrder: setGuestOrder,
    form: orderForm,
    isSalon,
    setCustomerAuth,
    setNameAsked,
    setForm,
    loadCustomerExtras,
    cod,
    paymentMethodRef,
    placingRef,
    mode,
    fullDeliveryAddress,
    deliveryLocationRequired,
    deliveryCoords,
    deliveryEvaluation,
    customerAuth,
    tenant,
    items,
    whatsappSettings,
    total,
    orderConfig,
    nameAsked,
    belowMin,
    setPlacing,
    slug,
    deliveryPincode,
    outletId,
    useWallet,
    usePoints,
    walletApplied,
    wallet,
    useMembership,
    showStaffPreference,
    subtotal,
    deliveryFee,
    staffList,
    clear,
    checkoutClearedRef,
    router,
  });

  /*
   * Phone verification happens from the order button, and delivery addresses
   * live in the fulfillment card. Keep this card only for order-specific
   * details that still need to be collected here.
   */
  const showDetailsCard =
    (nameAsked && !guest) ||
    canSchedule ||
    (showStaffPreference && staffList.length > 0);

  const selectedPaymentMethod = cod.enabled ? form.paymentMethod : "whatsapp";

  const primaryMethod =
    selectedPaymentMethod === "cod"
      ? "cod"
      : online.enabled
        ? "whatsapp"
        : selectedPaymentMethod;

  const primaryLabel = isSalon
    ? orderConfig.submitLabel
    : online.enabled && primaryMethod !== "cod" && (!guest || storeUpiReady)
      ? "Pay Now"
      : "Order Now";

  return (
    <div
      className="min-h-screen pb-28 lg:pb-10"
      style={{
        background: tenant?.bgTint || "#f8fafc",
      }}
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Checkout header and progress */}
        <CheckoutHeader
          slug={slug}
          isSalon={isSalon}
          brandSolidStyle={brandSolidStyle}
        />

        {guestOrder && items.length === 0 ? (
          <GuestOrderDone slug={slug} order={guestOrder} brandSolidStyle={brandSolidStyle} />
        ) : items.length === 0 ? (
          <EmptyCart isSalon={isSalon} slug={slug} tenant={tenant} />
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-8">
              {/* Order review */}
              <OrderReview
                brandSoftStyle={brandSoftStyle}
                items={items}
                slug={slug}
                brandColor={brandColor}
                removeItem={removeItem}
                openProduct={openProduct}
                brokenImages={brokenImages}
                setBrokenImages={setBrokenImages}
                productLabel={productLabel}
                tenant={tenant}
                isSalon={isSalon}
                updateQty={updateQty}
              />

              {/* Tenant-dependent details */}
              {!tenant ? (
                <StoreLoading />
              ) : (
                <>
                  {/* Fulfillment */}
                  <FulfillmentCard
                    orderConfig={orderConfig}
                    mode={mode}
                    brandSoftStyle={brandSoftStyle}
                    setMode={setMode}
                    brandColor={brandColor}
                    isSalon={isSalon}
                    form={form}
                    setForm={setForm}
                    displayDeliveryAddress={displayDeliveryAddress}
                    setDeliveryDetailsOpen={setDeliveryDetailsOpen}
                    brandSolidStyle={brandSolidStyle}
                    fullDeliveryAddress={fullDeliveryAddress}
                    deliveryDetailsOpen={deliveryDetailsOpen}
                    enterNewAddress={enterNewAddress}
                    useNewAddress={useNewAddress}
                    isLinked={isLinked}
                    savedAddresses={savedAddresses}
                    setLocationPickerOpen={setLocationPickerOpen}
                    selectSavedAddress={selectSavedAddress}
                    deliveryVerificationMode={deliveryVerificationMode}
                    deliveryEvaluation={deliveryEvaluation}
                    needsPinnedDeliveryLocation={needsPinnedDeliveryLocation}
                    deliveryCoords={deliveryCoords}
                    deliverySettings={deliverySettings}
                    deliveryLocationRequired={deliveryLocationRequired}
                    handleDeliveryDetailsDone={handleDeliveryDetailsDone}
                    savingAddress={savingAddress}
                    shouldSaveDeliveryAddress={shouldSaveDeliveryAddress}
                  />

                  {/* Order-specific details */}
                  {showDetailsCard && (
                    <OrderDetailsCard
                      isSalon={isSalon}
                      nameAsked={nameAsked && !guest}
                      form={form}
                      setForm={setForm}
                      canSchedule={canSchedule}
                      tenant={tenant}
                      showStaffPreference={showStaffPreference}
                      staffList={staffList}
                    />
                  )}

                  {/* Special instructions */}
                  <InstructionsCard
                    isSalon={isSalon}
                    form={form}
                    setForm={setForm}
                    brandSoftStyle={brandSoftStyle}
                  />
                </>
              )}
            </section>

            {/* Sticky summary */}
            <aside className="space-y-4 lg:sticky lg:top-6 lg:col-span-4">
              <OrderSummary
                isSalon={isSalon}
                subtotal={subtotal}
                orderConfig={orderConfig}
                mode={mode}
                needsPinnedDeliveryLocation={needsPinnedDeliveryLocation}
                deliveryCoords={deliveryCoords}
                deliveryEvaluation={deliveryEvaluation}
                deliverySettings={deliverySettings}
                deliveryFee={deliveryFee}
                useMembership={useMembership}
                membershipDiscount={membershipDiscount}
                membershipEstimate={membershipEstimate}
                tenant={tenant}
                payable={payable}
                belowMin={belowMin}
                placing={placing}
                handlePlaceOrder={handlePlaceOrder}
                primaryMethod={primaryMethod}
                brandSolidStyle={brandSolidStyle}
                primaryLabel={primaryLabel}
                whatsappSettings={whatsappSettings}
                sendEnquiry={sendEnquiry}
                online={online}
                selectedPaymentMethod={selectedPaymentMethod}
                brandSoftStyle={brandSoftStyle}
                selectPaymentMethod={selectPaymentMethod}
                brandColor={brandColor}
                storeUpiReady={storeUpiReady}
                upi={upi}
                cod={cod}
                customerAuth={customerAuth}
                myMembership={myMembership}
                setUseMembership={setUseMembership}
                wallet={wallet}
                usePoints={usePoints}
                setUsePoints={setUsePoints}
                pointsValue={pointsValue}
                useWallet={useWallet}
                setUseWallet={setUseWallet}
                walletApplied={walletApplied}
              />

              {/* Trust strip */}
              <TrustStrip returnSettings={returnSettings} />
            </aside>
          </div>
        )}
      </div>

      {/* Mobile action bar */}
      {items.length > 0 && tenant && (
        <MobileActionBar
          isSalon={isSalon}
          payable={payable}
          whatsappSettings={whatsappSettings}
          placing={placing}
          tenant={tenant}
          sendEnquiry={sendEnquiry}
          belowMin={belowMin}
          handlePlaceOrder={handlePlaceOrder}
          primaryMethod={primaryMethod}
          brandSolidStyle={brandSolidStyle}
          primaryLabel={primaryLabel}
        />
      )}

      {locationPickerOpen && (
        <DeliveryLocationPicker
          initialLocation={deliveryCoords}
          fallbackCenter={getTenantCoordinates(tenant)}
          brandColor={brandColor}
          onClose={() => setLocationPickerOpen(false)}
          onSelect={handleSelectDeliveryLocation}
        />
      )}
    </div>
  );
}

/*
 * Key the cart by store so switching between two storefronts in the same tab
 * remounts it. Without this, a half-filled address or checkout toggle from
 * one store could survive into another store's cart.
 */
export default function CartPage() {
  const { slug } = useParams();

  return <CartPageContent key={slug} />;
}

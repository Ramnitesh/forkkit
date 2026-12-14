import { toast } from "sonner";
import { sendCartEnquiry } from "./whatsapp-enquiry";
import { submitCartOrder } from "./place-order";

/*
 * What the cart's buttons do. Rebuilt on every render, so each handler reads
 * the values of the render that created it.
 */
export function createCartActions(deps) {
  const {
    openSoftLogin,
    guest,
    onGuestOrder,
    form,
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
  } = deps;

  /* =========================================================
     IDENTITY GATE
     ========================================================= */

  /*
   * Prove the number before the order goes out.
   *
   * The sheet opens here rather than after a rejection. /api/checkout answers
   * 409 `otp_required` whenever the number already belongs to an account,
   * which meant a first-time guest and a returning customer got visibly
   * different treatment for the same button press - and only the second was
   * told why. Gating up front gives everyone the same step, and the 409
   * handling further down now only fires for a session that went stale while
   * the cart was open.
   *
   * The name is not asked for here, and that is deliberate. The sheet collects
   * it only after the number has been proved, and only when the account turns
   * out to have none. Asking earlier tells anyone who mistyped into a real
   * customer's number that it was one.
   */
  const askForVerification = (phone) => {
    openSoftLogin({
      initialPhone: phone || form.phone || "",
      reason: isSalon
        ? "Verify your number to book your appointment."
        : "Verify your number to place your order.",

      onVerified: ({ token, customer }) =>
        withVerifiedSession({ token, customer }),
    });
  };

  /*
   * Carry on with a session the customer has just proved.
   *
   * The token is handed to `placeOrder` as an argument rather than left to
   * arrive through `customerAuth`.
   *
   * `setCustomerAuth` does not change `customerAuth` until React re-renders,
   * and this continues in the same tick - so a retry that read the state, the
   * obvious way to write it, sends no Authorization header at all. The server
   * sees an existing number with no token, answers 409 `otp_required` a second
   * time, and the sheet reopens and re-sends the SMS. Clicking the button
   * again repeats exactly that, which reads to the customer as a dead button.
   */
  const withVerifiedSession = async ({ token, customer }) => {
    setCustomerAuth({ token, customer });

    setNameAsked(false);

    /*
     * Identity is the session's, not the form's, so the verified number wins
     * over whatever was sitting in the field before.
     */
    setForm((prev) => ({
      ...prev,
      name: customer?.name || prev.name || "",
      phone: customer?.phone || prev.phone || "",
    }));

    /*
     * This customer may have a wallet balance and an active membership that
     * were invisible a moment ago, and both change what they are about to be
     * charged. Reload them now rather than on their next visit.
     */
    await loadCustomerExtras(token);

    await placeOrder({ authToken: token, customer });
  };

  /*
   * Payment choice in the checkout sidebar. COD is an explicit opt-in so the
   * UPI sheet is skipped when the customer picks it; every other choice uses
   * the default "whatsapp" method the server treats as pay/confirm directly.
   */
  const selectPaymentMethod = (method) => {
    if (!cod.enabled) return;

    const next = method === "cod" ? "cod" : "whatsapp";

    paymentMethodRef.current = next;
    setForm((prev) => ({ ...prev, paymentMethod: next }));
  };

  /*
   * The submit button.
   *
   * A signed-in customer goes straight through. Everyone else proves their
   * number first and the order goes out the moment it checks out - there is no
   * second confirmation click, because the form and the WhatsApp message are
   * already filled in by then.
   */
  const handlePlaceOrder = (method) => {
    if (placingRef.current) return;

    /*
     * Check delivery before starting the guest OTP flow: sending a code for an
     * order that cannot be delivered anyway is a dead end for the customer.
     * `placeOrder` repeats the check after verification as the final guard.
     */
    if (!isSalon && mode === "delivery") {
      if (!fullDeliveryAddress.trim()) {
        return toast.error("Delivery address is required");
      }

      if (deliveryLocationRequired && !deliveryCoords) {
        return toast.error(
          "Pin your delivery location so we can calculate the distance and fee.",
        );
      }

      if (!deliveryEvaluation.eligible) {
        return toast.error(
          deliveryEvaluation.reason ||
            "Delivery is not available for this address",
        );
      }
    }

    const requestedMethod = cod.enabled
      ? method || paymentMethodRef.current || form.paymentMethod || "whatsapp"
      : "whatsapp";

    paymentMethodRef.current = requestedMethod;

    if (requestedMethod !== form.paymentMethod) {
      setForm((prev) => ({ ...prev, paymentMethod: requestedMethod }));
    }

    if (!guest && !customerAuth?.token) {
      return askForVerification(form.phone);
    }

    return placeOrder();
  };

  const sendEnquiry = () =>
    sendCartEnquiry({
      tenant,
      items,
      whatsappSettings,
      total,
      customerAuth,
      form,
      orderConfig,
      mode,
    });

  const placeOrder = (options) =>
    submitCartOrder(
      {
        placingRef,
        guest,
        onGuestOrder,
        customerAuth,
        form,
        fullDeliveryAddress,
        tenant,
        items,
        isSalon,
        nameAsked,
        mode,
        deliveryLocationRequired,
        deliveryCoords,
        deliveryEvaluation,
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
        cod,
        paymentMethodRef,
        askForVerification,
        setNameAsked,
        subtotal,
        deliveryFee,
        total,
        staffList,
        clear,
        checkoutClearedRef,
        whatsappSettings,
        router,
      },
      options,
    );

  return { selectPaymentMethod, handlePlaceOrder, sendEnquiry };
}

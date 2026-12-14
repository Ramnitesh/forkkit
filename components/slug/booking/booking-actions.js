import { validateBookingForm } from "./validate-booking";
import { submitBookingRequest } from "./submit-booking";

/*
 * Verification and submission. Rebuilt on every render, so each handler reads
 * the values of the render that created it.
 */
export function createBookingActions(deps) {
  const {
    openSoftLogin,
    phone,
    setCustomerAuth,
    setNameAsked,
    setPhone,
    setName,
    name,
    loadCustomerExtras,
    customerAuth,
    nameAsked,
    date,
    config,
    checkOut,
    selectedResourceIds,
    time,
    guests,
    address,
    template,
    selectedService,
    serviceCombinationUnavailable,
    setPlacing,
    stayRooms,
    slug,
    selectedResourceId,
    selectedResourceQuantities,
    stayNights,
    selectedResourceUnits,
    stayTimes,
    showStaffPreference,
    selectedStaffId,
    notes,
    walletApplied,
    wallet,
    useWallet,
    isCustomerLinked,
    useMembership,
    stayTotal,
    submittedServicePrice,
    variantSelection,
    clearSavedForm,
    staffList,
    setPlaced,
    router,
  } = deps;

  const validateForm = (identity) =>
    validateBookingForm(
      {
        name,
        phone,
        nameAsked,
        date,
        config,
        checkOut,
        selectedResourceIds,
        time,
        guests,
        address,
        template,
        selectedService,
      },
      identity,
    );

  const submitBooking = (options) =>
    submitBookingRequest(
      {
        serviceCombinationUnavailable,
        customerAuth,
        name,
        phone,
        address,
        validateForm,
        setPlacing,
        config,
        stayRooms,
        slug,
        selectedResourceId,
        selectedResourceIds,
        selectedResourceQuantities,
        date,
        checkOut,
        stayNights,
        guests,
        selectedResourceUnits,
        stayTimes,
        showStaffPreference,
        selectedStaffId,
        time,
        notes,
        walletApplied,
        wallet,
        useWallet,
        isCustomerLinked,
        useMembership,
        stayTotal,
        selectedService,
        submittedServicePrice,
        variantSelection,
        askForVerification,
        setNameAsked,
        clearSavedForm,
        staffList,
        setPlaced,
        router,
      },
      options,
    );

  /* =========================================================
     IDENTITY GATE
     ========================================================= */

  /*
   * Prove the number before the booking goes out.
   *
   * The sheet opens here rather than after a rejection. /api/booking answers
   * 409 `otp_required` whenever the number already belongs to an account, which
   * meant a first-time guest and a returning customer got visibly different
   * treatment for the same button press - and only the second was told why.
   * Gating up front gives everyone the same step, and the 409 handling further
   * down now only fires for a session that went stale while the form was open.
   *
   * The name is not asked for here, and that is deliberate. The sheet collects
   * it only after the number has been proved, and only when the account turns
   * out to have none. Asking earlier tells anyone who mistyped into a real
   * customer's number that it was one.
   */
  function askForVerification(target) {
    openSoftLogin({
      initialPhone: target || phone || "",
      reason: "Verify your number to confirm your booking.",

      onVerified: ({ token, customer }) =>
        withVerifiedSession({ token, customer }),
    });
  }

  /*
   * Carry on with a session the customer has just proved.
   *
   * Adopting it is the point - the booking is attached to an account, so their
   * history tab is signed in afterwards without a second login, and the retry
   * can carry the token the server asks for.
   */
  async function withVerifiedSession({ token, customer }) {
    setCustomerAuth({ token, customer });

    setNameAsked(false);

    /* Identity is the session's, not the form's, so the verified number and
       name win over whatever was sitting in the fields before. */
    setPhone(customer?.phone || phone);
    setName(customer?.name || name);

    /* A newly linked customer may have a wallet balance and an active
       membership that were invisible a moment ago, and both change what they
       are about to be charged. Reloaded *before* the request goes out, and
       awaited, so the wallet debit they just opted into is not racing the
       submit that spends it. */
    await loadCustomerExtras(token);

    await submitBooking({ authToken: token, customer });
  }

  /*
   * The submit button.
   *
   * A linked customer goes straight through. Everyone else proves their number
   * first, and the booking goes out the moment it checks out - the form is
   * already filled in, so there is no second confirmation click.
   */
  async function handleSubmit(event) {
    event.preventDefault();

    if (!validateForm()) return;

    if (!customerAuth?.token) {
      return askForVerification(phone);
    }

    await submitBooking();
  }

  return { handleSubmit };
}

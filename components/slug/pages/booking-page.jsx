"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import { resolveTeamSettings } from "@/lib/business/team-settings";
import { bookingConfigs } from "@/components/slug/booking/config";
import { useBookingSearch } from "@/components/slug/booking/use-booking-search";
import { resolveStayTimes } from "@/lib/business/business-hours";
import { getBookingDates, getLocalDateString } from "@/components/slug/booking/date-utils";
import { useServiceOptions } from "@/components/slug/booking/use-service-options";
import { useResourceSelection } from "@/components/slug/booking/use-resource-selection";
import { useBookingAvailability } from "@/components/slug/booking/use-booking-availability";
import { useBookingResources } from "@/components/slug/booking/use-booking-resources";
import { useBookingCustomer } from "@/components/slug/booking/use-booking-customer";
import { useBookingDraft } from "@/components/slug/booking/use-booking-draft";
import { useTimeSlots } from "@/components/slug/booking/use-time-slots";
import { useBookingCalendar } from "@/components/slug/booking/use-booking-calendar";
import { useBookingPricing } from "@/components/slug/booking/use-booking-pricing";
import { createBookingActions } from "@/components/slug/booking/booking-actions";
import { BookingHeader } from "@/components/slug/booking/booking-header";
import { BookingIntro } from "@/components/slug/booking/booking-intro";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { DateSection } from "@/components/slug/booking/date-section";
import { StaySection } from "@/components/slug/booking/stay-section";
import { TimeSection } from "@/components/slug/booking/time-section";
import { DetailsSection } from "@/components/slug/booking/details-section";
import { PaymentSummary } from "@/components/slug/booking/payment-summary";
import { MembershipNotice } from "@/components/slug/booking/membership-notice";
import { DesktopSubmitButton } from "@/components/slug/booking/desktop-submit-button";
import { toDisplayName } from "@/lib/core/display-name";
import { MobileSubmitBar } from "@/components/slug/booking/mobile-submit-bar";

export default function BookingPage({ data }) {
  const searchParams = useSearchParams();

  const router = useRouter();

  /*
   * The gate in front of the submit button, and the one owner of the stored
   * link - `openSoftLogin` because the session it hands back arrives as a
   * callback argument (the token has to reach `submitBooking` in the same tick,
   * and state does not get there in time), and `signOut` so unlinking here
   * empties the avatar in the corner too.
   */
  const { openSoftLogin, signOut } = useStorefrontSession();

  const t = data?.tenant || {};

  /* Off unless Team & Staff explicitly switched it on. */
  const showStaffPreference = resolveTeamSettings(t).showStaffPreference;

  const template = t.template || "restaurant";

  const config = bookingConfigs[template] || bookingConfigs.restaurant;

  const slug = t.slug || data?.slug || "";

  const {
    serviceId,
    requestedCheckIn,
    requestedCheckOut,
    requestedGuests,
    roomsFilter,
    requestedRoomIds,
    requestedRoomIdsKey,
    requestedRoomQuantities,
    requestedRoomId,
  } = useBookingSearch({ searchParams });

  const stayTimes = useMemo(
    () => resolveStayTimes(t.businessHours),
    [t.businessHours],
  );

  const bookingDates = useMemo(() => getBookingDates(30), []);

  const today = getLocalDateString();

  const {
    selectedService,
    variantIdx,
    setVariantIdx,
    selectedAddons,
    setSelectedAddons,
    variantSelection,
    serviceOnlyPrice,
    serviceCombinationUnavailable,
  } = useServiceOptions({ serviceId, data });

  const [dateWindowStart, setDateWindowStart] = useState(0);

  const [placing, setPlacing] = useState(false);

  /*
   * Latched the moment the booking exists, and never cleared.
   *
   * This is what switches off the "save my incomplete form" effect. Checking
   * `placing` would not do: the effect that wipes the stored form runs while
   * `placing` is still true, so the very next render - the one that clears it
   * - would write the same form straight back and hand the customer's next
   * visit a booking that already happened.
   */
  const [placed, setPlaced] = useState(false);

  const [name, setName] = useState("");

  const [phone, setPhone] = useState("");

  /*
   * Has the server asked for a name?
   *
   * The name is a label on the phone, and a label the salon already holds
   * should never be typed twice - worse, typing it files the booking under a
   * spelling the account doesn't use. So it isn't asked for up front: the
   * phone is submitted on its own, and /api/booking either takes the name
   * from the account or answers 400 `name_required`, which is the only thing
   * that reveals the field.
   *
   * There is deliberately no client-side check for whether the number is on
   * file. That question was asked here before, and asking it made the form
   * announce "we already have your details" to anyone who typed a number -
   * including someone who simply mistyped and landed on a real customer. The
   * phone is not a credential, so the form has nothing to say about it until
   * the number is proved.
   */
  const [nameAsked, setNameAsked] = useState(false);

  const [date, setDate] = useState(() => {
    if (requestedCheckIn && requestedCheckIn >= today) return requestedCheckIn;
    return today;
  });

  const [time, setTime] = useState("");

  /*
   * Check-out date for a stay (hotel/guest house). Only used when
   * `config.stay`; defaults to the night after check-in, or to the date the
   * hotel search actually picked.
   */
  const [checkOut, setCheckOut] = useState(() => {
    if (requestedCheckOut && requestedCheckOut > (requestedCheckIn || today)) {
      return requestedCheckOut;
    }

    const next = new Date(`${requestedCheckIn || today}T00:00:00`);
    next.setDate(next.getDate() + 1);
    return getLocalDateString(next);
  });

  const [guests, setGuests] = useState(() => String(requestedGuests || 2));

  const [address, setAddress] = useState("");

  const [notes, setNotes] = useState("");

  const [activePeriod, setActivePeriod] = useState("Morning");

  const [showMoreTimes, setShowMoreTimes] = useState(false);

  const [timeConfirmed, setTimeConfirmed] = useState(false);

  // Custom calendar
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [calendarMonth, setCalendarMonth] = useState(() => {
    const initialDate = new Date();

    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });

  const {
    resources,
    setResources,
    selectedResourceId,
    selectedResourceIds,
    selectedResourceQuantities,
    applyResourceSelection,
    showAllRooms,
    setShowAllRooms,
    resourceNoun,
    stayNights,
    stayRooms,
    selectedResourceUnits,
    stayTotal,
    staffList,
    setStaffList,
    selectedStaffId,
    setSelectedStaffId,
  } = useResourceSelection({ requestedRoomId, requestedRoomQuantities, config, date, checkOut });

  const {
    bookedSlots,
    slotAvailability,
    resourceAvailability,
    availabilityLoading,
    roomAvailability,
  } = useBookingAvailability({ slug, date, config, selectedResourceId, checkOut });

  const {
    visibleStayResources,
    maxResourceUnits,
    toggleStayRoom,
    bumpResourceQuantity,
  } = useBookingResources({
    resources,
    roomAvailability,
    roomsFilter,
    config,
    requestedRoomId,
    requestedRoomIds,
    applyResourceSelection,
    requestedRoomQuantities,
    setShowAllRooms,
    requestedRoomIdsKey,
    requestedCheckIn,
    today,
    setDate,
    requestedCheckOut,
    setCheckOut,
    requestedGuests,
    setGuests,
    slug,
    setResources,
    showStaffPreference,
    setStaffList,
    setSelectedStaffId,
    resourceAvailability,
    selectedResourceQuantities,
  });

  const {
    customerAuth,
    setCustomerAuth,
    wallet,
    useWallet,
    setUseWallet,
    useMembership,
    setUseMembership,
    myMembership,
    customerAuthResolved,
    loadCustomerExtras,
    unlinkCustomer,
  } = useBookingCustomer({ slug, setPhone, setName, signOut, setNameAsked });

  const { clearSavedForm } = useBookingDraft({
    slug,
    setName,
    setPhone,
    setDate,
    setCheckOut,
    setTime,
    setTimeConfirmed,
    requestedGuests,
    setGuests,
    requestedRoomId,
    applyResourceSelection,
    setAddress,
    setNotes,
    setActivePeriod,
    setCalendarMonth,
    placed,
    name,
    phone,
    date,
    checkOut,
    time,
    guests,
    selectedResourceIds,
    selectedResourceQuantities,
    address,
    notes,
    activePeriod,
  });

  const {
    isDayClosed,
    closedDayKey,
    slotStep,
    timeSlots,
    getSlotStatus,
    groupedAvailableTimeSlots,
    currentPeriodSlots,
    availablePeriodSlots,
    visibleTimeSlots,
  } = useTimeSlots({
    t,
    date,
    today,
    slotAvailability,
    bookedSlots,
    time,
    availabilityLoading,
    setTime,
    setTimeConfirmed,
    activePeriod,
    setActivePeriod,
    showMoreTimes,
  });

  const {
    visibleDates,
    canGoPreviousDates,
    canGoNextDates,
    calendarDays,
    canGoPreviousCalendarMonth,
    canGoNextCalendarMonth,
    selectDate,
    selectTime,
    moveDateWindow,
    handleCalendarDateSelect,
    moveCalendarMonth,
  } = useBookingCalendar({
    bookingDates,
    dateWindowStart,
    calendarMonth,
    setDate,
    setTime,
    setTimeConfirmed,
    setShowMoreTimes,
    setCalendarMonth,
    setDateWindowStart,
    today,
    setShowDatePicker,
  });

  const {
    servicePrice,
    submittedServicePrice,
    linkedPhone,
    isCustomerLinked,
    membershipBlocker,
    membershipDiscount,
    payableBeforeWallet,
    walletApplied,
    payable,
  } = useBookingPricing({
    config,
    stayRooms,
    stayTotal,
    serviceOnlyPrice,
    customerAuth,
    phone,
    myMembership,
    selectedService,
    setUseMembership,
    setUseWallet,
    useMembership,
    useWallet,
    wallet,
  });

  const { handleSubmit } = createBookingActions({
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
  });

  function handleBack() {
    router.back();
  }

  return (
    <main className="min-h-screen bg-neutral-50 pb-32 md:pb-12">
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 sm:px-6">
        {/* Header */}
        <BookingHeader handleBack={handleBack} t={t} config={config} />

        {/* Intro */}
        <BookingIntro
          config={config}
          template={template}
          selectedService={selectedService}
          t={t}
          router={router}
          slug={slug}
          servicePrice={servicePrice}
          variantSelection={variantSelection}
          variantIdx={variantIdx}
          setVariantIdx={setVariantIdx}
          serviceCombinationUnavailable={serviceCombinationUnavailable}
          selectedAddons={selectedAddons}
          setSelectedAddons={setSelectedAddons}
        />

        <AsyncSubmitForm id="booking-form" onSubmit={handleSubmit} className="space-y-5">
          {/* DATE */}
          <DateSection
            config={config}
            stayTimes={stayTimes}
            setShowDatePicker={setShowDatePicker}
            t={t}
            moveDateWindow={moveDateWindow}
            canGoPreviousDates={canGoPreviousDates}
            visibleDates={visibleDates}
            date={date}
            selectDate={selectDate}
            canGoNextDates={canGoNextDates}
            showDatePicker={showDatePicker}
            canGoPreviousCalendarMonth={canGoPreviousCalendarMonth}
            moveCalendarMonth={moveCalendarMonth}
            calendarMonth={calendarMonth}
            canGoNextCalendarMonth={canGoNextCalendarMonth}
            calendarDays={calendarDays}
            today={today}
            bookingDates={bookingDates}
            handleCalendarDateSelect={handleCalendarDateSelect}
            setCalendarMonth={setCalendarMonth}
          />

          {/* STAY (hotel / guest house) - check-out + room selection */}
          {config.stay && (
            <StaySection
              stayTimes={stayTimes}
              stayNights={stayNights}
              guests={guests}
              selectedResourceUnits={selectedResourceUnits}
              date={date}
              checkOut={checkOut}
              setCheckOut={setCheckOut}
              setGuests={setGuests}
              showAllRooms={showAllRooms}
              visibleStayResources={visibleStayResources}
              selectedResourceIds={selectedResourceIds}
              setShowAllRooms={setShowAllRooms}
              t={t}
              resources={resources}
              roomsFilter={roomsFilter}
              roomAvailability={roomAvailability}
              selectedResourceQuantities={selectedResourceQuantities}
              maxResourceUnits={maxResourceUnits}
              toggleStayRoom={toggleStayRoom}
              bumpResourceQuantity={bumpResourceQuantity}
              stayTotal={stayTotal}
            />
          )}

          {/* TIME */}
          {!config.stay && (
            <TimeSection
              slotStep={slotStep}
              date={date}
              time={time}
              timeConfirmed={timeConfirmed}
              t={t}
              setTimeConfirmed={setTimeConfirmed}
              setShowMoreTimes={setShowMoreTimes}
              timeSlots={timeSlots}
              isDayClosed={isDayClosed}
              closedDayKey={closedDayKey}
              groupedAvailableTimeSlots={groupedAvailableTimeSlots}
              activePeriod={activePeriod}
              setActivePeriod={setActivePeriod}
              currentPeriodSlots={currentPeriodSlots}
              availablePeriodSlots={availablePeriodSlots}
              resources={resources}
              resourceNoun={resourceNoun}
              visibleTimeSlots={visibleTimeSlots}
              getSlotStatus={getSlotStatus}
              availabilityLoading={availabilityLoading}
              selectTime={selectTime}
              showMoreTimes={showMoreTimes}
            />
          )}

          {/* CUSTOMER DETAILS */}
          <DetailsSection
            isCustomerLinked={isCustomerLinked}
            phone={phone}
            setPhone={setPhone}
            setNameAsked={setNameAsked}
            nameAsked={nameAsked}
            name={name}
            setName={setName}
            customerAuthResolved={customerAuthResolved}
            customerAuth={customerAuth}
            linkedPhone={linkedPhone}
            unlinkCustomer={unlinkCustomer}
            config={config}
            resources={resources}
            showStaffPreference={showStaffPreference}
            staffList={staffList}
            setSelectedStaffId={setSelectedStaffId}
            selectedStaffId={selectedStaffId}
            guests={guests}
            setGuests={setGuests}
            address={address}
            setAddress={setAddress}
            notes={notes}
            setNotes={setNotes}
            resourceNoun={resourceNoun}
            selectedResourceId={selectedResourceId}
            applyResourceSelection={applyResourceSelection}
            selectedResourceQuantities={selectedResourceQuantities}
            maxResourceUnits={maxResourceUnits}
            bumpResourceQuantity={bumpResourceQuantity}
          />

          {/* PAYMENT SUMMARY (room bookings + logged-in members) */}
          {/*
           * A room booking always gets a payment summary, even for a guest:
           * the nightly rate x nights is the price they are about to pay.
           * Other booking types keep the original rule - show the card only
           * when there is a membership or wallet benefit to explain.
           */}
          {customerAuthResolved &&
            (config.stay || (isCustomerLinked && (myMembership || wallet))) && (
              <PaymentSummary
                servicePrice={servicePrice}
                config={config}
                isCustomerLinked={isCustomerLinked}
                myMembership={myMembership}
                membershipBlocker={membershipBlocker}
                useMembership={useMembership}
                setUseMembership={setUseMembership}
                membershipDiscount={membershipDiscount}
                payableBeforeWallet={payableBeforeWallet}
                wallet={wallet}
                useWallet={useWallet}
                setUseWallet={setUseWallet}
                walletApplied={walletApplied}
                payable={payable}
              />
            )}

          {/*
           * Link exists but the phone was cleared or replaced, so nothing
           * above applies. Say so instead of silently dropping the
           * benefits the customer believes they have.
           */}
          {customerAuthResolved &&
            customerAuth &&
            !isCustomerLinked &&
            (myMembership || wallet) && (
              <MembershipNotice
                linkedPhone={linkedPhone}
                myMembership={myMembership}
                setPhone={setPhone}
              />
            )}

          {/* SUBMIT */}
          <DesktopSubmitButton
            placing={placing}
            serviceCombinationUnavailable={serviceCombinationUnavailable}
            t={t}
          />

          <p className="pb-2 text-center text-[11px] leading-relaxed text-neutral-400">
            By continuing, you agree to share your booking details with{" "}
            {toDisplayName(t.name) || "this business"} for booking confirmation.
          </p>
        </AsyncSubmitForm>
      </div>

      {/*
       * On a phone the form is a single long column, so the only way to finish
       * would otherwise sit below every field. Pin the same submit to the bottom
       * of the viewport instead, matching the cart's Place order footer. Desktop
       * keeps the button in the form, where it is already in view.
       */}
      <MobileSubmitBar
        placing={placing}
        serviceCombinationUnavailable={serviceCombinationUnavailable}
        t={t}
      />
    </main>
  );
}

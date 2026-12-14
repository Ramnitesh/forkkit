"use client";

import { Users, ChevronDown, MapPin } from "lucide-react";
import { PhoneInput } from "@/components/ui/phone-input";
import { maskPhone } from "@/lib/bookings/booking-membership";
import { ResourcePicker } from "./resource-picker";

export function DetailsSection({
  isCustomerLinked,
  phone,
  setPhone,
  setNameAsked,
  nameAsked,
  name,
  setName,
  customerAuthResolved,
  customerAuth,
  linkedPhone,
  unlinkCustomer,
  config,
  resources,
  showStaffPreference,
  staffList,
  setSelectedStaffId,
  selectedStaffId,
  guests,
  setGuests,
  address,
  setAddress,
  notes,
  setNotes,
  resourceNoun,
  selectedResourceId,
  applyResourceSelection,
  selectedResourceQuantities,
  maxResourceUnits,
  bumpResourceQuantity,
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="mb-4">
        <h2 className="text-sm font-bold text-neutral-900">
          Your details
        </h2>

        <p className="mt-0.5 text-xs text-neutral-500">
          We’ll use these details for your booking.
        </p>
      </div>

      <div className="space-y-4">
        {/*
          A verified or linked session has already answered both
          questions this form could ask, so it asks neither. The number
          comes from the token, which is why it can't be edited here
          without breaking the identity the booking is filed under - the
          summary below shows it instead.
        */}
        {isCustomerLinked ? null : (
          <>
            {/* Phone - asked first, because it is the identity */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                Phone number
              </label>

              <PhoneInput
                value={phone}
                onChange={(nextPhone) => {
                  setPhone(nextPhone);
                  setNameAsked(false);
                }}
              />
            </div>

            {/*
              NAME - revealed only by the server.

              Sent empty on the first submit. /api/booking either stamps
              the booking from the account it finds or answers 400
              `name_required`, and only that answer puts this field on
              screen. Nothing here checks whether the number is on file:
              asking that before the number is proved told anyone who
              mistyped into a real customer's number that it was one.
            */}
            {nameAsked && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
                  Name
                </label>

                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter your name"
                  autoComplete="name"
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400"
                />
              </div>
            )}
          </>
        )}

        {/*
          OTP gate - inline, so the number it applies to stays on
          screen. A dialog that covered the form would hide the very
          thing being confirmed.

        {/* LINKED ACCOUNT - makes the membership link visible and clearable */}
        {customerAuthResolved && customerAuth && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5">
            <span className="min-w-0 text-xs text-neutral-600">
              <span className="font-semibold text-neutral-800">
                👤 Linked
              </span>{" "}
              {customerAuth.customer?.name || "customer"} ·{" "}
              <span className="font-mono">{maskPhone(linkedPhone)}</span>
              {!isCustomerLinked && (
                <span className="mt-0.5 block text-[10px] text-amber-700">
                  Phone doesn’t match - your membership won’t apply.
                </span>
              )}
            </span>

            <button
              type="button"
              onClick={unlinkCustomer}
              className="shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
            >
              Unlink
            </button>
          </div>
        )}

        {/* RESOURCE PICKER (tables/rooms/beds when configured) */}
        {!config.stay && resources.length > 0 && (
          <ResourcePicker
            resourceNoun={resourceNoun}
            resources={resources}
            selectedResourceId={selectedResourceId}
            applyResourceSelection={applyResourceSelection}
            selectedResourceQuantities={selectedResourceQuantities}
            maxResourceUnits={maxResourceUnits}
            bumpResourceQuantity={bumpResourceQuantity}
          />
        )}

        {/* STAFF PICKER (Team & Staff setting + active staff) */}
        {showStaffPreference && staffList.length > 0 && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
              Prefer a team member?{" "}
              <span className="font-normal text-neutral-400">
                (optional)
              </span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedStaffId("")}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${selectedStaffId === "" ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600"}`}
              >
                Any
              </button>

              {staffList.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setSelectedStaffId(member.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${selectedStaffId === member.id ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-600"}`}
                >
                  {member.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Guests - stays collect this with the check-in/out details */}
        {config.showGuests && !config.stay && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
              {config.guestsLabel}
            </label>

            <div className="relative">
              <Users
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
              />

              <select
                value={guests}
                onChange={(event) => setGuests(event.target.value)}
                className="w-full appearance-none rounded-xl border border-neutral-200 bg-white py-3 pl-10 pr-10 text-sm text-neutral-900 outline-none transition focus:border-neutral-400"
              >
                {Array.from({ length: 20 }, (_, index) => index + 1).map(
                  (value) => (
                    <option key={value} value={value}>
                      {value}{" "}
                      {value === 1
                        ? config.guestsLabel.replace("People", "Person").replace(/s$/, "")
                        : config.guestsLabel}
                    </option>
                  ),
                )}
              </select>

              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
              />
            </div>
          </div>
        )}

        {/* Address */}
        {config.showAddress && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
              Delivery address
            </label>

            <div className="relative">
              <MapPin
                size={17}
                className="absolute left-3.5 top-3.5 text-neutral-400"
              />

              <textarea
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Enter your delivery address"
                rows={3}
                className="w-full resize-none rounded-xl border border-neutral-200 bg-white py-3 pl-10 pr-3.5 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400"
              />
            </div>
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-neutral-700">
            Notes{" "}
            <span className="font-normal text-neutral-400">
              (optional)
            </span>
          </label>

          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Anything we should know?"
            rows={3}
            className="w-full resize-none rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400"
          />
        </div>
      </div>
    </section>
  );
}

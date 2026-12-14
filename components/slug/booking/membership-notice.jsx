"use client";

import { maskPhone } from "@/lib/bookings/booking-membership";

export function MembershipNotice({ linkedPhone, myMembership, setPhone }) {
  return (
    <section className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-4 text-sm text-neutral-600 sm:p-5">
      <p className="font-semibold text-neutral-800">
        Membership not applied
      </p>

      <p className="mt-1 text-xs leading-relaxed">
        Enter the phone number this account is linked to (
        <span className="font-semibold font-mono">
          {maskPhone(linkedPhone)}
        </span>
        ) to use your{" "}
        {myMembership ? "membership discount" : "wallet"}.
      </p>

      <button
        type="button"
        onClick={() => setPhone(linkedPhone)}
        className="mt-2 text-xs font-semibold underline underline-offset-2 hover:opacity-70"
      >
        Fill it in for me
      </button>
    </section>
  );
}

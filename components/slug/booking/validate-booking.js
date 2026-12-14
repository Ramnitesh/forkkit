import { toast } from "sonner";
import { normalizePhone } from "@/lib/bookings/booking-membership";
import { isServiceTemplate } from "@/lib/catalog/product-types";

/*
 * `identity` overrides the name and number this checks.
 *
 * The fields are the source of truth for a first press, but not for a retry
 * straight after a soft login: the verified number reaches
 * `submitBooking` as an argument in the same tick as the `setPhone` that
 * would put it in state, so reading state here would validate the empty
 * field the customer never touched and refuse a booking they had just proved
 * they were allowed to make.
 */
export function validateBookingForm(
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
) {
  const checkName = identity?.name ?? name;
  const checkPhone = identity?.phone ?? phone;

  /*
   * A name is required only once the server has said this booking has none.
   *
   * Checking it any earlier asks a returning customer to re-type a label the
   * salon already holds, and the new spelling is what the booking gets filed
   * under. So the field stays hidden until `name_required` reveals it, and
   * this guard only ever runs on a second submit with the field visible.
   */
  if (nameAsked && !checkName.trim()) {
    toast.error("Please enter your name.");
    return false;
  }

  if (!checkPhone.trim()) {
    toast.error("Please enter your phone number.");
    return false;
  }

  const cleanPhone = normalizePhone(checkPhone);

  if (!cleanPhone) {
    toast.error("Please enter a valid phone number.");
    return false;
  }

  if (!date) {
    toast.error(
      config.stay
        ? "Please select a check-in date."
        : "Please select a date.",
    );
    return false;
  }

  if (config.stay) {
    if (!checkOut) {
      toast.error("Please select a check-out date.");
      return false;
    }

    if (checkOut <= date) {
      toast.error("Check-out must be after check-in.");
      return false;
    }

    if (selectedResourceIds.length === 0) {
      toast.error("Please select a room.");
      return false;
    }
  } else if (!time) {
    toast.error("Please select a time.");
    return false;
  }

  if (config.showGuests && (!guests || Number(guests) < 1)) {
    toast.error(
      `Please select the number of ${config.guestsLabel.toLowerCase()}.`,
    );

    return false;
  }

  if (config.showAddress && !address.trim()) {
    toast.error("Please enter your delivery address.");
    return false;
  }

  if (isServiceTemplate(template) && !selectedService) {
    toast.error("Please select a service first.");
    return false;
  }

  return true;
}

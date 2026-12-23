export const PERIODS = [
  {
    id: "Morning",
    label: "Morning",
    subLabel: "Before 12 PM",
  },
  {
    id: "Afternoon",
    label: "Afternoon",
    subLabel: "12 PM – 5 PM",
  },
  {
    id: "Evening",
    label: "Evening",
    subLabel: "After 5 PM",
  },
];

export const bookingConfigs = {
  restaurant: {
    title: "Book a Table",
    subtitle: "Reserve your table in advance",
    bookingType: "table",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
  },

  // bakery and cafe
  bakery: {
    title: "Reserve a Spot",
    subtitle: "Reserve your spot in advance",
    bookingType: "spot",
    guestsLabel: "People",
    showGuests: true,
    showAddress: false,
  },

  cafe: {
    title: "Reserve a Spot",
    subtitle: "Reserve your spot in advance",
    bookingType: "spot",
    guestsLabel: "People",
    showGuests: true,
    showAddress: false,
  },

  // salon, spa and pet grooming
  salon: {
    title: "Book an Appointment",
    subtitle: "Choose a convenient time for your appointment",
    bookingType: "appointment",
    guestsLabel: "People",
    showGuests: false,
    showAddress: false,
  },

  clinic: {
    title: "Book a Doctor Appointment",
    subtitle: "Choose a convenient time to see the doctor",
    bookingType: "appointment",
    guestsLabel: "People",
    showGuests: false,
    showAddress: false,
  },

  pet_grooming: {
    title: "Book an Appointment",
    subtitle: "Choose a convenient time for your appointment",
    bookingType: "appointment",
    guestsLabel: "People",
    showGuests: false,
    showAddress: false,
  },

  // tiffin and thali
  tiffin: {
    title: "Book Delivery",
    subtitle: "Choose your preferred delivery time",
    bookingType: "delivery",
    guestsLabel: "People",
    showGuests: false,
    showAddress: true,
  },

  cloud_kitchen: {
    title: "Book Delivery",
    subtitle: "Choose your preferred delivery time",
    bookingType: "delivery",
    guestsLabel: "People",
    showGuests: false,
    showAddress: true,
  },

  /*
   * Hotel & guest house: a multi-night stay (not a slot). `stay: true`
   * switches the form from a date + time grid to a check-in/check-out
   * range plus room selection, and the server blocks the chosen room for
   * every night in the range.
   */
  hotel: {
    title: "Book Your Stay",
    subtitle: "Check availability and reserve a room",
    bookingType: "room",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
    stay: true,
  },

  guest_house: {
    title: "Book Your Stay",
    subtitle: "Check availability and reserve a room",
    bookingType: "room",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
    stay: true,
  },

  resort: {
    title: "Book Your Stay",
    subtitle: "Check availability and reserve a room",
    bookingType: "room",
    guestsLabel: "Guests",
    showGuests: true,
    showAddress: false,
    stay: true,
  },
};

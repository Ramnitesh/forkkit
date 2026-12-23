/* Suggested job titles for the team form, by business type. The owner can still type any title. */
const COMMON = ["Manager", "Cashier", "Helper", "Cleaner", "Security"];

const BY_TEMPLATE = {
  restaurant: ["Chef", "Cook", "Waiter", "Delivery man", "Kitchen helper", "Captain"],
  cafe: ["Barista", "Chef", "Waiter", "Delivery man"],
  bakery: ["Baker", "Pastry chef", "Counter staff", "Delivery man"],
  tiffin: ["Cook", "Kitchen helper", "Delivery man"],
  cloud_kitchen: ["Chef", "Kitchen helper", "Packer", "Delivery man"],
  ice_cream: ["Counter staff", "Delivery man"],
  salon: ["Hair stylist", "Beautician", "Barber", "Receptionist", "Makeup artist"],
  spa: ["Therapist", "Masseuse", "Receptionist"],
  pet_grooming: ["Groomer", "Receptionist"],
  clinic: ["Doctor", "Nurse", "Receptionist", "Lab technician"],
  gym: ["Trainer", "Receptionist", "Instructor"],
  coworking: ["Community manager", "Receptionist", "Housekeeping"],
  hotel: ["Front desk", "Housekeeping", "Room service", "Chef"],
  guest_house: ["Front desk", "Housekeeping", "Caretaker"],
  fresh_market: ["Sales", "Packer", "Delivery man"],
};

const RETAIL = ["Sales", "Packer", "Delivery man", "Stock keeper"];

export function jobTitleSuggestions(template) {
  const list = BY_TEMPLATE[String(template || "").toLowerCase()] || RETAIL;
  return [...new Set([...list, ...COMMON])];
}

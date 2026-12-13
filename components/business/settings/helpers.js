export const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

export const POS_MODE_OPTIONS = [
  {
    id: "dine-in",
    label: "Dine-in",
    description: "Serve the order at a table or in the store.",
  },
  {
    id: "pickup",
    label: "Pickup",
    description: "The customer collects the order themselves.",
  },
  {
    id: "delivery",
    label: "Delivery",
    description: "Send the order to the customer's address.",
  },
];

export const toMinutesOfDay = (time) => {
  const [hours, minutes] = String(time || "")
    .split(":")
    .map(Number);

  return (hours || 0) * 60 + (minutes || 0);
};

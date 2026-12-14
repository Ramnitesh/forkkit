export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const EMPTY_OVERVIEW = {
  ordersToday: 0,
  ordersThisMonth: 0,
  recordCounts: {
    today: { orders: 0, bookings: 0 },
    week: { orders: 0, bookings: 0 },
    month: { orders: 0, bookings: 0 },
    all: { orders: 0, bookings: 0 },
    previous: {
      today: { orders: 0, bookings: 0 },
      week: { orders: 0, bookings: 0 },
      month: { orders: 0, bookings: 0 },
    },
  },
  openOrders: 0,
  unpaidOrders: 0,
  unpaidAmount: 0,
  upcomingBookings: 0,
  openOrderRecords: 0,
  lastOrderAt: null,
  totalCustomers: 0,
  newCustomers: 0,
  walletBalance: 0,
  loyaltyPoints: 0,
  activeMembers: 0,
  pendingTopups: 0,
  openReturns: 0,
  unreadNotifications: 0,
};

export const formatSlot = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

export const formatShortDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
};

export const itemSummary = (items) => {
  const list = Array.isArray(items) ? items.filter((item) => item?.name) : [];

  if (!list.length) return "";

  const first = list[0].name;
  const extra = list.length - 1;

  return extra > 0 ? `${first} +${extra} more` : first;
};

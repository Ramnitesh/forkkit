export function getDashboardLabels(isService, isSalon) {
  return {
    firstStat: isService ? "Services" : "Products",
    secondStat: isService ? "Appointments" : "Orders",
    fourthStat: isService ? "Service Categories" : "Categories",

    addFirst: isService ? "Add services" : "Add products",

    recentTitle: isService ? "Recent appointments" : "Recent orders",

    noRecent: isService ? "No appointments yet." : "No orders yet.",

    shareTitle: "Share your business",

    shareDescription: "Print or Share this QR for your business counter",

    qrDescription: "Print or Share this QR for your business counter",

    openStorefront: isSalon ? "View salon" : "View storefront",

    ordersToday: isService ? "Appointments today" : "Orders today",
    upcoming: isService ? "Upcoming appointments" : "Upcoming bookings",
    openRecords: isService ? "Open appointments" : "Open orders",
    bookingRecords: isService ? "Appointments" : "Bookings",
  };
}

/*
 * Date helpers for the hotel/stay layout. A hotel only needs "today",
 * "N days from now" and a nightly count, so no date library is pulled in.
 *
 * Plain functions (no "use client") so they can be imported anywhere.
 */

export function stayDate(daysFromNow = 0) {
  const date = new Date();

  date.setDate(date.getDate() + daysFromNow);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function stayNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;

  const nights = Math.round(
    (new Date(`${checkOut}T00:00:00`).getTime() -
      new Date(`${checkIn}T00:00:00`).getTime()) /
      86400000,
  );

  return Number.isFinite(nights) && nights > 0 ? nights : 0;
}

export function nextStayDate(dateString) {
  const date = new Date(`${dateString}T00:00:00`);

  date.setDate(date.getDate() + 1);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

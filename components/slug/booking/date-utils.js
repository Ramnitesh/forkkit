export function timeToMinutes(time) {
  if (!time) return 0;

  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )}`;
}

export function formatTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.split(":").map(Number);

  const date = new Date();

  date.setHours(hours, minutes, 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateString) {
  if (!dateString) return null;

  return new Date(`${dateString}T00:00:00`);
}

export function parseStayDate(value) {
  const text = String(value || "");

  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;

  const nights =
    (parseLocalDate(checkOut).getTime() - parseLocalDate(checkIn).getTime()) /
    86400000;

  return Number.isFinite(nights) && nights > 0 ? Math.round(nights) : 0;
}

export function formatDateNumber(dateString) {
  const date = parseLocalDate(dateString);

  return date ? date.getDate() : "";
}

export function formatDateMonth(dateString) {
  const date = parseLocalDate(dateString);

  if (!date) return "";

  return date.toLocaleDateString("en-IN", {
    month: "short",
  });
}

export function formatDateWeekday(dateString) {
  const date = parseLocalDate(dateString);

  if (!date) return "";

  return date.toLocaleDateString("en-IN", {
    weekday: "short",
  });
}

export function getDateLabel(dateString) {
  const today = getLocalDateString();

  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);

  const tomorrow = getLocalDateString(tomorrowDate);

  if (dateString === today) return "Today";
  if (dateString === tomorrow) return "Tomorrow";

  return formatDateWeekday(dateString);
}

export function getBookingDates(days = 30) {
  const dates = [];
  const today = new Date();

  for (let i = 0; i < days; i++) {
    const date = new Date(today);

    date.setDate(today.getDate() + i);

    dates.push(getLocalDateString(date));
  }

  return dates;
}

export function getTimeSlotGroup(time) {
  const minutes = timeToMinutes(time);

  if (minutes < 12 * 60) return "Morning";
  if (minutes < 17 * 60) return "Afternoon";

  return "Evening";
}

export function getMonthDays(date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const daysInMonth = lastDay.getDate();

  // Monday = 0, Sunday = 6
  const firstDayIndex = (firstDay.getDay() + 6) % 7;

  const days = [];

  for (let i = 0; i < firstDayIndex; i++) {
    days.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    days.push(new Date(year, month, day));
  }

  return days;
}

export function formatMonthYear(date) {
  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

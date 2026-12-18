/*
 * Works out which columns of a members sheet hold the phone, plan, discount %, amount
 * paid and name, from the heading words and, failing that, from the values. Headings are
 * never exactly the same twice, so this guesses; the review screen shows what it chose.
 */
const text = (value) => String(value ?? "").trim();

/* Heading words for each field, tried in this order. Amount and % come before plan, so "Plan price" is an amount. */
const HEADER_RULES = [
  ["phone", /^(?!.*\bname\b)(?=.*(?:phone|mobile|contact|whats?\s*app|\bcell\b|\bmob))/i],
  ["date", /^(?!.*(?:birth|dob|expir|valid|till|\bend))(?=.*(?:date|dated|\bon\b|\bday\b|when|time|created|joined|purchas|renew|regist|enrol|start|\bat\b))/i],
  ["discountPercent", /disc|\boff\b|%|percent|\bpct\b|offer|benefit|saving/i],
  ["amountPaid", /amount|paid|balance|remain|outstanding|\bleft\b|\bfee|price|payment|received|charge|cost|total|\brs\b|inr|₹|\bvalue\b|\bsum\b/i],
  ["plan", /plan|membership|card|tier|package|scheme|\btype\b/i],
  ["name", /name|customer|client|member|holder/i],
];

const PERCENT_IN_TEXT = /(\d+(?:\.\d+)?)\s*(?:%|percent|per\s*cent)/i;

/** The field a heading names, or null. */
export function fieldForHeading(heading) {
  const words = text(heading);
  if (!words) return null;

  return HEADER_RULES.find(([, pattern]) => pattern.test(words))?.[0] || null;
}

/** "10%", "10 percent off" or 0.1 (how a spreadsheet stores 10%) → "10". Anything else → "". */
export function percentFrom(value, fromPercentColumn = false) {
  const raw = text(value);
  if (!raw) return "";

  const found = raw.match(PERCENT_IN_TEXT);
  if (found) return String(Number(found[1]));

  const number = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(number) || number < 0) return "";
  if (fromPercentColumn && number > 0 && number < 1) return String(Math.round(number * 10000) / 100);

  return fromPercentColumn && number <= 100 ? String(number) : "";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const iso = (year, month, day) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  const fine = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return fine && year >= 1990 && year <= 2100 ? date.toISOString().slice(0, 10) : "";
};

const withTime = (day, hours, minutes) =>
  day && hours < 24 && minutes < 60 ? `${day}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}` : day;

const WEEKDAYS = /\b(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b\.?,?/gi;
const TIME = /(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(am|pm)?/i;
const NUMERIC_DATE = /^(\d{1,4})[\s\-/.](\d{1,2})[\s\-/.](\d{1,4})$/;

const fullYear = (digits) => (digits.length === 2 ? 2000 + Number(digits) : Number(digits));

/**
 * Whether a column writes 12/03/2024 day first or month first. It is month first only when
 * some value in the column proves it (a second part above 12); otherwise day first, as in India.
 */
export function dateOrder(values) {
  let monthFirst = false;

  for (const value of values) {
    const match = text(value).replace(TIME, "").trim().match(NUMERIC_DATE);
    if (!match || match[1].length > 2) continue;
    if (Number(match[1]) > 12) return "dmy";
    if (Number(match[2]) > 12) monthFirst = true;
  }

  return monthFirst ? "mdy" : "dmy";
}

/**
 * A date as "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm" when the value also has a time, or "".
 * Understands most ways a date is written: 12/03/2024, 12-3-24, 12.03.2024, 2024-03-12,
 * 2024/03/12, 20240312, 12 Mar 2024, 12th March 2024, March 12, 2024, Tue, 12 Mar 2024, with
 * 14:30 or 2:30 pm after it, ISO stamps, spreadsheet date numbers and Unix timestamps.
 * `order` ("dmy" or "mdy") settles a numeric date like 03/04/2024.
 */
export function dateFrom(value, order = "dmy") {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const day = iso(value.getFullYear(), value.getMonth() + 1, value.getDate());
    return value.getHours() || value.getMinutes() ? withTime(day, value.getHours(), value.getMinutes()) : day;
  }

  const raw = text(value);
  if (!raw) return "";

  if (/^\d{9,10}$/.test(raw) || /^\d{12,13}$/.test(raw)) {
    const stamp = new Date(raw.length > 10 ? Number(raw) : Number(raw) * 1000);
    const day = iso(stamp.getUTCFullYear(), stamp.getUTCMonth() + 1, stamp.getUTCDate());
    return stamp.getUTCHours() || stamp.getUTCMinutes() ? withTime(day, stamp.getUTCHours(), stamp.getUTCMinutes()) : day;
  }

  if (/^\d{8}$/.test(raw)) {
    const year = Number(raw.slice(0, 4));
    return year >= 1990 && year <= 2100
      ? iso(year, Number(raw.slice(4, 6)), Number(raw.slice(6)))
      : iso(Number(raw.slice(4)), Number(raw.slice(2, 4)), Number(raw.slice(0, 2)));
  }

  if (/^\d{5}(\.\d+)?$/.test(raw) && Number(raw) >= 20000 && Number(raw) <= 80000) {
    const serial = Number(raw);
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
    const day = iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    const minutes = Math.round((serial - Math.floor(serial)) * 1440);

    return minutes > 0 ? withTime(day, Math.floor(minutes / 60), minutes % 60) : day;
  }

  /* Words and decoration out: weekdays, 1st/2nd, the T of an ISO stamp, a trailing Z or UTC offset, quotes. */
  let rest = raw
    .replace(WEEKDAYS, " ")
    .replace(/(\d)(?:st|nd|rd|th)\b/gi, "$1")
    .replace(/(\d)[Tt](?=\d)/, "$1 ")
    .replace(/(?:Z|[+-]\d{2}:?\d{2})\s*$/, "")
    .replace(/['’,]/g, " ");

  const clock = rest.match(TIME);
  let time = null;

  if (clock) {
    let hours = Number(clock[1]);
    if (clock[3]) hours = (hours % 12) + (clock[3].toLowerCase() === "pm" ? 12 : 0);
    time = [hours, Number(clock[2])];
    rest = rest.replace(TIME, " ");
  }

  rest = rest.replace(/\s+/g, " ").trim();
  let day = "";
  const named = rest.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i);

  if (named) {
    const numbers = rest.replace(named[0], " ").match(/\d+/g) || [];
    if (numbers.length >= 2) {
      const yearIndex = numbers.findIndex((digits) => digits.length === 4) !== -1
        ? numbers.findIndex((digits) => digits.length === 4)
        : numbers.findIndex((digits) => Number(digits) > 31) !== -1
          ? numbers.findIndex((digits) => Number(digits) > 31)
          : numbers.length - 1;
      const dayIndex = numbers.findIndex((_, index) => index !== yearIndex);
      day = iso(fullYear(numbers[yearIndex]), MONTHS.indexOf(named[1].toLowerCase()) + 1, Number(numbers[dayIndex]));
    }
  } else {
    const match = rest.match(NUMERIC_DATE);
    if (match) {
      if (match[1].length === 4) day = iso(Number(match[1]), Number(match[2]), Number(match[3]));
      else if (match[1].length <= 2 && [2, 4].includes(match[3].length)) {
        const [dayPart, monthPart] = order === "mdy" ? [match[2], match[1]] : [match[1], match[2]];
        day = iso(fullYear(match[3]), Number(monthPart), Number(dayPart));
      }
    }
  }

  return day && time ? withTime(day, time[0], time[1]) : day;
}

/* Text that is clearly a written date (not a bare number), used to find a date column by its values. */
const isDateText = (value) => typeof value !== "number" && /[a-z/\-.:]/i.test(text(value)) && Boolean(dateFrom(value));

const isPhoneLike = (value) => text(value).replace(/\D/g, "").length >= 10;
const isAmountLike = (value) => /^[-−–(]?\s*(₹|rs\.?|inr)?\s*\d[\d,]*(\.\d+)?\s*(\/-)?\s*[)]?$/i.test(text(value)) && !isPhoneLike(value);
const mostly = (cells, test) => {
  const filled = cells.filter((cell) => text(cell) !== "");
  return filled.length > 0 && filled.filter(test).length / filled.length >= 0.6;
};

/**
 * Which field each column of the table is, as an array parallel to the heading row, plus a
 * readable list of what was found. Several columns may be amounts or percents; the first of
 * each of the other fields wins.
 */
export function detectColumns(headings, body) {
  const fields = headings.map(fieldForHeading);
  const guessed = new Set();
  const column = (index) => body.map((cells) => (cells || [])[index]);

  /* Columns with no telling heading: a column of "10%"-style values is a discount, a column of money an amount. */
  headings.forEach((_, index) => {
    if (fields[index]) return;
    const cells = column(index);

    if (mostly(cells, isDateText)) {
      fields[index] = "date";
      guessed.add(index);
    } else if (mostly(cells, (cell) => PERCENT_IN_TEXT.test(text(cell)))) {
      fields[index] = "discountPercent";
      guessed.add(index);
    } else if (!fields.includes("amountPaid") && mostly(cells, isAmountLike)) {
      fields[index] = "amountPaid";
      guessed.add(index);
    }
  });

  /* No name heading: the first column of mostly different words is taken as the name (a plan column repeats). */
  if (!fields.includes("name")) {
    const index = headings.findIndex((_, i) => {
      if (fields[i]) return false;
      const cells = column(i).map(text).filter(Boolean);
      return mostly(cells, (cell) => /[a-z]/i.test(cell) && !/@/.test(cell)) && new Set(cells.map((cell) => cell.toLowerCase())).size / cells.length >= 0.5;
    });

    if (index !== -1) {
      fields[index] = "name";
      guessed.add(index);
    }
  }

  const singles = new Set();
  fields.forEach((field, index) => {
    if (!field || ["amountPaid", "discountPercent", "date", "name"].includes(field)) return;
    if (singles.has(field)) fields[index] = null;
    singles.add(field);
  });

  const found = fields
    .map((field, index) => field && { field, heading: text(headings[index]) || `Column ${index + 1}`, guessed: guessed.has(index) })
    .filter(Boolean);

  return { fields, found };
}

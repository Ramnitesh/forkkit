const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen",
  "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function below1000(n) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;

  return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? below100(rest) : ""]
    .filter(Boolean)
    .join(" ");
}

function indianWords(n) {
  if (n === 0) return "Zero";

  const parts = [];
  const units = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]];
  let rest = n;

  for (const [size, label] of units) {
    const count = Math.floor(rest / size);

    if (count) parts.push(`${indianWords(count)} ${label}`);
    rest %= size;
  }

  if (rest) parts.push(below1000(rest));

  return parts.join(" ");
}

/** 1234.5 -> "Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only". */
export function amountInWords(amount) {
  const cents = Math.round(Math.max(0, Number(amount) || 0) * 100);
  const rupees = Math.floor(cents / 100);
  const paise = cents % 100;

  return `Rupees ${indianWords(rupees)}${paise ? ` and ${below100(paise)} Paise` : ""} Only`;
}

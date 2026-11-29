/*
 * Display-only casing for names coming from user input. Existing capital
 * letters are preserved, while lowercase first letters become uppercase so
 * "ram nitesh" renders as "Ram Nitesh" without changing stored data.
 */
export function toDisplayName(value) {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return "";

  return text
    .split(" ")
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

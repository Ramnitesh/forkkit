/*
 * PIN sign-in for platform administrators: 4 digits, as for businesses. Obvious
 * PINs are refused because this account controls every store.
 */
export const PLATFORM_PIN_LENGTH = 4;

const PATTERN = new RegExp(`^\\d{${PLATFORM_PIN_LENGTH}}$`);
const RUNS = ["01234567890", "09876543210"];

/** Why a new PIN cannot be used, or null if it can. */
export function platformPinProblem(pin) {
  if (typeof pin !== "string" || !PATTERN.test(pin)) {
    return `PIN must contain exactly ${PLATFORM_PIN_LENGTH} digits`;
  }
  if (new Set(pin).size === 1 || RUNS.some((run) => run.includes(pin))) {
    return "Choose a PIN that is harder to guess";
  }
  return null;
}

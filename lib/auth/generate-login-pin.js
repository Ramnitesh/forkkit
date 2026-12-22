import { randomInt } from "node:crypto";
import { LOGIN_PIN_LENGTH } from "./login-pin.js";

/* Too easy to guess: 0000, 1111, 1234, 4321 and the like. */
export function isWeakPin(pin) {
  const digits = String(pin).split("").map(Number);
  const steps = digits.slice(1).map((d, i) => d - digits[i]);
  return steps.every((s) => s === 0) || steps.every((s) => s === 1) || steps.every((s) => s === -1);
}

/* A random PIN of the login length, never an easy one. */
export function generateLoginPin(random = randomInt) {
  for (;;) {
    const pin = String(random(0, 10 ** LOGIN_PIN_LENGTH)).padStart(LOGIN_PIN_LENGTH, "0");
    if (!isWeakPin(pin)) return pin;
  }
}

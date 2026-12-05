"use client";

/*
 * Checkout form persistence.
 *
 * The cart page collects a lot of fields (fulfilment mode, table number,
 * delivery address, instructions, schedule, wallet/points toggles, ...). A
 * phone browser reloads or evicts the tab easily, and losing a half-filled
 * checkout is worse than losing the cart itself, so the fields are saved on
 * every change.
 *
 * Keyed by slug, like the cart, so two stores open in different tabs never
 * share a form. The entry is removed once the order has been created.
 */

const STORAGE_PREFIX = "indocia-cart-checkout:";

function keyFor(slug) {
  return `${STORAGE_PREFIX}${slug}`;
}

export function readCartCheckout(slug) {
  if (typeof window === "undefined" || !slug) return null;

  try {
    const raw = window.localStorage.getItem(keyFor(slug));

    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeCartCheckout(slug, value) {
  if (typeof window === "undefined" || !slug) return;

  try {
    window.localStorage.setItem(keyFor(slug), JSON.stringify(value));
  } catch {
    /* Private mode / quota: the form still works for this tab. */
  }
}

export function clearCartCheckout(slug) {
  if (typeof window === "undefined" || !slug) return;

  try {
    window.localStorage.removeItem(keyFor(slug));
  } catch {
    /* Nothing to clean up. */
  }
}

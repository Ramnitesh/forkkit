/**
 * Holds the browser's install prompt. Chrome fires `beforeinstallprompt` once,
 * often before the dashboard header has mounted, so this module listens as soon
 * as it is imported (see app/providers.js).
 */
let deferredPrompt = null;
const listeners = new Set();
const INSTALLED_KEY = "indocia-app-installed";
const DISMISSED_KEY = "indocia-install-dismissed";

function notify() {
  listeners.forEach((listener) => listener());
}

function setPrompt(event) {
  deferredPrompt = event;
  notify();
}

/* Storage can be blocked (private mode); the card then just stays visible. */
function remember(key, on) {
  try {
    if (on) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {}
}

function remembered(key) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

if (typeof window !== "undefined") {
  /* Not cancelled, so Chrome's own install banner still works. */
  window.addEventListener("beforeinstallprompt", (event) => {
    /* Offered again, so any earlier install has been removed. */
    remember(INSTALLED_KEY, false);
    setPrompt(event);
  });
  window.addEventListener("appinstalled", () => {
    remember(INSTALLED_KEY, true);
    setPrompt(null);
  });
  /* The installed app shares storage with the browser, except on iOS. */
  if (isInstalledApp()) remember(INSTALLED_KEY, true);
}

export function subscribeInstall(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* True when this window is already the installed app. */
function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

/* False once installed, or after the card was closed on this device. */
export function shouldOfferInstall() {
  return !(
    isInstalledApp() ||
    remembered(INSTALLED_KEY) ||
    remembered(DISMISSED_KEY)
  );
}

export function dismissInstall() {
  remember(DISMISSED_KEY, true);
  notify();
}

/* iPadOS reports itself as a Mac, so touch support tells them apart. */
export function isIos() {
  const { userAgent, maxTouchPoints } = window.navigator;
  return (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  );
}

/* Opens the native install dialog. Each event can be used only once. */
export async function promptInstall() {
  const event = deferredPrompt;
  if (!event) return false;
  setPrompt(null);
  await event.prompt();
  return true;
}

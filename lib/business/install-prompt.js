/**
 * Holds the browser's install prompt. Chrome fires `beforeinstallprompt` once,
 * often before the dashboard header has mounted, so this module listens as soon
 * as it is imported (see app/providers.js).
 */
let deferredPrompt = null;
const listeners = new Set();

function setPrompt(event) {
  deferredPrompt = event;
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  /* Not cancelled, so Chrome's own install banner still works. */
  window.addEventListener("beforeinstallprompt", setPrompt);
  window.addEventListener("appinstalled", () => setPrompt(null));
}

export function subscribeInstall(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* True when this window is already the installed app. */
export function isInstalledApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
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

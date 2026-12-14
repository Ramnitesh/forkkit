/* The one recorder for this server process, shared through globalThis because
   instrumentation and route bundles each load their own copy of a module. */
import { captureConsoleErrors, createErrorRecorder } from "./error-tracking.mjs";
import { getDb } from "./mongodb";

const KEY = Symbol.for("indocia.errorRecorder");

export function errorRecorder() {
  if (!globalThis[KEY]) {
    globalThis[KEY] = createErrorRecorder({
      getDb,
      warn: console.warn.bind(console),
    });
  }
  return globalThis[KEY];
}

export function startErrorTracking() {
  captureConsoleErrors(errorRecorder());
}

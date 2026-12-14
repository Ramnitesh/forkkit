export function createRequestId(request) {
  const existing = request?.headers?.get?.("x-request-id");
  if (existing) return String(existing).trim().slice(0, 128);

  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

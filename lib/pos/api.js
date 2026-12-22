export function authHeaders(extra = {}) {
  const token =
    typeof window === "undefined"
      ? null
      : localStorage.getItem("indocia-token");

  return {
    ...extra,
    Authorization: `Bearer ${token}`,
  };
}

export async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: authHeaders({
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    }),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.error || "Request failed");
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}

const POS_RECORD_MODES = new Set([
  "pickup",
  "delivery",
  "dine-in",
  "booking",
  "appointment",
  "reservation",
]);

function isPosOrder(order) {
  return POS_RECORD_MODES.has(String(order?.mode || "").trim().toLowerCase());
}

export function localBusinessDate(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export async function loadPosBootstrap(outletId) {
  const selectedOutlet =
    outletId && outletId !== "all" ? String(outletId) : null;
  const productQuery = selectedOutlet
    ? `?view=pos&outletId=${encodeURIComponent(selectedOutlet)}`
    : "?view=pos";
  const heldQuery = selectedOutlet
    ? `&outletId=${encodeURIComponent(selectedOutlet)}`
    : "";

  /*
   * The catalog and held orders do not depend on /me, so all three start
   * together instead of waiting for it. A register user without product
   * access gets a 403 on the catalog and opens with an empty one.
   */
  const meRequest = apiJson("/api/business/me");
  const catalogRequest = apiJson(`/api/business/products${productQuery}`).catch(
    (error) => {
      if (error?.status === 403) return { products: [], categories: [] };
      throw error;
    },
  );
  const heldRequest = apiJson(
    `/api/business/orders?status=pending&limit=100&lite=1${heldQuery}`,
  );

  // If /me fails first, these two must not surface as unhandled rejections.
  catalogRequest.catch(() => {});
  heldRequest.catch(() => {});

  const me = await meRequest;
  const business = me.business || me.tenant || {};
  const enabledModules =
    business.enabledModules || me.tenant?.enabledModules || [];

  /*
   * Resources are bookable assets, not catalog products, so they come
   * from their own endpoint. The section only renders for booking /
   * appointment modes, but loading them with the rest of the bootstrap
   * keeps a booking's resource lines available when an order is recalled.
   *
   * The resource endpoint accepts either resources:read or orders:read,
   * so booking staff can attach a resource without the separate grant.
   * If the read still fails, the register opens with no resources.
   */
  const resourcesRequest = enabledModules.includes("bookings")
    ? apiJson("/api/business/resources")
        .then((data) =>
          Array.isArray(data.resources) ? data.resources : [],
        )
        .catch(() => [])
    : Promise.resolve([]);

  const [catalog, held, resources] = await Promise.all([
    catalogRequest,
    heldRequest,
    resourcesRequest,
  ]);

  return {
    me,
    products: catalog.products || [],
    categories: catalog.categories || [],
    resources,
    heldOrders: (held.orders || []).filter(isPosOrder),
    tenant: { ...(held.tenant || {}), ...business },
    access: held.access || null,
    subscription: held.subscription || null,
  };
}

export function refreshHeldOrders(outletId) {
  const selectedOutlet =
    outletId && outletId !== "all"
      ? `&outletId=${encodeURIComponent(outletId)}`
      : "";

  return apiJson(
    `/api/business/orders?status=pending&limit=100${selectedOutlet}`,
  ).then((data) => (data.orders || []).filter(isPosOrder));
}

export function lookupMembership(customerId) {
  return apiJson(
    `/api/business/membership?customerId=${encodeURIComponent(customerId)}`,
  ).catch(() => ({ membership: null }));
}

export function searchCustomers(query) {
  return apiJson(
    `/api/business/customers?q=${encodeURIComponent(query.trim())}`,
  )
    .then((data) => data.customers || [])
    .catch(() => []);
}

/** The customer a scanned QR profile points at, or null. */
export function findCustomerById(id) {
  return apiJson(`/api/business/customers?id=${encodeURIComponent(id)}&limit=1`)
    .then((data) => data.customers?.[0] || null)
    .catch(() => null);
}

export function quoteOrder(payload) {
  return apiJson("/api/business/orders/quote", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createOrder(payload) {
  return apiJson("/api/business/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateOrder(orderId, payload) {
  return apiJson(`/api/business/orders/${orderId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function loadOrderEvents(orderId) {
  return apiJson(
    `/api/business/orders/${encodeURIComponent(orderId)}/events`,
  ).then((data) => data.events || []);
}

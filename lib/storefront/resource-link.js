/*
 * A link (or QR code) for one table, room or seat: `?resource=<id>`. The
 * storefront remembers it for the visit, then the cart fills in the table and
 * the booking page selects the resource.
 */

const PARAM = "resource";

const storageKey = (slug) => `indocia-resource-${slug}`;

/* Where the link lands: the menu if the business takes orders, else booking. */
export function resourceLinkPath(resource, takesOrders) {
  const query = new URLSearchParams({ [PARAM]: resource.id });
  if (resource.outletId) query.set("outlet", resource.outletId);
  const page = takesOrders && resource.type !== "parking" ? "" : "/booking";
  return `${page}?${query}`;
}

export function captureResourceLink(slug, search) {
  const params = new URLSearchParams(search);
  const id = params.get(PARAM);
  if (!slug || !id) return;

  try {
    sessionStorage.setItem(storageKey(slug), JSON.stringify({ id: id.slice(0, 100) }));
    const outlet = params.get("outlet");
    if (outlet) localStorage.setItem(`indocia-outlet-${slug}`, outlet.slice(0, 100));
  } catch {
    /* private mode / storage disabled - the link is simply not remembered */
  }
}

export function readResourceLink(slug) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(slug)) || "null");
    return typeof saved?.id === "string" ? saved : null;
  } catch {
    return null;
  }
}

/* So a page fills the resource in once and keeps the shopper's later choice. */
export function markResourceLinkUsed(slug, page) {
  const saved = readResourceLink(slug);
  if (!saved) return;
  try {
    sessionStorage.setItem(storageKey(slug), JSON.stringify({ ...saved, [page]: true }));
  } catch {}
}

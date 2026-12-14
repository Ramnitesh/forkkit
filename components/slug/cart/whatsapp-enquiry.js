import { formatEnquiryWhatsAppMessage } from "@/lib/messaging/whatsapp-settings";
import { normalizePhone, openExternalUrl, buildWhatsAppUrl } from "@/lib/core/phone";
import { inr } from "./format";

/*
 * Enquiry is deliberately a different kind of action from checkout:
 * no verification, no /api/checkout call, no stock change and no clearing
 * of the cart. It only opens a WhatsApp chat with the cart details so the
 * business can discuss customisation first.
 */
export function sendCartEnquiry(
  {
    tenant,
    items,
    whatsappSettings,
    total,
    customerAuth,
    form,
    orderConfig,
    mode,
  },
) {
  if (!tenant || !items.length) return;

  const itemLines = items
    .map((item) => {
      const details = [];

      if (item.variantLabel) details.push(item.variantLabel);

      const addons = Array.isArray(item.addons)
        ? item.addons
            .map((addon) =>
              typeof addon === "string" ? addon : addon?.name || addon?.label,
            )
            .filter(Boolean)
        : [];

      if (addons.length) details.push(addons.join(", "));

      if (item.cakeMessage) details.push(`"${item.cakeMessage}"`);

      const suffix = details.length ? ` (${details.join(", ")})` : "";

      return `${Number(item.qty || 0)} × ${item.name || "Item"}${suffix} — ${inr(
        Number(item.unitPrice || 0) * Number(item.qty || 0),
      )}`;
    })
    .join("\n");

  const message = formatEnquiryWhatsAppMessage(
    whatsappSettings.enquiry.message,
    {
      storeName: tenant.name,
      items: itemLines,
      total: inr(total),
      name: customerAuth?.customer?.name || form.name || "",
      phone: normalizePhone(
        form.phone || customerAuth?.customer?.phone || "",
      ),
      notes: form.notes || "",
      mode: orderConfig.labels[mode] || "",
    },
  );

  openExternalUrl(buildWhatsAppUrl(tenant.whatsappNumber, message));
}

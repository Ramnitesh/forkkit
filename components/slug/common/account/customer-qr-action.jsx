"use client";

import { useEffect, useState } from "react";
import { QrCode } from "lucide-react";
import { CustomerQrModal } from "@/components/common/customer-qr-modal";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { customerAuthHeaders, getStoredCustomer } from "@/lib/auth/customer-session";
import { getReadableColor } from "@/lib/utils";

/*
 * A "QR" button and its card. Renders nothing unless the business has the
 * Customer QR feature, which the profile endpoint reports by returning a card.
 */
export function CustomerQrAction({ slug, customer, className = "", children = null }) {
  const { primary } = useTenantTheme();
  const [card, setCard] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const stored = getStoredCustomer(slug);

    if (!stored) return undefined;

    fetch("/api/customer/me", { headers: customerAuthHeaders(slug, stored.token) })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => !cancelled && setCard(data?.customerQr || null))
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, customer?.id]);

  if (!card) return null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        <QrCode className="h-4 w-4 shrink-0" />
        {children ?? "QR"}
      </button>

      <CustomerQrModal
        open={open}
        onClose={() => setOpen(false)}
        customer={customer}
        code={card.code}
        business={card.business}
        membership={card.membership}
        color={primary}
        textColor={getReadableColor(primary)}
      />
    </>
  );
}

"use client";

import { MessageCircle, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inr } from "./format";

export function MobileActionBar({
  isSalon,
  payable,
  whatsappSettings,
  placing,
  tenant,
  sendEnquiry,
  belowMin,
  handlePlaceOrder,
  primaryMethod,
  brandSolidStyle,
  primaryLabel,
}) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden">
      <div className="mx-auto flex max-w-7xl items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-slate-500">To pay</div>
          <div className="text-base font-extrabold text-slate-900">
            {inr(payable)}
          </div>
        </div>

        {whatsappSettings.enquiry.enabled && (
          <Button
            aria-label="Enquiry on WhatsApp"
            disabled={placing || !tenant}
            onClick={sendEnquiry}
            className="h-12 shrink-0 rounded-xl border border-emerald-600 bg-white px-3 font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            <MessageCircle className="h-4 w-4" />
          </Button>
        )}

        <Button
          disabled={placing || belowMin}
          onClick={() => handlePlaceOrder(primaryMethod)}
          className="h-12 shrink-0 rounded-xl px-4 text-xs font-extrabold sm:px-6"
          style={brandSolidStyle}
        >
          {placing ? (
            <>
              <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              {isSalon ? "Booking…" : "Placing…"}
            </>
          ) : (
            <>
              <ShoppingBag className="mr-2 h-4 w-4" />
              {primaryLabel}
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

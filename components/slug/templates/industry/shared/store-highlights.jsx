"use client";

import {
  Banknote,
  BadgePercent,
  CalendarCheck,
  CreditCard,
  Crown,
  RotateCcw,
  ShoppingBag,
  Store,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import { getIndustryGroup, getStorefrontOrderModes } from "@/lib/pos/industry-config";
import { getStoreFacts } from "@/lib/storefront/store-facts";

const ICONS = {
  delivery: Truck,
  pickup: Store,
  minOrder: ShoppingBag,
  cod: Banknote,
  online: CreditCard,
  returns: RotateCcw,
  coupons: BadgePercent,
  membership: Crown,
  wallet: Wallet,
  bookings: CalendarCheck,
};

/*
 * What this business does and does not offer (cash on delivery, returns,
 * delivery, coupons, booking...), straight from its settings, so customers
 * know the terms before they order. Used by the retail and hotel templates.
 */
export function useStoreFacts(t) {
  return getStoreFacts(t, getIndustryGroup(t), {
    orderModes: getStorefrontOrderModes(t),
  });
}

export function StoreFactList({ facts, className = "" }) {
  if (!facts.length) return null;

  return (
    <ul className={`grid gap-x-6 gap-y-3 sm:grid-cols-2 ${className}`}>
      {facts.map(({ key, label, available }) => {
        const Icon = available ? ICONS[key] || BadgePercent : XCircle;

        return (
          <li
            key={key}
            className={`flex items-center gap-3 text-sm font-normal ${
              available ? "text-slate-900" : "text-slate-400"
            }`}
          >
            <Icon
              className={`h-5 w-5 shrink-0 ${
                available ? "text-slate-500" : "text-slate-300"
              }`}
            />
            {label}
          </li>
        );
      })}
    </ul>
  );
}

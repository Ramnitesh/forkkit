"use client";

import {
  Building2,
  ChevronRight,
  Clock,
  CreditCard,
  ListOrdered,
  MessageCircle,
  Palette,
  ReceiptText,
  ShoppingCart,
  Truck,
  User,
} from "lucide-react";
import { OWNER_SETTINGS_SECTIONS } from "@/lib/business/settings-sections.mjs";

export const SECTION_DETAILS = {
  business: {
    label: "Business details",
    description: "Name, contacts, address and social links",
    icon: Building2,
  },
  look: {
    label: "Storefront look",
    description: "Store link, logo, banner, colours and products",
    icon: Palette,
  },
  orders: {
    label: "Orders & delivery",
    description: "Order types, delivery and returns",
    icon: Truck,
  },
  checkout: {
    label: "Cart & checkout",
    description: "Enquiry, WhatsApp, date and time, and checkout",
    icon: ShoppingCart,
  },
  hours: {
    label: "Opening hours",
    description: "When you are open each day",
    icon: Clock,
  },
  payments: {
    label: "Payments",
    description: "How customers can pay",
    icon: CreditCard,
  },
  tax: {
    label: "GST & invoicing",
    description: "Tax, registration and signature (coming soon)",
    icon: ReceiptText,
  },
  messages: {
    label: "Messages",
    description: "Invoice message and WhatsApp integration",
    icon: MessageCircle,
  },
  statuses: {
    label: "Order statuses",
    description: "The steps your team follows",
    icon: ListOrdered,
  },
  profile: {
    label: "My profile",
    description: "Your name and login details",
    icon: User,
  },
};

/* The section menu: a side menu on desktop, a full-screen list on phones. */
export function SettingsNav({
  section,
  isBusy,
  onSelect,
  hidden = [],
  className = "",
}) {
  return (
    <nav aria-label="Settings sections" className={className}>
      <ul className="overflow-hidden rounded-xl border border-border bg-card lg:space-y-1 lg:p-2">
        {[...OWNER_SETTINGS_SECTIONS, "profile"]
          .filter((value) => !hidden.includes(value))
          .map((value) => {
          const { label, description, icon: Icon } = SECTION_DETAILS[value];
          const active = value === section;

          return (
            <li key={value} className="border-b border-border last:border-b-0 lg:border-b-0">
              <button
                type="button"
                disabled={isBusy}
                aria-current={active ? "page" : undefined}
                onClick={() => onSelect(value)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted disabled:opacity-60 lg:rounded-lg lg:px-3 lg:py-2.5 ${active ? "lg:bg-muted" : ""}`}
              >
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />

                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">
                    {label}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {description}
                  </span>
                </span>

                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground lg:hidden" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

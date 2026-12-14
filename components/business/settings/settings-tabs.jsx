"use client";

import { Building2, Store, CreditCard, ListOrdered, User } from "lucide-react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/*
 * Payments and Statuses sit beside the store tabs because what they write is
 * storefront and day-to-day behaviour, not business identity. Everything except
 * Profile is for the owner only, and Profile stays at the far right.
 */
const OWNER_TABS = [
  { value: "business", label: "Business", icon: Building2 },
  { value: "store", label: "Store", icon: Store },
  { value: "payments", label: "Payments", icon: CreditCard },
  { value: "statuses", label: "Statuses", icon: ListOrdered },
];
const PROFILE_TAB = { value: "profile", label: "Profile", icon: User };

export function SettingsTabs({ canManageBusiness, isBusy, setActiveTab, activeTab }) {
  const tabs = canManageBusiness ? [...OWNER_TABS, PROFILE_TAB] : [PROFILE_TAB];

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="sticky top-14 z-20 mb-6">
      <TabsList className="flex h-auto w-full backdrop-blur">
        {tabs.map(({ value, label, icon: Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            disabled={isBusy}
            className="min-w-0 flex-1 flex-col gap-1 px-1 py-2 text-[11px] sm:flex-row sm:gap-2 sm:px-3 sm:text-sm"
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

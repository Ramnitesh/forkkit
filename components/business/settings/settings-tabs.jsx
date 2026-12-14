"use client";

import {
  Building2,
  Store,
  CreditCard,
  ListOrdered,
  User,
  BellRing,
} from "lucide-react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/*
 * Store, Payments and Statuses are owner settings. Alerts is available to
 * every signed-in role, with Profile kept at the far right.
 */
const ALERTS_TAB = { value: "alerts", label: "Alerts", icon: BellRing };
const OWNER_TABS = [
  { value: "business", label: "Business", icon: Building2 },
  { value: "store", label: "Store", icon: Store },
  ALERTS_TAB,
  { value: "payments", label: "Payments", icon: CreditCard },
  { value: "statuses", label: "Statuses", icon: ListOrdered },
];
const PROFILE_TAB = { value: "profile", label: "Profile", icon: User };

export function SettingsTabs({ canManageBusiness, isBusy, setActiveTab, activeTab }) {
  const tabs = canManageBusiness
    ? [...OWNER_TABS, PROFILE_TAB]
    : [ALERTS_TAB, PROFILE_TAB];

  return (
    <Tabs
      value={activeTab}
      onValueChange={setActiveTab}
      className="sticky top-14 z-20 mb-6"
    >
      <TabsList className="flex h-auto w-full gap-0.5 rounded-xl border border-border bg-muted/95 p-1 shadow-sm backdrop-blur sm:gap-2">
        {tabs.map(({ value, label, icon: Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            disabled={isBusy}
            className="min-w-0 flex-1 flex-col gap-0.5 whitespace-nowrap px-0 py-1.5 text-[9px] sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm"
          >
            <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

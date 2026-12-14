"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function TeamTabs({ tabs, setTab, tab }) {
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="flex h-auto w-full">
        {tabs.map((t) => (
          <TabsTrigger key={t.id} value={t.id} className="min-w-0 flex-1 flex-col gap-1 px-1 py-2 text-[11px] sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm">
            <t.icon className="h-4 w-4" />
            <span className="sm:hidden">{t.id === "members" ? "Members" : t.label}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

"use client";

export default function TeamTabs({ tabs, setTab, tab }) {
  return (
    <div className="flex gap-1 rounded-xl bg-muted p-1 sm:border sm:bg-card">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => setTab(t.id)}
          className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3 sm:py-2 sm:text-sm ${
            tab === t.id
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          <t.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="sm:hidden">
            {t.id === "members" ? "Members" : t.label}
          </span>
          <span className="hidden sm:inline">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

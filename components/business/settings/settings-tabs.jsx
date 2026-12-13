"use client";

import { Building2, Store, CreditCard, ListOrdered, User } from "lucide-react";

export function SettingsTabs({ canManageBusiness, isBusy, setActiveTab, activeTab }) {
  return (
    <div
      className={`sticky top-14 z-20 mb-6 grid gap-1.5 rounded-xl border border-neutral-200 bg-muted/95 p-1 shadow-sm backdrop-blur ${canManageBusiness ? "grid-cols-5 sm:gap-2" : "grid-cols-1"}`}
    >
      {/* BUSINESS */}

      {canManageBusiness && (
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setActiveTab("business")}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "business" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Building2 className="h-4 w-4" />
            <span>Business</span>
          </button>

          {/* STORE */}

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setActiveTab("store")}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "store" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Store className="h-4 w-4" />
            <span>Store</span>
          </button>
        </>
      )}

      {canManageBusiness && (
        <>
          {/*
            Payments lives beside the store tabs because what it writes - the
            checkout payment options - is storefront behaviour, not business
            identity. Owner only, like every other tenant setting.
          */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setActiveTab("payments")}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "payments" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Payments</span>
          </button>
          {/*
            Statuses lives beside the store tabs because what it writes - the
            workflow your team follows on orders and bookings - is operational
            behaviour, like payments. Owner only, like every other tenant
            setting.
          */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setActiveTab("statuses")}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "statuses" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <ListOrdered className="h-4 w-4" />
            <span>Statuses</span>
          </button>
        </>
      )}

      {/* PROFILE stays at the far right of every tab layout. */}

      <button
        type="button"
        disabled={isBusy}
        onClick={() => setActiveTab("profile")}
        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm ${activeTab === "profile" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
      >
        <User className="h-4 w-4" />
        <span>Profile</span>
      </button>
    </div>
  );
}

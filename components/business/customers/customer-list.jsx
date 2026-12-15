"use client";

import { ChevronRight, Clock3, CreditCard, Crown } from "lucide-react";

import StatusBadge from "@/components/common/status-badge";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

const inr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const SOURCE_TONES = { order: "primary", booking: "info", signup: "success", walkin: "neutral" };

const SOURCE_LABELS = {
  order: "Order",
  booking: "Booking",
  signup: "Signed up",
  walkin: "Added",
};

export function formatDate(value) {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return "-";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTimeAgo(value) {
  if (!value) return "-";

  const timestamp = new Date(value).getTime();

  if (Number.isNaN(timestamp)) return "-";

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hr ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 30) {
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  const months = Math.floor(days / 30);

  if (months < 12) {
    return `${months} month${months === 1 ? "" : "s"} ago`;
  }

  const years = Math.floor(days / 365);

  return `${years} yr${years === 1 ? "" : "s"} ago`;
}

const lastSeenOf = (customer) => customer.lastSeenAt || customer.createdAt;

function Profile({ customer }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ProfileCircle
        name={customer.name}
        phone={customer.phone}
        className="h-10 w-10 shrink-0 rounded-2xl text-base"
      />
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <p className="max-w-full truncate text-sm font-bold text-foreground">{customer.name || "Unnamed"}</p>
          <StatusBadge tone={SOURCE_TONES[customer.source]}>
            {SOURCE_LABELS[customer.source] || "Customer"}
          </StatusBadge>
          {customer.membershipName && (
            <StatusBadge tone="success" className="max-w-full">
              <Crown className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {customer.membershipName}
                {customer.membershipExpiresAt && ` till ${formatDate(customer.membershipExpiresAt)}`}
              </span>
            </StatusBadge>
          )}
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">{customer.phone || "No phone"}</p>
      </div>
    </div>
  );
}

export const customerColumns = [
  { key: "profile", header: "Customer profile", cell: (customer) => <Profile customer={customer} /> },
  {
    key: "activity",
    header: "Activity & timeline",
    cell: (customer) => (
      <div className="text-xs text-muted-foreground">
        <p className="inline-flex items-center gap-1">
          <Clock3 className="h-3 w-3 shrink-0" />
          Last seen {formatTimeAgo(lastSeenOf(customer))}
        </p>
        {customer.lastLoginAt && <p className="mt-1 pl-4">Logged in {formatDate(customer.lastLoginAt)}</p>}
      </div>
    ),
  },
  {
    key: "orders",
    header: "Orders & spend",
    cell: (customer) => (
      <>
        <p className="text-sm font-semibold text-foreground">{customer.ordersCount || 0} orders</p>
        <p className="text-xs text-muted-foreground">{inr(customer.lifetimeSpend)} spent</p>
      </>
    ),
  },
  {
    key: "wallet",
    header: "Wallet & loyalty",
    className: "text-right",
    cell: (customer) => (
      <div className="inline-flex items-center gap-2 text-xs text-primary">
        <CreditCard className="h-3.5 w-3.5 shrink-0" />
        <div>
          <p className="font-semibold">{inr(customer.walletBalance)}</p>
          <p>{customer.points || 0} pts</p>
        </div>
      </div>
    ),
  },
];

export function CustomerCard({ customer }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Profile customer={customer} />
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold text-primary">{inr(customer.walletBalance)}</p>
            <p className="text-xs text-muted-foreground">{customer.points || 0} pts</p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-xs">
          <p className="text-muted-foreground">Last seen {formatTimeAgo(lastSeenOf(customer))}</p>
          <p className="text-right font-semibold text-foreground">
            {customer.ordersCount || 0} orders · {inr(customer.lifetimeSpend)}
          </p>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />
    </div>
  );
}

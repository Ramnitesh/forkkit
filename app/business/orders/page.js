"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useOutletStore } from "@/lib/outlet-context";
import { formatDateTime } from "@/lib/utils";
import { isServiceTemplate } from "@/lib/product-types";
import {
  ALLOWED_STATUSES,
  ORDER_STATUS_OPTIONS,
  DEFAULT_ORDER_STATUS,
  normalizeOrderStatus,
  canEditMembership,
} from "@/lib/order-status";
import { buildInvoiceShareUrl } from "@/lib/invoice-share";
import { normalizePaymentSource } from "@/lib/payment-source";
import {
  getRecordCapabilities,
  supportsDelivery,
} from "@/lib/business-capabilities";
import {
  getRecordAccess,
  describeBookingLock,
  getRecordKind,
} from "@/lib/record-access";
import ServiceProductPicker from "@/components/business/ServiceProductPicker";
import OrderStatusBadge from "@/components/business/OrderStatusBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  MapPin,
  ShoppingBag,
  User,
  X,
  Plus,
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  History,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  UserCheck,
  Wallet,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const DEFAULT_DURATION_MINUTES = 30;

// ============================================================
// DATE HELPERS
// ============================================================

const pad = (n) => String(n).padStart(2, "0");

const toLocalValue = (date) => {
  if (!date) return "";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fromLocalValue = (value) => {
  if (!value) return "";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return d.toISOString();
};

const getDateKey = (date) => {
  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const getLocalDateKey = (date) => {
  if (!date) return "";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return getDateKey(d);
};

const getMonthKey = (date) => {
  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const getStartOfMonth = (date) => {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

const getDaysInMonth = (date) => {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
};

const getFirstDayOfMonth = (date) => {
  const d = new Date(date);

  // Monday = 0
  return (d.getDay() + 6) % 7;
};

const addMinutes = (date, minutes) => {
  return new Date(new Date(date).getTime() + minutes * 60 * 1000);
};

const formatTime = (date) => {
  if (!date) return "";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
};

const formatDayName = (date) => {
  return new Date(date).toLocaleDateString("en-IN", {
    weekday: "long",
  });
};

const formatCalendarDate = (date) => {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatMonthYear = (date) => {
  return new Date(date).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

const sameDay = (a, b) => {
  if (!a || !b) return false;

  return getDateKey(a) === getDateKey(b);
};

// ============================================================
// DATE RANGE FILTER
// ============================================================

/*
 * The orders list filters server-side on a UTC half-open range
 * (`>= from` AND `< to`) against COALESCE("scheduledAt","createdAt").
 *
 * "Today" has to mean today *where the business owner is sitting*, so the
 * browser's local calendar day is converted to UTC instants before being
 * put in the URL. Sending a bare `YYYY-MM-DD` would slice on the UTC date
 * and quietly drop or duplicate orders around midnight.
 */

const startOfDayUtc = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);

/** UTC ISO instant for the start of the given local day. */
const dayStartIso = (date) => startOfDayUtc(date).toISOString();

/** UTC ISO instant for the start of the day *after* the given local day. */
const dayAfterEndIso = (date) =>
  new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
    0,
    0,
    0,
    0,
  ).toISOString();

const addDays = (date, days) => {
  const d = new Date(date);

  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
};

/**
 * Preset date windows, resolved against the browser's local calendar.
 * Each returns the UTC ISO pair the API expects, or nulls for "all time".
 */
const DATE_PRESETS = [
  {
    key: "today",
    label: "Today",
    resolve: () => {
      const now = new Date();

      return { from: dayStartIso(now), to: dayAfterEndIso(now) };
    },
  },
  {
    key: "yesterday",
    label: "Yesterday",
    resolve: () => {
      const day = addDays(new Date(), -1);

      return { from: dayStartIso(day), to: dayAfterEndIso(day) };
    },
  },
  {
    key: "last7",
    label: "Last 7 days",
    resolve: () => {
      const now = new Date();

      return {
        from: dayStartIso(addDays(now, -6)),
        to: dayAfterEndIso(now),
      };
    },
  },
  {
    key: "thisMonth",
    label: "This month",
    resolve: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);

      return { from: dayStartIso(start), to: end.toISOString() };
    },
  },
  {
    key: "all",
    label: "All time",
    resolve: () => ({ from: null, to: null }),
  },
];

/** Resolves a preset key to its { from, to } pair. */
const resolveDatePreset = (key) => {
  const preset = DATE_PRESETS.find((p) => p.key === key);

  return preset ? preset.resolve() : null;
};

/** Matches a { from, to } pair back to a preset key, else "custom". */
const matchDatePreset = (from, to) => {
  if (!from && !to) return "all";

  const found = DATE_PRESETS.find((preset) => {
    if (preset.key === "all") return false;

    const range = preset.resolve();

    return range.from === from && range.to === to;
  });

  return found ? found.key : "custom";
};

/** Human summary of the active window, for the range-picker trigger. */
const describeDateRange = (from, to) => {
  if (!from && !to) return "All time";

  if (from && to) {
    const start = new Date(from);
    const end = new Date(to);

    // The exclusive end is midnight after the last day, so step back one.
    const lastDay = addDays(end, -1);

    if (getDateKey(start) === getDateKey(lastDay)) {
      return formatCalendarDate(start);
    }

    return `${start.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} – ${lastDay.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
  }

  const only = new Date(from || to);

  return Number.isNaN(only.getTime()) ? "All time" : formatCalendarDate(only);
};

// ============================================================
// DURATION / END TIME
// ============================================================

const getDurationMinutes = (record) => {
  const possibleValues = [
    record?.durationMinutes,
    record?.serviceDuration,
    record?.appointmentDuration,
    record?.bookingDuration,
    record?.duration,
  ];

  for (const value of possibleValues) {
    const minutes = Number(value);

    if (Number.isFinite(minutes) && minutes > 0) {
      return minutes;
    }
  }

  return DEFAULT_DURATION_MINUTES;
};

const getScheduledEnd = (record) => {
  if (!record?.scheduledAt) {
    return null;
  }

  const explicitEnd =
    record?.scheduledEndAt ||
    record?.scheduledEnd ||
    record?.endAt ||
    record?.endTime;

  if (explicitEnd) {
    const start = new Date(record.scheduledAt);
    let end = new Date(explicitEnd);

    if (!Number.isNaN(end.getTime())) {
      /*
       * If the API provides only a time such as "11:30",
       * combine it with the scheduled date.
       */
      if (
        typeof explicitEnd === "string" &&
        /^\d{1,2}:\d{2}/.test(explicitEnd)
      ) {
        const [hours, minutes] = explicitEnd
          .split(":")
          .map((value) => Number(value));

        end = new Date(start);
        end.setHours(hours, minutes, 0, 0);
      }

      /*
       * Protect against an end time that is accidentally
       * before the start time.
       */
      if (end > start) {
        return end;
      }
    }
  }

  return addMinutes(record.scheduledAt, getDurationMinutes(record));
};

// ============================================================
// OVERLAP HELPERS
// ============================================================

const recordsOverlap = (a, b) => {
  if (!a?.scheduledAt || !b?.scheduledAt) {
    return false;
  }

  const startA = new Date(a.scheduledAt);
  const endA = getScheduledEnd(a);

  const startB = new Date(b.scheduledAt);
  const endB = getScheduledEnd(b);

  if (
    Number.isNaN(startA.getTime()) ||
    Number.isNaN(endA?.getTime()) ||
    Number.isNaN(startB.getTime()) ||
    Number.isNaN(endB?.getTime())
  ) {
    return false;
  }

  return startA < endB && endA > startB;
};

const getOverlapCount = (record, records) => {
  return records.filter(
    (other) =>
      String(other.id) !== String(record.id) && recordsOverlap(record, other),
  ).length;
};

const getOverlapRecords = (record, records) => {
  return records.filter(
    (other) =>
      String(other.id) !== String(record.id) && recordsOverlap(record, other),
  );
};

// ============================================================
// COMPACT ROW DISPLAY
// ============================================================

/*
 * Presentation-only formatting for the dense list rows.
 *
 * `formatDateTime` is deliberately verbose ("Mon, 12 Oct 2026, 02:30 PM"),
 * which is right for prose and far too wide for a 104px column. These two
 * helpers split the same value into a bold time and a short date so a row
 * can show the schedule without a second line of helper text.
 *
 * They read stored fields and never recompute anything.
 */

/** "02:30 PM" */
const formatRowTime = (date) => formatTime(date);

/** "12 Oct 26" */
const formatRowDate = (date) => {
  if (!date) return "";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) {
    return "";
  }

  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
};

/**
 * Classify a record's payment state for the list.
 *
 * Reads only the stored columns the list query already returns
 * (`paymentStatus`, `paymentAmount`, `walletApplied`,
 * `membershipWalletPaid`, `membershipDiscount`) and labels them. It does
 * not recompute what is owed — the server stays the only authority on
 * the bill — so a row can never disagree with the detail view.
 *
 * A wallet draw wins over the payment status because money demonstrably
 * left the pot, and "Partial" is only claimed when an amount was
 * recorded that is short of the stored total.
 */
const getPaymentState = (order) => {
  const walletPaid = Math.max(0, Number(order?.walletApplied || 0));

  const membershipWalletPaid = Math.max(
    0,
    Number(order?.membershipWalletPaid || 0),
  );

  const membershipDiscount = Math.max(
    0,
    Number(order?.membershipDiscount || 0),
  );

  const paymentStatus = String(order?.paymentStatus || "unpaid").toLowerCase();

  const paid = Math.max(0, Number(order?.paymentAmount || 0));
  const total = Math.max(0, Number(order?.total || 0));

  if (walletPaid > 0 || membershipWalletPaid > 0) {
    const figure = walletPaid > 0 ? walletPaid : membershipWalletPaid;

    return {
      key: "wallet",
      label: membershipWalletPaid > 0 ? "Membership" : "Wallet",
      detail: inr(figure),
    };
  }

  const short = total > 0 && paid > 0 && paid < total;

  if (paymentStatus === "paid") {
    return {
      key: short ? "partial" : "paid",
      label: short ? "Partial" : "Paid",
      detail: short ? inr(paid) : null,
    };
  }

  if (paid > 0) {
    return { key: "partial", label: "Partial", detail: inr(paid) };
  }

  if (paymentStatus === "pending") {
    return { key: "pending", label: "Pending", detail: null };
  }

  if (membershipDiscount > 0) {
    return { key: "membership", label: "Membership", detail: null };
  }

  return { key: "unpaid", label: "Unpaid", detail: null };
};

const PAYMENT_STATE_STYLES = {
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  partial: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  pending: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300",
  wallet: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300",
  membership: "border-primary/30 bg-primary/10 text-primary",
  unpaid: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300",
};

/**
 * One row's payment state, plus the membership discount indicator when
 * one was granted. Purely presentational — the parent passes the record
 * through untouched.
 */
function PaymentStateChip({ order, className = "" }) {
  const state = getPaymentState(order);

  const membershipDiscount = Math.max(
    0,
    Number(order?.membershipDiscount || 0),
  );

  const hasMembership =
    membershipDiscount > 0 || Boolean(order?.membershipId || order?.membership);

  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-1 ${className}`}>
      <span
        className={[
          "inline-flex max-w-full items-center gap-1 truncate rounded border px-1.5 py-0.5 text-[10px] font-medium",
          PAYMENT_STATE_STYLES[state.key],
        ].join(" ")}
      >
        {state.key === "wallet" && <Wallet className="h-2.5 w-2.5 shrink-0" />}

        {state.label}

        {state.detail && (
          <span className="font-semibold tabular-nums">{state.detail}</span>
        )}
      </span>

      {/*
        The discount granted on the bill. Deliberately a separate chip from
        the payment state above: one is a benefit, the other is money that
        actually moved.
      */}
      {membershipDiscount > 0 && (
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Crown className="h-2.5 w-2.5" />
          −{inr(membershipDiscount)}
        </span>
      )}

      {hasMembership && membershipDiscount <= 0 && (
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
          <Crown className="h-2.5 w-2.5" />
          Member
        </span>
      )}
    </div>
  );
}

// ============================================================
// COMPONENT
// ============================================================

/**
 * The All / Orders / Bookings / Calendar switcher.
 *
 * A segmented control rather than a row of cards: it is the primary view
 * switcher, so it is shared verbatim by the list and calendar layouts
 * instead of each carrying its own way out.
 *
 * Which segments appear comes from two gates (see lib/record-access.js):
 * the business template decides whether bookings are possible at all,
 * and the tenant's subscription plan decides whether they are unlocked.
 *
 * The Bookings segment stays visible while locked — that is deliberate.
 * Hiding it would leave the tenant with no way to discover that bookings
 * exist as an upgrade, and the empty Orders list would look identical to
 * "this business takes no bookings". The segment routes to the upgrade
 * state instead of a list, so the tab is always an honest affordance.
 */
function RecordTypeTabs({
  typeFilter,
  onChange,
  access,
  orderLabel,
  bookingLabel,
}) {
  const tabClass = "h-7 shrink-0 px-2.5 text-xs";

  const showsOrders = access.hasOrders;
  const showsBookings = access.supportsBookings;
  const showsCalendar = access.bookingAvailable;

  // "All" only means something when the page can actually show both.
  const showsAll = showsOrders && showsBookings && access.bookingAvailable;

  return (
    <div className="flex gap-0.5 overflow-x-auto rounded-lg border bg-muted/30 p-0.5">
      {showsAll && (
        <Button
          type="button"
          size="sm"
          className={tabClass}
          variant={typeFilter === "all" ? "default" : "ghost"}
          onClick={() => onChange("all")}
        >
          All
        </Button>
      )}

      {showsOrders && (
        <Button
          type="button"
          size="sm"
          className={tabClass}
          variant={typeFilter === "order" ? "default" : "ghost"}
          onClick={() => onChange("order")}
        >
          <ShoppingBag className="mr-1 h-3.5 w-3.5" />
          {orderLabel}
        </Button>
      )}

      {showsBookings && (
        <Button
          type="button"
          size="sm"
          className={tabClass}
          variant={typeFilter === "booking" ? "default" : "ghost"}
          onClick={() => onChange("booking")}
        >
          <CalendarDays className="mr-1 h-3.5 w-3.5" />
          {bookingLabel}

          {/* Marks the segment as an upgrade rather than an empty list. */}
          {access.bookingLocked && (
            <Crown className="ml-1 h-3 w-3 text-orange-500" />
          )}
        </Button>
      )}

      {showsCalendar && (
        <Button
          type="button"
          size="sm"
          className={tabClass}
          variant={typeFilter === "calendar" ? "default" : "ghost"}
          onClick={() => onChange("calendar")}
        >
          <CalendarDays className="mr-1 h-3.5 w-3.5" />
          Calendar
        </Button>
      )}
    </div>
  );
}

/**
 * The upgrade state for the Bookings segment.
 *
 * Shown *instead of* the bookings list when the template supports
 * bookings but the tenant has not activated the feature and has no
 * existing bookings. It explains the upsell rather than rendering a
 * silently empty list, which would be indistinguishable from "no
 * bookings today".
 *
 * Orders are untouched by this — the tenant keeps full access to them,
 * which is the whole point of gating bookings separately.
 */
function BookingsUpgradeCard({ access }) {
  const copy = describeBookingLock(access);

  if (!copy) return null;

  return (
    <Card className="border-orange-200 bg-orange-50/60 p-6 text-center dark:border-orange-900 dark:bg-orange-950/30">
      <Crown className="mx-auto mb-2 h-6 w-6 text-orange-500" />

      <p className="text-sm font-medium text-foreground">{copy.title}</p>

      <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
        {copy.body}
      </p>

      {/*
        Both CTAs go to the plan page, because bookings ship with the
        Growth plan rather than as a marketplace add-on. Offering a
        "manage features" route here would dead-end: the feature is not
        in the catalog to activate.
      */}
      <Link href="/business/subscription">
        <Button
          size="sm"
          className="mt-4 h-8 bg-gradient-to-r from-orange-500 to-rose-500"
        >
          <Crown className="mr-1.5 h-3.5 w-3.5" />
          {copy.cta}
        </Button>
      </Link>

      <p className="mt-3 text-[11px] text-muted-foreground">
        Your orders and deliveries are unaffected.
      </p>
    </Card>
  );
}

/**
 * Advisory staff-availability banner. Shows green when the slot is
 * clear, amber when there are reasons the staff member is busy or
 * unshifted (warn-and-allow — the caller chooses whether to save).
 */
function AvailabilityWarning({ availability, checking, compact = false }) {
  if (checking) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Checking staff availability…
      </div>
    );
  }

  if (!availability) return null;

  if (availability.available) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Staff member is available at this time.
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 ${compact ? "" : ""}`}
    >
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Staff member may be unavailable
      </div>

      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {(availability.reasons || []).map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      {!compact && (
        <div className="mt-1 text-[11px] text-amber-700/80">
          You can still save — this is a heads-up, not a block.
        </div>
      )}
    </div>
  );
}

/**
 * Shared searchable customer picker used by the create + edit forms.
 * The search itself is debounced in the parent (customerQuery /
 * customerResults); this component is purely presentational.
 */
function CustomerPickerDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
  results,
  searching,
  onSelect,
  customerLabel = "customer",
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Select a customer</DialogTitle>

          <DialogDescription>
            Search the customer directory, or close this and type the details of
            a new {customerLabel}.
          </DialogDescription>
        </DialogHeader>

        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search by name or phone…"
          autoFocus
        />

        <div className="max-h-72 space-y-2 overflow-y-auto">
          {searching && (
            <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching…
            </div>
          )}

          {!searching && query.trim().length >= 2 && results.length === 0 && (
            <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
              No matching customers. Close this and create a new one.
            </div>
          )}

          {results.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => onSelect(customer)}
              className="w-full rounded-lg border p-3 text-left transition hover:border-primary/50 hover:bg-muted/40"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {customer.name || "Unnamed customer"}
                  </div>

                  <div className="truncate text-xs text-muted-foreground">
                    {customer.phone || "No phone"}
                  </div>
                </div>

                {Number(customer.lifetimeSpend || 0) > 0 && (
                  <div className="shrink-0 text-xs font-semibold">
                    ₹
                    {Number(customer.lifetimeSpend || 0).toLocaleString(
                      "en-IN",
                    )}
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function BusinessOrders() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [tenantTemplate, setTenantTemplate] = useState(null);

  /*
   * Server-resolved booking entitlement (lib/record-access.js). Preferred
   * over re-deriving it here because the server's verdict includes the
   * all-time grandfather count, which the client cannot see from a single
   * filtered page of results, and because only the server knows the
   * effective plan after expiry is resolved. Null until the first load
   * resolves; it arrives in the same render batch as tenantTemplate, so
   * the fallback below is never observable.
   */
  const [serverAccess, setServerAccess] = useState(null);

  // Needed to build the public invoice link, which is tenant-scoped.
  const [tenantSlug, setTenantSlug] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Server-side pagination metadata.
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Custom range picker, kept open while the user picks both endpoints.
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeDraft, setRangeDraft] = useState({
    from: undefined,
    to: undefined,
  });

  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() =>
    getDateKey(new Date()),
  );

  // ============================================================
  // FILTERS (URL IS THE SOURCE OF TRUTH)
  // ============================================================

  // Declared up here rather than beside loadOrders: the filter block below
  // builds its query string from it, so it has to exist first.
  const outletId = useOutletStore((s) => s.outletId);

  /*
   * Every filter below is read straight off the query string so that a
   * refresh keeps the view, back/forward works, and a filtered view can be
   * bookmarked or shared. Defaults land on "today" + "pending", which is
   * what a business owner wants to see on open.
   */

  const todayRange = DATE_PRESETS[0].resolve();

  /*
   * "No filter" has to be representable in the URL, and a *missing* param
   * has to mean "use the default". Those are different things, so the
   * explicit `all` sentinel carries "no filter" and an absent param keeps
   * meaning the default (today / pending).
   *
   * Deleting the param instead would let the `??` default below quietly
   * reinstate pending/today the moment the user asked for everything.
   */
  const isAllTime = searchParams.get("range") === "all";

  const dateFrom = isAllTime
    ? null
    : (searchParams.get("from") ?? todayRange.from);

  const dateTo = isAllTime ? null : (searchParams.get("to") ?? todayRange.to);

  const statusParam = searchParams.get("status");

  // Absent → the default. Present as "all" (or anything unrecognised) →
  // no status narrowing at all.
  const statusFilter =
    statusParam === null
      ? DEFAULT_ORDER_STATUS
      : normalizeOrderStatus(statusParam);

  const searchTerm = searchParams.get("search") || "";

  const page = Math.max(Number(searchParams.get("page")) || 1, 1);

  const pageSize = Math.min(
    Math.max(Number(searchParams.get("limit")) || 25, 1),
    100,
  );

  const typeFilter = ["all", "order", "booking", "calendar"].includes(
    searchParams.get("type"),
  )
    ? searchParams.get("type")
    : "all";

  const activePreset = matchDatePreset(dateFrom, dateTo);

  const hasActiveFilters =
    activePreset !== "today" ||
    statusFilter !== DEFAULT_ORDER_STATUS ||
    Boolean(searchTerm);

  /**
   * The calendar renders a whole month grid and needs every booking that
   * falls in it, so it opts out of the date/status/search narrowing and
   * asks for a wide window instead.
   */
  const isCalendarView = typeFilter === "calendar";

  const listParams = useMemo(() => {
    const params = new URLSearchParams();

    if (outletId && outletId !== "all") {
      params.set("outletId", outletId);
    }

    if (searchTerm) params.set("search", searchTerm);

    if (isCalendarView) {
      // Wide net: a month either side covers the navigable calendar.
      const now = new Date();

      params.set(
        "from",
        dayStartIso(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      );
      params.set(
        "to",
        new Date(now.getFullYear(), now.getMonth() + 2, 1).toISOString(),
      );
      params.set("limit", "100");
    } else {
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);
      if (statusFilter) params.set("status", statusFilter);
      params.set("page", String(page));
      params.set("limit", String(pageSize));
    }

    return params.toString();
  }, [
    outletId,
    searchTerm,
    isCalendarView,
    dateFrom,
    dateTo,
    statusFilter,
    page,
    pageSize,
  ]);

  /**
   * Writes the filter set back to the URL. `replace: true` keeps each
   * keystroke from filling the history stack; any *explicit* navigation
   * (preset click, page change) passes replace: false so back still works.
   */
  const applyFilters = useCallback(
    (next, { replace: shouldReplace = true } = {}) => {
      const params = new URLSearchParams(searchParams.toString());

      // Changing what you're looking at always returns to the first page.
      if (next.page === undefined) params.delete("page");

      Object.entries(next).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });

      const query = params.toString();

      router[shouldReplace ? "replace" : "push"](
        query ? `/business/orders?${query}` : "/business/orders",
        { scroll: false },
      );
    },
    [router, searchParams],
  );

  const setDatePreset = useCallback(
    (key) => {
      const range = resolveDatePreset(key);

      if (!range) return;

      // "All time" clears the window, so it must be recorded as an explicit
      // `range=all` — dropping from/to would let the default put today back.
      if (!range.from && !range.to) {
        applyFilters(
          { range: "all", from: undefined, to: undefined, page: undefined },
          { replace: false },
        );

        return;
      }

      applyFilters(
        {
          range: undefined,
          from: range.from,
          to: range.to,
          page: undefined,
        },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setDateRange = useCallback(
    (from, to) => {
      applyFilters(
        { range: undefined, from, to, page: undefined },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setStatusFilter = useCallback(
    (value) => {
      // "All statuses" must be written as an explicit `status=all` rather
      // than removing the param, or the pending default comes straight back.
      applyFilters(
        { status: value || "all", page: undefined },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setTypeFilter = useCallback(
    (value) => {
      applyFilters({ type: value, page: undefined }, { replace: false });
    },
    [applyFilters],
  );

  const setPage = useCallback(
    (value) => {
      applyFilters(
        { page: value === 1 ? undefined : String(value) },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setPageSize = useCallback(
    (value) => {
      applyFilters(
        { limit: value === 25 ? undefined : String(value), page: undefined },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const clearFilters = useCallback(() => {
    // Reset to the documented defaults: today's window and pending.
    applyFilters(
      {
        range: undefined,
        from: todayRange.from,
        to: todayRange.to,
        status: DEFAULT_ORDER_STATUS,
        page: undefined,
      },
      { replace: false },
    );
  }, [applyFilters, todayRange.from, todayRange.to]);

  // ============================================================
  // EDIT DRAFT STATE (items / status / payment)
  // ============================================================

  const [draftItems, setDraftItems] = useState([]);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftPaymentType, setDraftPaymentType] = useState("");
  const [draftPaymentAmount, setDraftPaymentAmount] = useState(0);
  const [draftPaymentStatus, setDraftPaymentStatus] = useState("unpaid");
  const [orderSaving, setOrderSaving] = useState(false);

  /*
   * Staff-initiated wallet payment. Kept out of the record draft on
   * purpose: a draw moves real money in its own transaction, so it must
   * not ride along with a "Save changes" that also rewrites items and
   * status. Deliberately not persisted as draft state — the amount is
   * confirmed per action, and defaulting the input to whatever was last
   * typed would make a second click re-take the money.
   */
  const [walletBalance, setWalletBalance] = useState(null);
  const [membershipAvailable, setMembershipAvailable] = useState(0);
  const [walletAmount, setWalletAmount] = useState("");
  const [walletBusy, setWalletBusy] = useState(false);

  /*
   * Feature state for the two pots, reported separately from the balances
   * by /api/business/customers/:id/wallet.
   *
   * A pot the tenant no longer pays for is still spendable when the
   * customer already holds money or credit in it — the grace period in
   * moveOrderWallet. So availability is (feature on) OR (something there
   * to spend), and only the first drives configuration: topping up or
   * enrolling while the feature is off would create pot value nobody is
   * paying for.
   */
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [membershipFeatureActive, setMembershipFeatureActive] = useState(false);

  /*
   * Which pot settles the open record. Mirrors the server column so the
   * selector starts from the stored value; the server is authoritative
   * and re-validates on save.
   */
  const [draftPaymentSource, setDraftPaymentSource] = useState("membership");

  /*
   * Releases the lock so another source can be picked. Only meaningful
   * before any money has moved — once a draw exists the source cannot
   * change until that money is returned, which the server enforces.
   */
  const [sourceUnlocked, setSourceUnlocked] = useState(false);

  /*
   * Server-computed membership preview for the in-progress items draft
   * (null when the draft matches the saved order). The discount is
   * scope-aware and capped by the member's balance, so it can only be
   * derived server-side — this mirrors what a save would persist.
   */
  const [discountPreview, setDiscountPreview] = useState(null);

  // Editable customer + schedule
  const [draftCustomer, setDraftCustomer] = useState({
    name: "",
    phone: "",
    address: "",
  });
  const [draftScheduledAt, setDraftScheduledAt] = useState("");

  // Catalog search picker (edit view / create view)
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [catalogCategories, setCatalogCategories] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTarget, setPickerTarget] = useState("edit");

  // Create-new-record form
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    customer: { name: "", phone: "", address: "" },
    mode: "pickup",
    scheduledAt: "",
    notes: "",
    items: [],
  });

  // ============================================================
  // STAFF / CUSTOMER PICKER / HISTORY (phase upgrades)
  // ============================================================

  // Current logged-in user (role gates staff assignment).
  const [me, setMe] = useState(null);

  // Active staff list ({ id, name }) for assignment dropdowns.
  const [staffList, setStaffList] = useState([]);

  // Customer directory search (create + edit customer picker).
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState([]);
  const [customerSearching, setCustomerSearching] = useState(false);
  const [customerPickerFor, setCustomerPickerFor] = useState(null); // "create" | "edit"
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);

  // Selected staff member on the create form / detail draft.
  const [createStaffId, setCreateStaffId] = useState("");
  const [draftStaffId, setDraftStaffId] = useState("");

  // Linked customer id (create form) + availability advisory.
  const [createCustomerId, setCreateCustomerId] = useState(null);
  const [draftCustomerId, setDraftCustomerId] = useState(null);
  const [createAvailability, setCreateAvailability] = useState(null);
  const [draftAvailability, setDraftAvailability] = useState(null);
  const [availabilityChecking, setAvailabilityChecking] = useState(false);

  /*
   * POS membership consent — opt-in off by default. When a linked
   * directory customer has an active membership, the owner may choose
   * to deduct the discount from the member's balance.
   */
  const [useCreateMembership, setUseCreateMembership] = useState(false);
  const [createCustomerMembership, setCreateCustomerMembership] =
    useState(null);

  /*
   * Detail-view membership consent. The counter has an opt-in toggle at
   * creation; the edit view needs the same control so an owner can apply
   * or withdraw a member's discount on a record that is still open.
   */
  const [useDraftMembership, setUseDraftMembership] = useState(false);
  const [draftCustomerMembership, setDraftCustomerMembership] = useState(null);

  // Detail-view activity timeline.
  const [historyEvents, setHistoryEvents] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    if (!selectedOrder) return;

    const customerData = selectedOrder.customer || {};

    setDraftItems(
      Array.isArray(selectedOrder.items)
        ? selectedOrder.items.map((item) => ({ ...item }))
        : [],
    );
    setDraftStatus(selectedOrder.status || "pending");
    setDraftPaymentType(selectedOrder.paymentType || "");
    setDraftPaymentAmount(Number(selectedOrder.paymentAmount || 0));
    setDraftPaymentStatus(selectedOrder.paymentStatus || "unpaid");
    setDraftPaymentSource(normalizePaymentSource(selectedOrder.paymentSource));
    setSourceUnlocked(false);
    setDraftStaffId(selectedOrder.assignedStaffId || "");
    setDraftCustomerId(selectedOrder.customerId || null);
    setDraftCustomer({
      name: customerData.name || "",
      phone: customerData.phone || "",
      address: customerData.address || "",
      tableNumber: customerData.tableNumber || "",
      googleMapsUrl: customerData.googleMapsUrl || "",
    });
    setDraftScheduledAt(
      selectedOrder.scheduledAt ? toLocalValue(selectedOrder.scheduledAt) : "",
    );
    setDraftAvailability(null);
    setUseDraftMembership(selectedOrder.membershipApplied === true);
    setDraftCustomerMembership(null);
  }, [selectedOrder]);

  // Load the order's activity timeline when the detail view opens.
  useEffect(() => {
    if (!selectedOrder) {
      setHistoryEvents([]);
      return;
    }

    let cancelled = false;

    setHistoryLoading(true);

    const loadHistory = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch(
          `/api/business/orders/${selectedOrder.id}/events`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const data = await res.json();

        if (!cancelled) setHistoryEvents(data.events || []);
      } catch (error) {
        console.error("Order history loading error:", error);
        if (!cancelled) setHistoryEvents([]);
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    };

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, [selectedOrder?.id]);

  /*
   * Load the linked customer's active membership so the detail view can
   * offer the same "Apply membership discount" toggle the counter shows
   * at creation. Keyed on the linked id alone, so opening a record,
   * re-linking a different customer and unlinking all resolve here.
   */
  useEffect(() => {
    if (!draftCustomerId) {
      setDraftCustomerMembership(null);
      return;
    }

    let cancelled = false;

    const token = localStorage.getItem("indocia-token");

    fetch(
      `/api/business/membership?customerId=${encodeURIComponent(draftCustomerId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setDraftCustomerMembership(data?.membership || null);
      })
      .catch(() => {
        if (!cancelled) setDraftCustomerMembership(null);
      });

    return () => {
      cancelled = true;
    };
  }, [draftCustomerId]);

  // Load the tenant's catalog once for the searchable item picker.
  useEffect(() => {
    const loadCatalog = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch("/api/business/products", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Unable to load catalog");
        }

        setCatalogProducts(data.products || []);
        setCatalogCategories(data.categories || []);
      } catch (error) {
        console.error("Catalog loading error:", error);
      }
    };

    loadCatalog();
  }, []);

  // Load current user (role gate) + active staff list for assignment.
  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    const loadStaffContext = async () => {
      try {
        const [meRes, staffRes] = await Promise.all([
          fetch("/api/business/me", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch("/api/business/staff", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        const meData = await meRes.json();

        if (meRes.ok && meData.user) {
          setMe(meData.user);
        }

        const staffData = await staffRes.json();

        if (staffRes.ok) {
          setStaffList(
            Array.isArray(staffData.staff)
              ? staffData.staff.map((member) => ({
                  id: member.id,
                  name: member.name,
                }))
              : [],
          );
        }
      } catch (error) {
        console.error("Staff context loading error:", error);
      }
    };

    loadStaffContext();
  }, []);

  // Only owners / managers / super admins can assign staff.
  const canAssignStaff = ["owner", "manager", "super_admin"].includes(me?.role);

  const staffNameById = (staffId) => {
    return staffList.find((member) => member.id === staffId)?.name || null;
  };

  // Debounced customer directory search (used by create + edit pickers).
  useEffect(() => {
    if (!customerPickerOpen || String(customerQuery).trim().length < 2) {
      setCustomerResults([]);
      return;
    }

    let cancelled = false;

    setCustomerSearching(true);

    const timer = setTimeout(async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch(
          `/api/business/customers?q=${encodeURIComponent(customerQuery.trim())}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const data = await res.json();

        if (!cancelled) setCustomerResults(data.customers || []);
      } catch (error) {
        console.error("Customer search error:", error);
        if (!cancelled) setCustomerResults([]);
      } finally {
        if (!cancelled) setCustomerSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [customerQuery, customerPickerOpen]);

  // Advisory staff-availability check for the CREATE form.
  useEffect(() => {
    if (!createStaffId || !createForm.scheduledAt) {
      setCreateAvailability(null);
      return;
    }

    let cancelled = false;

    setAvailabilityChecking(true);

    const check = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const from = fromLocalValue(createForm.scheduledAt);

        const start = new Date(from);

        const end = new Date(start.getTime() + 60 * 60 * 1000);

        const res = await fetch(
          `/api/business/staff/availability?staffId=${encodeURIComponent(
            createStaffId,
          )}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(
            fromLocalValue(end),
          )}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const data = await res.json();

        if (!cancelled) setCreateAvailability(data);
      } catch (error) {
        console.error("Availability check error:", error);
        if (!cancelled) setCreateAvailability(null);
      } finally {
        if (!cancelled) setAvailabilityChecking(false);
      }
    };

    check();

    return () => {
      cancelled = true;
    };
  }, [createStaffId, createForm.scheduledAt]);

  // Advisory staff-availability check for the DETAIL draft (reschedule / reassign).
  useEffect(() => {
    if (!draftStaffId || !draftScheduledAt) {
      setDraftAvailability(null);
      return;
    }

    let cancelled = false;

    setAvailabilityChecking(true);

    const check = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const from = fromLocalValue(draftScheduledAt);

        const start = new Date(from);

        const end = new Date(start.getTime() + 60 * 60 * 1000);

        const res = await fetch(
          `/api/business/staff/availability?staffId=${encodeURIComponent(
            draftStaffId,
          )}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(
            fromLocalValue(end),
          )}&orderId=${encodeURIComponent(selectedOrder?.id || "")}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        const data = await res.json();

        if (!cancelled) setDraftAvailability(data);
      } catch (error) {
        console.error("Availability check error:", error);
        if (!cancelled) setDraftAvailability(null);
      } finally {
        if (!cancelled) setAvailabilityChecking(false);
      }
    };

    check();

    return () => {
      cancelled = true;
    };
  }, [draftStaffId, draftScheduledAt, selectedOrder?.id]);

  const updateDraftItem = (index, key, value) => {
    setDraftItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );
  };

  const removeDraftItem = (index) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index));
  };

  const addDraftItemFromCatalog = (product) => {
    setDraftItems((prev) => [
      ...prev,
      {
        name: product.name,
        unitPrice: Number(product.discountPrice ?? product.price) || 0,
        qty: 1,
        catalogId: product.id,
      },
    ]);
  };

  /*
   * Recalculate the membership discount as the items draft changes.
   *
   * Debounced so dragging a quantity doesn't fire a request per frame,
   * and skipped entirely when the draft still matches the saved order —
   * the stored figures are authoritative until something actually
   * changes. A newer request always wins, so a slow response can never
   * overwrite a fresher one.
   */
  useEffect(() => {
    if (!selectedOrder || draftItems.length === 0) {
      setDiscountPreview(null);

      return undefined;
    }

    const saved = Array.isArray(selectedOrder.items) ? selectedOrder.items : [];

    const unchanged =
      saved.length === draftItems.length &&
      draftItems.every((item, i) => {
        const prev = saved[i] || {};

        return (
          (prev.name || "") === (item.name || "") &&
          Number(prev.qty || 0) === Number(item.qty || 0) &&
          Number(prev.unitPrice || 0) === Number(item.unitPrice || 0)
        );
      });

    /*
     * Flipping the membership toggle re-prices the record on its own,
     * so an untouched item list can't short-circuit the preview.
     */
    const consentChanged =
      (selectedOrder.membershipApplied === true) !== useDraftMembership;

    if (unchanged && !consentChanged) {
      setDiscountPreview(null);

      return undefined;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch(`/api/business/orders/${selectedOrder.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            preview: true,
            applyMembership: useDraftMembership,
            /*
             * Price against the member this save would link, not the one
             * currently stored — otherwise the estimate jumps the moment
             * the owner hits Save. The server reads the phone only; the
             * preview branch returns before any write.
             */
            ...(draftCustomer?.phone
              ? { customer: { phone: draftCustomer.phone } }
              : {}),
            items: draftItems.map((item) => ({
              ...item,
              name: String(item.name || "").trim(),
              qty: Math.max(1, Number(item.qty) || 1),
              unitPrice: Math.max(0, Number(item.unitPrice) || 0),
            })),
          }),
        });

        if (!res.ok) return;

        const data = await res.json();

        if (!cancelled && data?.preview) {
          // Tagged with the order it was computed for, so switching
          // records can never show another order's figures.
          setDiscountPreview({ ...data.preview, orderId: selectedOrder.id });
        }
      } catch {
        // Preview is a convenience — keep the stored figures on failure.
      }
    }, 400);

    return () => {
      cancelled = true;

      clearTimeout(timer);
    };
  }, [draftItems, useDraftMembership, draftCustomer?.phone, selectedOrder]);

  /*
   * Can this save carry a membership consent?
   *
   * The record must be open AND actually point at a member — either one
   * it was already linked to, or one linked in this draft. This is the
   * same condition the toggle itself is gated on, so the save can never
   * ask the server for something it will refuse. (The server checks the
   * module is enabled; that's a store setting, not a draft concern.)
   */
  const canSubmitMembershipConsent = Boolean(
    selectedOrder &&
    canEditMembership(selectedOrder) &&
    (selectedOrder.customerId || draftCustomerId),
  );

  const saveOrderChanges = async () => {
    if (!selectedOrder || orderSaving) return;

    setOrderSaving(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/orders/${selectedOrder.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: draftItems.map((item) => ({
            ...item,
            name: String(item.name || "").trim(),
            qty: Math.max(1, Number(item.qty) || 1),
            unitPrice: Math.max(0, Number(item.unitPrice) || 0),
          })),
          customer: {
            ...draftCustomer,
            name: String(draftCustomer.name || "").trim(),
            phone: String(draftCustomer.phone || "").trim(),
          },
          scheduledAt: fromLocalValue(draftScheduledAt),
          status: draftStatus,
          paymentType: draftPaymentType,
          paymentAmount: Number(draftPaymentAmount) || 0,
          paymentStatus: draftPaymentStatus,
          paymentSource: normalizePaymentSource(draftPaymentSource),
          // Only owners/managers may assign or clear staff.
          ...(canAssignStaff ? { assignedStaffId: draftStaffId || null } : {}),
          // Only sent while the record is still open and actually linked
          // to a member — the server refuses a consent change on a
          // completed/cancelled bill or an unlinked record.
          ...(canSubmitMembershipConsent
            ? { applyMembership: useDraftMembership }
            : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to update record");
      }

      const updatedOrder = data.order;

      setOrders((prev) =>
        prev.map((order) =>
          order.id === updatedOrder?.id ? updatedOrder : order,
        ),
      );

      setSelectedOrder(updatedOrder);

      // Re-lock so the new selection becomes the single fixed choice
      // again, unless the server refused to take it.
      if (
        normalizePaymentSource(updatedOrder?.paymentSource) ===
        normalizePaymentSource(draftPaymentSource)
      ) {
        setSourceUnlocked(false);
      }

      toast.success("Record updated");
    } catch (error) {
      console.error("Order update error:", error);
      toast.error(error.message || "Failed to update record");
    } finally {
      setOrderSaving(false);
    }
  };

  /* ============================================================
     WALLET PAYMENT (staff-initiated)
  ============================================================ */

  /*
   * Load the linked customer's spendable balance whenever the open record
   * changes.
   *
   * The endpoint now always returns the stored figures and reports feature
   * state alongside them, so a lapsed wallet still shows what the customer
   * is owed. Resetting the flags on every record change matters: they
   * describe the tenant, but they arrive attached to a customer, and
   * switching to a record with no linked customer must not leave the
   * previous customer's feature state behind.
   */
  useEffect(() => {
    const customerId = selectedOrder?.customerId || null;

    setWalletBalance(null);
    setWalletAmount("");
    setMembershipAvailable(0);
    setWalletEnabled(false);
    setMembershipFeatureActive(false);

    if (!customerId) {
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch(
          `/api/business/customers/${customerId}/wallet`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        if (!res.ok) return;

        const data = await res.json();

        if (cancelled) return;

        setWalletEnabled(Boolean(data.walletEnabled));

        setMembershipFeatureActive(Boolean(data.membershipEnabled));

        setWalletBalance(data.wallet ? Number(data.wallet.balance || 0) : null);

        setMembershipAvailable(
          data.wallet ? Number(data.wallet.membershipAvailable || 0) : 0,
        );
      } catch {
        // Balance is an aid, not a blocker — the server re-checks it.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedOrder?.customerId]);

  /*
   * One action for both directions. The server caps the amount, so what is
   * confirmed here is a ceiling, not the final figure — the response says
   * what was actually moved and that is what gets shown.
   */
  const moveWallet = async ({ type, amount }) => {
    if (!selectedOrder || walletBusy) return;

    const value = Number(amount);

    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter an amount first");
      return;
    }

    const isDraw = type === "debit";

    setWalletBusy(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/orders/${selectedOrder.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          isDraw ? { walletDraw: value } : { walletReturn: value },
        ),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Wallet payment failed");
      }

      const updatedOrder = data.order;

      if (updatedOrder) {
        setOrders((prev) =>
          prev.map((order) =>
            order.id === updatedOrder.id ? updatedOrder : order,
          ),
        );

        setSelectedOrder(updatedOrder);
      }

      if (typeof data.wallet?.balanceAfter === "number") {
        setWalletBalance(data.wallet.balanceAfter);
      }

      setWalletAmount("");

      const moved = Number(data.wallet?.moved || value);

      if (data.wallet?.clamped) {
        toast.warning(
          `Applied ${inr(moved)} — less than the ${inr(value)} requested`,
        );
      } else {
        toast.success(
          isDraw
            ? `Paid ${inr(moved)} from wallet`
            : `Returned ${inr(moved)} to wallet`,
        );
      }
    } catch (error) {
      console.error("Wallet movement error:", error);
      toast.error(error.message || "Wallet payment failed");
    } finally {
      setWalletBusy(false);
    }
  };

  // ============================================================
  // OPEN RECORD FROM URL
  // ============================================================

  /*
   * `?id=` is a shareable deep link, so the record may well not be on the
   * page the current filters happen to return (different day, different
   * status, page 4 of the results). Resolve it against the loaded list
   * first, and fall back to fetching that one record directly rather than
   * leaving the user on a blank list.
   */
  useEffect(() => {
    const orderId = searchParams.get("id");

    if (!orderId) {
      return;
    }

    const fromList = orders.find(
      (order) => String(order.id) === String(orderId),
    );

    if (fromList) {
      setSelectedOrder(fromList);
      return;
    }

    // Don't refetch while the first page is still in flight — the record
    // may simply be about to arrive.
    if (loading || refreshing || orders.length === 0) {
      return;
    }

    let cancelled = false;

    const token = localStorage.getItem("indocia-token");

    fetch(`/api/business/orders/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;

        if (data?.order) {
          setSelectedOrder(data.order);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Order deep-link error:", error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams, orders, loading, refreshing]);

  // ============================================================
  // LOAD ORDERS
  // ============================================================

  const loadOrders = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const token = localStorage.getItem("indocia-token");

        const res = await fetch(`/api/business/orders?${listParams}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Unable to load records");
        }

        setOrders(data.orders || []);
        setTotal(Number(data.total || 0));
        setTotalPages(Math.max(Number(data.totalPages) || 1, 1));
        setTenantTemplate(data.tenant?.template || null);
        setTenantSlug(data.tenant?.slug || null);
        setServerAccess(data.access || null);
      } catch (error) {
        console.error("Orders loading error:", error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [listParams],
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  /*
   * A filter change can leave the user on a page number that no longer
   * exists (e.g. was on page 9, now 2 pages of results). Nudge back to the
   * last real page rather than showing an empty list.
   */
  useEffect(() => {
    if (loading) return;

    if (isCalendarView) return;

    if (page > totalPages) {
      applyFilters({ page: totalPages > 1 ? String(totalPages) : undefined });
    }
  }, [loading, isCalendarView, page, totalPages, applyFilters]);

  // ============================================================
  // CLOSE DETAILS
  // ============================================================

  /*
   * Opening and closing a record must preserve the active filters — the
   * owner expects to land back on the same day/status/page they were
   * looking at, not on a reset list.
   */
  const closeOrderDetails = () => {
    setSelectedOrder(null);
    applyFilters({ id: undefined });
  };

  // ============================================================
  // TYPE DETECTION
  // ============================================================

  /**
   * Classify a record as "order" or "booking".
   *
   * The rule itself now lives in getRecordKind() (lib/record-access.js)
   * because the API's grandfather count and this filter have to classify
   * identically — a divergence would let the server grandfather a tenant
   * on records this filter does not recognise as bookings.
   *
   * `mode` is authoritative:
   *   - "booking"     → reservation/appointment created via /api/booking
   *                     (table, spot, appointment or scheduled-delivery booking)
   *   - "appointment" → salon/spa appointment (cart checkout or manual entry)
   *   - "pickup" / "delivery" / "dine-in"
   *                   → customer order from checkout. These may carry a
   *                     scheduledAt (their pickup/delivery slot) but are still
   *                     ORDERS, so they must appear in the Orders list and NOT
   *                     pollute Bookings / the calendar.
   * Records without a known mode fall back to scheduledAt presence.
   */
  const getRecordType = (order) => getRecordKind(order);

  // ============================================================
  // COUNTS
  // ============================================================

  /*
   * Only the server knows the true result count now that the list is
   * filtered and paginated — deriving per-type counts from the loaded page
   * would report "Orders 25" for a page of 25. The type buttons therefore
   * show the filtered `total` rather than a per-type tally.
   */
  const isSalon = isServiceTemplate(tenantTemplate);
  const recordCaps = getRecordCapabilities(tenantTemplate);

  /*
   * What the page is allowed to show. The server already resolved this
   * (template capability + `bookings` activation + grandfather count), so
   * consume its verdict rather than re-deriving it from the loaded page,
   * which would call a grandfathered tenant "locked" whenever their
   * bookings fell outside the current filter.
   */
  const access = serverAccess ?? getRecordAccess({ template: tenantTemplate });

  const orderLabel = isSalon ? "Service Orders" : "Orders";
  const bookingLabel = isSalon ? "Appointments" : "Bookings";

  /*
   * The booking segments route to the upgrade card while locked.
   *
   * Covers "calendar" as well as "booking" because `?type=calendar` is a
   * shareable URL: a link to the calendar must not render an empty grid
   * for a tenant who cannot take bookings. The Calendar segment itself is
   * hidden while locked (see RecordTypeTabs), so this only fires for a
   * hand-written or stale URL.
   */
  const isBookingsLocked =
    access.bookingLocked &&
    (typeFilter === "booking" || typeFilter === "calendar");

  /*
   * Land the owner on the segment that has content.
   *
   * A locked tenant defaults to Orders, never Bookings: their orders are
   * fully available and the booking segment would open on an upsell,
   * which reads as an error state on arrival. Appointment-only businesses
   * have no orders to fall back to, so they still default to bookings —
   * and for those the lock is the whole page, so the upsell is honest.
   */
  useEffect(() => {
    if (!tenantTemplate) return;

    if (typeFilter !== "all") return;

    if (!access.hasOrders && access.supportsBookings) {
      setTypeFilter("booking");
    } else if (
      !access.supportsBookings ||
      !access.bookingAvailable ||
      access.hasOrders
    ) {
      setTypeFilter("order");
    }
  }, [
    tenantTemplate,
    typeFilter,
    access.hasOrders,
    access.supportsBookings,
    access.bookingAvailable,
    setTypeFilter,
  ]);

  // ============================================================
  // CREATE NEW ORDER / APPOINTMENT
  // ============================================================

  const openCreateDialog = () => {
    setCreateForm({
      customer: { name: "", phone: "", address: "" },
      mode: recordCaps.isService ? "appointment" : "pickup",
      scheduledAt: "",
      notes: "",
      items: [],
    });

    setCreateCustomerId(null);
    setCreateCustomerMembership(null);
    setUseCreateMembership(false);
    setCreateStaffId("");
    setCreateAvailability(null);
    setCustomerQuery("");
    setCustomerResults([]);

    setCreateOpen(true);
  };

  /**
   * Handle a customer selected from the directory picker — either on
   * the create form or the detail view. Fills the name/phone fields
   * and keeps the linked customer id so the record is stored against
   * the directory entry.
   */
  const applyCustomerPick = (customer) => {
    if (!customer) return;

    if (customerPickerFor === "create") {
      setCreateForm((prev) => ({
        ...prev,
        customer: {
          name: customer.name || "",
          phone: customer.phone || "",
          address: "",
        },
      }));
      setCreateCustomerId(customer.id);
      setUseCreateMembership(false);

      /*
       * Load the linked customer's active membership so the POS counter
       * can offer the "Apply membership discount" toggle.
       */
      const token = localStorage.getItem("indocia-token");

      fetch(
        `/api/business/membership?customerId=${encodeURIComponent(customer.id)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          setCreateCustomerMembership(data?.membership || null);
        })
        .catch(() => setCreateCustomerMembership(null));
    } else {
      setDraftCustomer((prev) => ({
        ...prev,
        name: customer.name || "",
        phone: customer.phone || "",
        address: "",
      }));
      setDraftCustomerId(customer.id);
      setDraftAvailability(null);
      // A newly linked customer must not inherit the previous record's
      // consent — the discount belongs to the member, not the order.
      setUseDraftMembership(false);
    }

    setCustomerPickerOpen(false);
    setCustomerQuery("");
    setCustomerResults([]);
  };

  const updateCreateItem = (index, key, value) => {
    setCreateForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === index ? { ...item, [key]: value } : item,
      ),
    }));
  };

  const removeCreateItem = (index) => {
    setCreateForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const addCreateItemFromCatalog = (product) => {
    setCreateForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          name: product.name,
          unitPrice: Number(product.discountPrice ?? product.price) || 0,
          qty: 1,
          catalogId: product.id,
        },
      ],
    }));
  };

  const submitCreateOrder = async () => {
    if (creating) return;

    const customerName = String(createForm.customer.name || "").trim();

    if (!customerName) {
      toast.error("Customer name is required");
      return;
    }

    const bookingModes = ["booking", "appointment", "reservation"];

    if (bookingModes.includes(createForm.mode) && !createForm.scheduledAt) {
      toast.error("Schedule time is required for bookings");
      return;
    }

    try {
      setCreating(true);

      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customer: {
            name: customerName,
            phone: String(createForm.customer.phone || "").trim(),
            address: String(createForm.customer.address || "").trim(),
          },
          ...(createCustomerId ? { customerId: createCustomerId } : {}),
          ...(createCustomerId ? { applyMembership: useCreateMembership } : {}),
          mode: createForm.mode || "pickup",
          scheduledAt: fromLocalValue(createForm.scheduledAt),
          notes: createForm.notes,
          items: createForm.items.map((item) => ({
            ...item,
            name: String(item.name || "").trim(),
            qty: Math.max(1, Number(item.qty) || 1),
            unitPrice: Math.max(0, Number(item.unitPrice) || 0),
          })),
          ...(canAssignStaff && createStaffId
            ? { assignedStaffId: createStaffId }
            : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create record");
      }

      setCreateOpen(false);
      toast.success(
        createForm.mode === "booking"
          ? "Booking created"
          : recordCaps.isService
            ? "Appointment created"
            : "Order created",
      );

      /*
       * Open the new record straight from the create response. The list
       * itself is refetched by the filter-driven effect; the old code
       * re-fetched the *unfiltered* list here, which would both discard
       * the active filters and miss a record the current date/status
       * window excludes.
       */
      if (data.order) {
        openOrder(data.order);
      }

      await loadOrders(false);
    } catch (error) {
      console.error("Create order error:", error);
      toast.error(error.message || "Failed to create record");
    } finally {
      setCreating(false);
    }
  };

  // ============================================================
  // TYPE LABEL
  // ============================================================

  const getTypeLabel = (order) => {
    return getRecordType(order) === "booking"
      ? isSalon
        ? "Appointment"
        : "Booking"
      : "Order";
  };

  // ============================================================
  // ITEM TOTAL
  // ============================================================

  const getItemTotal = (item) => {
    const qty = Number(item?.qty || 1);
    const unitPrice = Number(item?.unitPrice || 0);

    const addonsTotal = Array.isArray(item?.addons)
      ? item.addons.reduce((sum, addon) => sum + Number(addon?.price || 0), 0)
      : 0;

    return (unitPrice + addonsTotal) * qty;
  };

  // ============================================================
  // FILTERED RECORDS
  // ============================================================

  /*
   * Date, status and search are applied by the API, so the only narrowing
   * left to do here is the record-type split — which is a purely local
   * classification and needs no round trip.
   */
  const filteredOrders = useMemo(() => {
    if (typeFilter === "all" || typeFilter === "calendar") {
      return orders;
    }

    return orders.filter((order) => getRecordType(order) === typeFilter);
  }, [orders, typeFilter]);

  // ============================================================
  // CALENDAR RECORDS
  // ============================================================

  const bookingRecords = useMemo(() => {
    return orders
      .filter(
        (order) => getRecordType(order) === "booking" && order?.scheduledAt,
      )
      .sort(
        (a, b) =>
          new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
      );
  }, [orders]);

  const calendarRecords = useMemo(() => {
    const grouped = {};

    bookingRecords.forEach((record) => {
      const key = getLocalDateKey(record.scheduledAt);

      if (!key) return;

      if (!grouped[key]) {
        grouped[key] = [];
      }

      grouped[key].push(record);
    });

    return grouped;
  }, [bookingRecords]);

  // ============================================================
  // CALENDAR DAYS
  // ============================================================

  const calendarDays = useMemo(() => {
    const days = [];

    const firstDay = getFirstDayOfMonth(calendarMonth);
    const totalDays = getDaysInMonth(calendarMonth);

    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    for (let day = 1; day <= totalDays; day++) {
      days.push(
        new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day),
      );
    }

    return days;
  }, [calendarMonth]);

  // ============================================================
  // SELECTED DAY RECORDS
  // ============================================================

  const selectedDayRecords = useMemo(() => {
    return calendarRecords[selectedCalendarDate] || [];
  }, [calendarRecords, selectedCalendarDate]);

  const selectedDayOverlapRecords = useMemo(() => {
    return selectedDayRecords.filter(
      (record) => getOverlapCount(record, selectedDayRecords) > 0,
    );
  }, [selectedDayRecords]);

  // ============================================================
  // NAVIGATE MONTH
  // ============================================================

  const goToPreviousMonth = () => {
    setCalendarMonth(
      (current) => new Date(current.getFullYear(), current.getMonth() - 1, 1),
    );
  };

  const goToNextMonth = () => {
    setCalendarMonth(
      (current) => new Date(current.getFullYear(), current.getMonth() + 1, 1),
    );
  };

  const goToToday = () => {
    const today = new Date();

    setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));

    setSelectedCalendarDate(getDateKey(today));
  };

  // ============================================================
  // OPEN RECORD
  // ============================================================

  const openOrder = (order) => {
    setSelectedOrder(order);

    // Merge rather than replace, so the filters survive the round trip.
    applyFilters({ id: order.id });
  };

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="space-y-2">
        <div className="flex h-8 items-center gap-2">
          <h1 className="truncate text-lg font-bold tracking-tight">
            {isSalon ? "Appointments" : "Orders"}
          </h1>

          <Badge variant="secondary" className="shrink-0 text-[10px]">
            …
          </Badge>
        </div>

        <Card className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </Card>
      </div>
    );
  }

  // ============================================================
  // DETAIL VIEW
  // ============================================================

  if (selectedOrder) {
    const o = selectedOrder;
    const type = getRecordType(o);

    // Public, customer-openable invoice link for this order.
    const invoiceShareUrl = buildInvoiceShareUrl(tenantSlug, o.invoiceId);

    const draftSubtotal =
      draftItems.length > 0
        ? draftItems.reduce(
            (sum, item) =>
              sum + (Number(item.unitPrice) || 0) * (Number(item.qty) || 1),
            0,
          )
        : Number(o.subtotal || 0);

    const showDeliveryFee = supportsDelivery(tenantTemplate);
    const draftTotal =
      draftSubtotal + (showDeliveryFee ? Number(o.deliveryFee || 0) : 0);

    // Ignore a preview that belongs to a different record.
    const activePreview =
      discountPreview?.orderId === o.id ? discountPreview : null;

    const membershipDiscount =
      activePreview?.membershipDiscount ?? Number(o.membershipDiscount || 0);

    const pointsDiscount = Number(o.discount || 0);

    /*
     * The membership toggle is the counter's opt-in control, made
     * available on an open record. It needs a linked member, and it is
     * locked once the bill is settled or reversed.
     */
    const membershipEditable =
      canEditMembership(o) &&
      Boolean(draftCustomerId) &&
      Boolean(draftCustomerMembership);

    /*
     * The estimate beside the checkbox: the server preview when one is
     * in flight (scope-aware and balance-capped), otherwise the same
     * rough arithmetic the create form shows.
     */
    const draftMembershipEstimate =
      activePreview?.membershipDiscount ??
      (useDraftMembership && draftCustomerMembership
        ? Math.min(
            Math.round(
              (Number(draftCustomerMembership.discountPercent || 0) / 100) *
                draftSubtotal,
            ),
            Number(draftCustomerMembership.remaining || 0),
          )
        : 0);

    /*
     * The membership discount and the membership wallet are SEPARATE,
     * and neither is a reduction of the other:
     *
     *   membershipDiscount    benefit granted on the bill (a discount)
     *   membershipWalletPaid  credit drawn to PAY that bill (a payment)
     *
     * The credit is drawn when the order is completed and covers the
     * post-discount payable, not the discount — so on a ₹1000 bill with
     * a ₹200 discount the member's wallet is charged ₹800.
     *
     * walletApplied is the running total of both pots, which is what the
     * bill reduces against. membershipWalletPaid is the membership slice
     * of it, kept so a refund can return the credit to the membership
     * rather than to the general wallet.
     */
    const membershipWalletPaid = Math.max(
      0,
      Number(o.membershipWalletPaid || 0),
    );

    const walletPaid = Math.max(0, Number(o.walletApplied || 0));

    const generalWalletPaid = Math.max(0, walletPaid - membershipWalletPaid);

    const membershipItems =
      activePreview?.membershipItems ?? o.membershipItems ?? [];

    /*
     * Bill after the discount — the amount the member's credit is
     * applied to.
     *
     *   subtotal         ₹1000
     *   membership       -₹200
     *   final payable      ₹800
     */
    const finalBill =
      activePreview?.total ?? Math.max(0, draftTotal - membershipDiscount);

    /*
     * Amount to be paid = final payable − wallet already applied.
     */
    const amountDue = Math.max(0, finalBill - walletPaid);

    /*
     * Only relevant when a stored wallet deduction exceeds the current
     * bill — e.g. an order completed against a larger bill, then edited.
     */
    const walletOverpaid = Math.max(0, walletPaid - finalBill);

    const hasFinalDiscount = membershipDiscount > 0;

    /* --------------------------------------------------------
       PAYMENT SOURCE

       One pot settles the record. Each option is disabled until
       the record is unlocked, and unavailable sources say why
       rather than just greying out.

       `paymentSource` is what the record is actually saved with, and
       is what every money figure below is derived from — the server
       validates against the stored value, so a not-yet-saved pick
       must not be allowed to look spendable. `chosenSource` is the
       pick being edited; it stays on screen after the picker is
       collapsed, so a selection never looks reverted on Done.
    -------------------------------------------------------- */

    const paymentSource = normalizePaymentSource(o.paymentSource);

    const sourceLocked = !sourceUnlocked;

    /*
     * Follows the draft whether or not the picker is open. Collapsing the
     * picker is meant to hide the radios, not the choice — re-locking used
     * to snap this back to the stored source, so a fresh pick reverted the
     * moment you pressed Done and read as though it had been discarded.
     *
     * A save the server refuses leaves the picker open anyway (the re-lock
     * is conditional on the stored value having taken the pick), so the
     * rejection is still visible on screen.
     */
    const chosenSource = normalizePaymentSource(draftPaymentSource);

    /*
     * The membership pot only exists when the record actually carries a
     * membership discount — that is the exact condition under which the
     * completion draw runs, so this cannot offer a pot that would draw
     * nothing.
     */
    /*
     * Membership credit is available from EITHER source: a discount the
     * record already carries (the normal case, feature on), or live credit
     * the customer holds (the grace period, feature off). The server's
     * completion draw only fires on a carried discount, so the second case
     * moves money without recording plan usage — a known consequence of
     * settling credit without re-pricing the bill.
     */
    const membershipSpendable = Math.max(0, Number(membershipAvailable || 0));

    const hasWalletBalance = Math.max(0, Number(walletBalance || 0)) > 0;

    const canUseMembership = membershipFeatureActive
      ? hasFinalDiscount
      : membershipSpendable > 0;

    /*
     * Same shape for the wallet: feature on, or a balance there to take.
     * Debits are permitted in the grace case by moveOrderWallet; credits
     * stay gated, which is why the feature flag is still consulted when
     * deciding whether a RETURN is offered.
     */
    const canUseWallet = Boolean(selectedOrder.customerId)
      ? walletEnabled || hasWalletBalance
      : false;

    const membershipWillDraw = Math.min(
      finalBill,
      Math.max(0, membershipAvailable),
    );

    /*
     * The membership draw is reserved up front, so the wallet figure
     * shown here is what is genuinely spendable without competing with
     * credit that is still going to be applied at completion.
     */
    const reservedForMembership =
      paymentSource === "membership" ? membershipWillDraw : 0;

    const walletSpendable = Math.max(
      0,
      finalBill - walletPaid - reservedForMembership,
    );

    /*
     * Unavailability has to be explained accurately, and the two causes
     * need different words. With the Membership feature off and no credit
     * to fall back on, the old single string blamed the customer ("Not a
     * member on this record") for a feature the tenant never bought.
     */
    const membershipBlockedReason = !membershipFeatureActive
      ? "Membership is not enabled for your plan"
      : "Not a member on this record";

    /*
     * Spendable from a lapsed feature. Deliberately a neutral note, not
     * an error: the money is real and staff are allowed to settle it, so
     * this must not read as a frozen pot.
     */
    const lapsedMembershipNote =
      !membershipFeatureActive && canUseMembership
        ? "Membership feature is off — settling from credit the customer already paid for"
        : null;

    const sourceOptions = [
      {
        value: "membership",
        label: "Membership wallet",
        available: canUseMembership,
        blockedReason: canUseMembership ? null : membershipBlockedReason,
        note: lapsedMembershipNote,
        detail: canUseMembership
          ? `${inr(membershipAvailable)} credit available — applied when this record is completed`
          : null,
      },
      {
        value: "wallet",
        label: "Customer wallet",
        available: canUseWallet,
        blockedReason: canUseWallet
          ? null
          : selectedOrder.customerId
            ? walletEnabled
              ? "Nothing left to take from this wallet"
              : "Wallet is not enabled for your plan"
            : "Link a customer to this record first",
        note:
          !walletEnabled && canUseWallet
            ? "Wallet feature is off — spending balance the customer already paid for"
            : null,
        detail: canUseWallet
          ? `${inr(walletBalance ?? 0)} available${
              reservedForMembership > 0
                ? ` · ${inr(reservedForMembership)} reserved for membership credit`
                : ""
            }`
          : null,
      },
      {
        value: "external",
        label: "Cash / UPI / Card",
        available: true,
        blockedReason: null,
        detail:
          amountDue > 0
            ? `${inr(amountDue)} to collect`
            : "Nothing left to collect outside the platform",
      },
    ];

    return (
      <div className="space-y-2">
        {/* ==============================================================
            STICKY COMPACT HEADER
            Back / identity / status on the left, invoice + save on the
            right, so the primary action never scrolls out of reach.
        ================================================================= */}

        <div className="sticky top-0 z-30 flex h-12 items-center gap-2 rounded-lg border bg-background/95 px-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={closeOrderDetails}
            aria-label="Back to list"
            className="h-8 w-8 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              #{String(o.id).slice(0, 8).toUpperCase()}
            </span>

            <span className="hidden truncate text-sm font-semibold sm:inline">
              {getTypeLabel(o)}
            </span>

            <OrderStatusBadge
              status={draftStatus || o.status}
              className="shrink-0 px-1.5 py-0 text-[10px]"
            />
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {/*
              An invoice is raised automatically the moment an order is
              completed, and cancelled if the order is later cancelled. The
              link goes to the public share view, so it also works if the
              customer is the one who needs to open it.
            */}
            {o.invoiceId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.open(invoiceShareUrl, "_blank")}
                className="h-8 shrink-0 px-2 text-xs"
              >
                <Receipt className="h-3.5 w-3.5" />

                <span className="hidden sm:inline">
                  {o.invoiceStatus === "cancelled"
                    ? "Cancelled invoice"
                    : "Invoice"}
                </span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={saveOrderChanges}
              disabled={orderSaving}
              className="h-8 shrink-0 bg-gradient-to-r from-orange-500 to-rose-500 px-2.5 text-xs"
            >
              {orderSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}

              <span className="hidden sm:inline">
                {orderSaving
                  ? "Saving..."
                  : type === "booking"
                    ? "Save booking"
                    : "Save changes"}
              </span>
            </Button>
          </div>
        </div>

        <div className="grid gap-2 lg:grid-cols-[minmax(0,1.68fr)_minmax(296px,1fr)] lg:items-start lg:gap-3">
          {/* ============================================================
              LEFT — the record itself
          ============================================================= */}

          <div className="space-y-2">
            {/* BOOKING QUICK GLANCE — one dense strip, not a hero card */}

            {type === "booking" && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-primary/20 bg-primary/[0.05] px-3 py-1.5 text-xs">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-primary" />

                <span className="text-sm font-semibold">
                  {o.scheduledAt
                    ? formatCalendarDate(o.scheduledAt)
                    : "Date not set"}
                </span>

                {o.scheduledAt && (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatTime(o.scheduledAt)}
                    <span>to {formatTime(getScheduledEnd(o))}</span>
                    <span>· {getDurationMinutes(o)} min</span>
                  </span>
                )}

                <span className="ml-auto inline-flex items-center gap-1 text-muted-foreground">
                  <UserCheck className="h-3 w-3" />
                  {draftStaffId && staffNameById(draftStaffId)
                    ? staffNameById(draftStaffId)
                    : "Unassigned"}
                </span>
              </div>
            )}

            {/* CUSTOMER */}

            <Card className="p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <User className="h-3.5 w-3.5" />
                  Customer
                </h2>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCustomerPickerFor("edit");
                      setCustomerPickerOpen(true);
                    }}
                    className="h-7 px-2 text-xs"
                  >
                    <User className="mr-1 h-3 w-3" />
                    {draftCustomerId ? "Change link" : "Link existing"}
                  </Button>

                  <Badge
                    variant="outline"
                    className="px-1.5 py-0 text-[10px]"
                  >
                    {getTypeLabel(o)}
                  </Badge>
                </div>
              </div>

              {draftCustomerId && (
                <div className="mb-2 flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-2 py-1.5 text-[11px]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />

                  <span className="min-w-0 flex-1 truncate">
                    Linked to a customer directory record
                    {draftCustomer.name ? (
                      <>
                        {" "}
                        —{" "}
                        <span className="font-medium">
                          {draftCustomer.name}
                        </span>
                      </>
                    ) : null}
                  </span>

                  <button
                    type="button"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      setDraftCustomerId(null);
                      setUseDraftMembership(false);
                    }}
                    aria-label="Unlink customer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* MEMBERSHIP CONSENT — same opt-in control as the counter */}

              {membershipEditable && (
                <div className="mb-2 rounded-md border bg-neutral-50 px-2 py-1.5 dark:bg-neutral-900/40">
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={useDraftMembership}
                        onChange={(e) => setUseDraftMembership(e.target.checked)}
                        className="h-3.5 w-3.5 accent-green-600"
                      />
                      Apply membership discount
                    </span>

                    <span className="font-bold text-green-700">
                      −{inr(draftMembershipEstimate)}
                    </span>
                  </label>

                  <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                    {draftCustomerMembership.planName || "Membership"} ·{" "}
                    {inr(draftCustomerMembership.remaining)} balance left · the
                    discount is deducted when the record is completed.
                  </p>
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-[11px] text-muted-foreground">
                    Name
                  </div>

                  <Input
                    value={draftCustomer.name || ""}
                    onChange={(e) =>
                      setDraftCustomer((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="Customer name"
                    className="h-8 text-xs"
                  />
                </div>

                <div>
                  <div className="mb-1 text-[11px] text-muted-foreground">
                    Phone
                  </div>

                  <Input
                    value={draftCustomer.phone || ""}
                    onChange={(e) =>
                      setDraftCustomer((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }))
                    }
                    placeholder="Mobile number"
                    className="h-8 text-xs"
                  />
                </div>

                {type === "booking" && (
                  <div className="sm:col-span-2">
                    <div className="mb-1 text-[11px] text-muted-foreground">
                      Booking address / location
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />

                      <Input
                        value={draftCustomer.address || ""}
                        onChange={(e) =>
                          setDraftCustomer((prev) => ({
                            ...prev,
                            address: e.target.value,
                          }))
                        }
                        placeholder="Address or booking location"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                )}

                {type === "booking" &&
                  draftCustomer.tableNumber !== undefined && (
                    <div>
                      <div className="mb-1 text-[11px] text-muted-foreground">
                        Table / spot
                      </div>

                      <Input
                        value={draftCustomer.tableNumber || ""}
                        onChange={(e) =>
                          setDraftCustomer((prev) => ({
                            ...prev,
                            tableNumber: e.target.value,
                          }))
                        }
                        placeholder="Optional"
                        className="h-8 text-xs"
                      />
                    </div>
                  )}
              </div>
            </Card>

            {/* INFORMATION + SCHEDULE + STAFF */}

            <Card className="p-3">
              <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {type === "booking" ? (
                  <CalendarDays className="h-3.5 w-3.5" />
                ) : (
                  <ShoppingBag className="h-3.5 w-3.5" />
                )}

                {type === "booking"
                  ? isSalon
                    ? "Appointment information"
                    : "Booking information"
                  : "Order information"}
              </h2>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-muted-foreground">
                    {type === "booking" ? "Booking ID" : "Order ID"}
                  </div>

                  <div className="break-all text-sm font-medium">
                    {String(o.id).toUpperCase()}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground">
                    Status
                  </div>

                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value)}
                    className="mt-0.5 h-8 w-full rounded-md border bg-background px-2 py-1 text-xs capitalize outline-none focus:ring-2 focus:ring-ring"
                  >
                    {ALLOWED_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground">Type</div>

                  <div className="text-sm font-medium">{getTypeLabel(o)}</div>
                </div>

                {o.mode && (
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      Mode
                    </div>

                    <div className="text-sm font-medium capitalize">
                      {o.mode.replace(/_/g, " ")}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-[11px] text-muted-foreground">
                    Created
                  </div>

                  <div className="text-sm font-medium">
                    {o.createdAt ? formatDateTime(o.createdAt) : "Not available"}
                  </div>
                </div>

                {o.invoiceId && (
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground">
                      Invoice
                    </div>

                    <div className="truncate text-sm font-medium">
                      {o.invoiceNumber || "Invoice"}{" "}
                      {o.invoiceStatus === "cancelled" && (
                        <span className="text-[10px] font-normal text-destructive">
                          cancelled
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {o.scheduledAt && (
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      Scheduled
                    </div>

                    <input
                      type="datetime-local"
                      value={draftScheduledAt}
                      onChange={(e) => setDraftScheduledAt(e.target.value)}
                      className="mt-0.5 h-8 w-full rounded-md border bg-background px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                )}

                {o.scheduledAt && (
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      Duration
                    </div>

                    <div className="text-sm font-medium">
                      {getDurationMinutes(o)} minutes
                    </div>
                  </div>
                )}

                {o.scheduledAt && (
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      Ends
                    </div>

                    <div className="text-sm font-medium">
                      {formatTime(getScheduledEnd(o))}
                    </div>
                  </div>
                )}

                {o.occasion && (
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      Occasion
                    </div>

                    <div className="text-sm font-medium">{o.occasion}</div>
                  </div>
                )}

                {/* ASSIGNED STAFF (bookings / appointments) */}

                {type === "booking" && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <div className="text-[11px] text-muted-foreground">
                      Assigned staff
                    </div>

                    {canAssignStaff ? (
                      <>
                        {staffList.length > 0 ? (
                          <select
                            value={draftStaffId}
                            onChange={(e) =>
                              setDraftStaffId(e.target.value)
                            }
                            className="mt-0.5 h-8 w-full rounded-md border bg-background px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-ring sm:max-w-xs"
                          >
                            <option value="">Unassigned</option>

                            {staffList.map((member) => (
                              <option key={member.id} value={member.id}>
                                {member.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            No active staff members on this team yet.
                          </p>
                        )}

                        <div className="mt-1.5">
                          <AvailabilityWarning
                            availability={draftAvailability}
                            checking={availabilityChecking}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="mt-0.5 space-y-0.5 text-xs">
                        <div className="font-medium">
                          {draftStaffId && staffNameById(draftStaffId)
                            ? staffNameById(draftStaffId)
                            : "Unassigned"}
                        </div>

                        {draftStaffId && (
                          <div className="text-muted-foreground">
                            Only the owner or a manager can change staff
                            assignment.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>

            {/* OVERLAP WARNING */}

            {type === "booking" &&
              o.scheduledAt &&
              getOverlapCount(
                o,
                bookingRecords.filter((record) =>
                  sameDay(record.scheduledAt, o.scheduledAt),
                ),
              ) > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50/80 px-3 py-2 text-xs dark:border-orange-900 dark:bg-orange-950/30">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />

                  <div className="text-orange-900 dark:text-orange-200">
                    <span className="font-semibold">
                      Overlapping {isSalon ? "appointments" : "bookings"}
                    </span>
                    <span className="block text-orange-800/90 dark:text-orange-300/90">
                      This {isSalon ? "appointment" : "booking"} overlaps with
                      another scheduled record on the same date.
                    </span>
                  </div>
                </div>
              )}

            {/* ITEMS */}

            <Card className="p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {type === "booking"
                    ? isSalon
                      ? "Services"
                      : "Items"
                    : "Order items"}
                </h2>

                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {draftItems.length}{" "}
                  {draftItems.length === 1 ? "line" : "lines"} ·{" "}
                  {inr(draftSubtotal)}
                </span>
              </div>

              <div className="space-y-1">
                {draftItems.length > 0 ? (
                  draftItems.map((item, index) => (
                    <div key={index} className="rounded-md border p-1.5">
                      <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_56px_88px_auto_28px] sm:items-center">
                        <div className="min-w-0">
                          <Input
                            value={item.name || ""}
                            onChange={(e) =>
                              updateDraftItem(index, "name", e.target.value)
                            }
                            placeholder="Item / service name"
                            className="h-8 text-xs font-medium"
                          />

                          {(item.variantLabel || item.eggChoice) && (
                            <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
                              {[
                                item.variantLabel,
                                item.eggChoice
                                  ? `Egg choice: ${item.eggChoice}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 sm:block">
                          <div className="mb-1 hidden text-[10px] text-muted-foreground sm:block">
                            Qty
                          </div>

                          <Input
                            type="number"
                            min={1}
                            value={item.qty || 1}
                            onChange={(e) =>
                              updateDraftItem(
                                index,
                                "qty",
                                Number(e.target.value) || 1,
                              )
                            }
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="flex items-center gap-1 sm:block">
                          <div className="mb-1 hidden text-[10px] text-muted-foreground sm:block">
                            Price (₹)
                          </div>

                          <Input
                            type="number"
                            min={0}
                            value={item.unitPrice ?? 0}
                            onChange={(e) =>
                              updateDraftItem(
                                index,
                                "unitPrice",
                                Number(e.target.value) || 0,
                              )
                            }
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="whitespace-nowrap text-right text-sm font-semibold tabular-nums">
                          {inr(
                            (Number(item.unitPrice) || 0) *
                              (Number(item.qty) || 1),
                          )}
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeDraftItem(index)}
                          aria-label="Remove item"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {Array.isArray(item.addons) && item.addons.length > 0 && (
                        <div className="mt-1.5 space-y-0.5 border-t pt-1.5">
                          {item.addons.map((addon, addonIndex) => (
                            <div
                              key={addonIndex}
                              className="flex justify-between text-[11px] text-muted-foreground"
                            >
                              <span className="truncate">
                                {addon.name}
                              </span>
                              <span className="tabular-nums">
                                {inr(addon.price)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-muted-foreground">
                    No items found.
                  </div>
                )}
              </div>

              <div className="mt-2 border-t pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPickerTarget("edit");
                    setPickerOpen(true);
                  }}
                  className="h-7 px-2 text-xs"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add {isSalon ? "service" : "product"}
                </Button>
              </div>
            </Card>

            {/* CAKE MESSAGE + NOTES */}

            {(o.cakeMessage || o.notes) && (
              <Card className="p-3">
                <div className="space-y-2">
                  {o.cakeMessage && (
                    <div>
                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        ✦ Cake message
                      </div>

                      <div className="whitespace-pre-line rounded-md bg-muted px-2 py-1.5 text-xs">
                        {o.cakeMessage}
                      </div>
                    </div>
                  )}

                  {o.notes && (
                    <div>
                      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        ☰ Notes
                      </div>

                      <div className="whitespace-pre-line rounded-md bg-muted px-2 py-1.5 text-xs">
                        {o.notes}
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* HISTORY / ACTIVITY TIMELINE */}

            <Card className="p-3">
              <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <History className="h-3.5 w-3.5" />
                Activity history
              </h2>

              {historyLoading ? (
                <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading history…
                </div>
              ) : historyEvents.length === 0 ? (
                <p className="py-3 text-xs text-muted-foreground">
                  No activity recorded for this record yet.
                </p>
              ) : (
                <ol className="relative ml-2 space-y-2 border-l border-border pl-4">
                  {historyEvents.map((event) => (
                    <li key={event.id} className="relative">
                      <span
                        className={[
                          "absolute -left-[22px] top-1 h-2 w-2 rounded-full ring-4 ring-background",
                          event.eventType === "created"
                            ? "bg-primary"
                            : event.eventType === "status_changed"
                              ? "bg-emerald-500"
                              : event.eventType === "payment_changed"
                                ? "bg-amber-400"
                                : "bg-muted-foreground/50",
                        ].join(" ")}
                      />

                      <div className="text-xs font-medium">{event.summary}</div>

                      <div className="text-[10px] text-muted-foreground">
                        {event.changedByName || "System"}
                        {event.changedByName ? " · " : " · "}
                        {event.createdAt ? formatDateTime(event.createdAt) : ""}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          {/* ============================================================
              RIGHT — money. Sticky, because the payable figure and the
              actions that change it should stay put while the record above
              is being edited.
          ============================================================= */}

          <div className="space-y-2 lg:sticky lg:top-14">
            <Card className="p-3">
              <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <CreditCard className="h-3.5 w-3.5" />
                Payment summary
              </h2>

              <div className="space-y-1.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{inr(draftSubtotal)}</span>
                </div>

                {showDeliveryFee && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Delivery fee</span>
                    <span className="tabular-nums">
                      {inr(o.deliveryFee)}
                    </span>
                  </div>
                )}

                {/* A benefit granted on the bill. */}
                {membershipDiscount > 0 && (
                  <div className="flex items-start justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                    <span className="min-w-0">
                      Membership discount
                      {membershipItems.length > 0 && (
                        <span className="block text-[10px] font-normal leading-snug text-muted-foreground">
                          {membershipItems.length} eligible item
                          {membershipItems.length !== 1 ? "s" : ""}:{" "}
                          {membershipItems
                            .map(
                              (mi) =>
                                `${mi.name || "Item"}${
                                  Number(mi.qty) > 1 ? ` ×${mi.qty}` : ""
                                }`,
                            )
                            .join(", ")}
                        </span>
                      )}
                    </span>

                    <span className="shrink-0 tabular-nums">
                      −{inr(membershipDiscount)}
                    </span>
                  </div>
                )}

                {o.membershipApplied === false && membershipDiscount <= 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      Membership not applied
                    </span>
                    <span>—</span>
                  </div>
                )}

                {/*
                  The record's "other discount" is points already redeemed.
                  It is listed here as a granted benefit and deliberately
                  labelled, because the stored payable below is computed
                  from subtotal + delivery − membership only — the same
                  arithmetic the server persists. This line is display, and
                  changes nothing about that calculation.
                */}
                {pointsDiscount > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      Points redeemed
                      <span className="block text-[10px] leading-snug">
                        already applied, not part of the payable below
                      </span>
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {inr(pointsDiscount)}
                    </span>
                  </div>
                )}

                {/* Credit actually drawn — a payment, not a discount. */}
                {membershipWalletPaid > 0 && (
                  <div className="flex items-start justify-between gap-2 text-sky-700 dark:text-sky-300">
                    <span className="min-w-0">
                      Paid from membership wallet
                      <span className="block text-[10px] font-normal leading-snug text-muted-foreground">
                        Credit drawn to settle this bill — separate from the
                        discount above.
                      </span>
                    </span>

                    <span className="shrink-0 tabular-nums">
                      −{inr(membershipWalletPaid)}
                    </span>
                  </div>
                )}

                {generalWalletPaid > 0 && (
                  <div className="flex items-center justify-between gap-2 text-sky-700 dark:text-sky-300">
                    <span>Paid from wallet</span>
                    <span className="tabular-nums">
                      −{inr(generalWalletPaid)}
                    </span>
                  </div>
                )}

                <div className="mt-1 space-y-1 border-t pt-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                    <span>Final amount payable</span>
                    <span className="tabular-nums">{inr(finalBill)}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-md bg-muted/70 px-2 py-1 text-sm font-bold">
                    <span>Amount to be paid</span>
                    <span className="tabular-nums">{inr(amountDue)}</span>
                  </div>
                </div>

                {activePreview && (
                  <p className="text-[11px] text-muted-foreground">
                    Discount recalculated — save to apply.
                  </p>
                )}

                {/*
                  The credit is only drawn when the order completes, so a
                  member with a live discount on a still-open order has
                  nothing paid from the wallet yet.
                */}
                {membershipDiscount > 0 &&
                  membershipWalletPaid <= 0 &&
                  o.status !== "completed" &&
                  o.status !== "cancelled" && (
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      Membership credit is applied when this order is
                      completed — up to {inr(finalBill)}, or whatever the
                      member has left.
                    </p>
                  )}

                {walletOverpaid > 0 && (
                  <p className="text-[11px] leading-snug text-amber-700">
                    {inr(walletPaid)} was deducted from the wallet against a
                    bill of {inr(finalBill)}. The excess {inr(walletOverpaid)}{" "}
                    has not been returned.
                  </p>
                )}
              </div>
            </Card>

            {/* PAYMENT DETAILS (editable) */}

            <Card className="p-3">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Record payment
              </h2>

              {/*
                Label-left rows rather than a three-column grid: the payment
                rail is ~300px, so a 3-up grid squeezed "Payment status" into
                a ~90px select. Same setters, same options, full width.
              */}
              <div className="space-y-1">
                {/*
                  Method and amount only mean something for the external pot.
                  A wallet or membership draw is not typed and not typed-in —
                  it is computed from the balance — so asking for them there
                  invites a number that the server will never use. They are
                  hidden, not cleared: the drafts stay loaded and go back up
                  with the save if the pot moves back to external.
                */}
                {chosenSource === "external" && (
                  <>
                    <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Type
                      </span>

                      <select
                        value={draftPaymentType}
                        onChange={(e) => setDraftPaymentType(e.target.value)}
                        className="h-8 w-full rounded-md border bg-background px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-ring"
                      >
                        <option value="">Not set</option>
                        <option value="UPI">UPI</option>
                        <option value="Cash">Cash</option>
                        <option value="Card">Card</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        Amount (₹)
                      </span>

                      <Input
                        type="number"
                        min={0}
                        value={draftPaymentAmount}
                        onChange={(e) =>
                          setDraftPaymentAmount(Number(e.target.value) || 0)
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  </>
                )}

                <div className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">
                    Status
                  </span>

                  <select
                    value={draftPaymentStatus}
                    onChange={(e) => setDraftPaymentStatus(e.target.value)}
                    className="h-8 w-full rounded-md border bg-background px-2 py-1 text-xs capitalize outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="unpaid">Unpaid</option>
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>

              {/*
                One pot settles this record. Changing the pot is part of the
                normal record save — it moves no money. Taking or returning
                wallet balance is a separate action because it commits its own
                transaction, so a failed save cannot leave a customer debited
                against an unsaved bill.

                Only the selected pot is expanded. The other two are neither
                shown nor offered, because their controls are irrelevant to
                the bill being settled — three inert radio rows said nothing
                that the one selected row does not already say.

                "Change" opens the picker, which lists the pots that are
                actually selectable plus the stored one (so there is always a
                visible way back). Unavailable pots drop to a single footnote
                carrying their existing blockedReason, rather than three
                permanently dead rows.
              */}
              <div className="mt-2 rounded-md border border-dashed p-2">
                {sourceLocked ? (
                  <div>
                    <div className="flex items-center gap-1.5">
                      {chosenSource === "wallet" || chosenSource === "membership" ? (
                        <Wallet className="h-3.5 w-3.5 shrink-0 text-primary" />
                      ) : (
                        <CreditCard className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}

                      <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                        {sourceOptions.find(
                          (option) => option.value === chosenSource,
                        )?.label || "Cash / UPI / Card"}
                      </span>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 shrink-0 px-1.5 text-[10px]"
                        onClick={() => setSourceUnlocked(true)}
                      >
                        Change
                      </Button>
                    </div>

                    <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                      {chosenSource === "membership" && canUseMembership
                        ? `${inr(membershipWillDraw)} will be drawn from membership credit when this record is completed.`
                        : chosenSource === "wallet"
                          ? walletPaid > 0
                            ? `${inr(walletPaid)} taken from the customer's wallet so far.`
                            : (sourceOptions.find(
                                (option) => option.value === chosenSource,
                              )?.detail ?? null)
                          : (sourceOptions.find(
                              (option) => option.value === chosenSource,
                            )?.detail ?? null)}
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold">Paid using</div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px]"
                        onClick={() => setSourceUnlocked(false)}
                      >
                        Done
                      </Button>
                    </div>

                    <div className="space-y-1">
                      {sourceOptions
                        .filter(
                          (option) =>
                            option.available ||
                            option.value === paymentSource,
                        )
                        .map((option) => {
                          const isActive = chosenSource === option.value;

                          const activeDetail =
                            option.value === "membership" && canUseMembership
                              ? `${inr(membershipWillDraw)} will be drawn from membership credit when this record is completed.`
                              : option.value === "wallet"
                                ? walletPaid > 0
                                  ? `${inr(walletPaid)} taken from the customer's wallet so far.`
                                  : option.detail
                                : option.detail;

                          return (
                            <label
                              key={option.value}
                              className={[
                                "flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 text-xs",
                                isActive
                                  ? "border-primary bg-primary/5"
                                  : "hover:border-primary/50",
                              ].join(" ")}
                            >
                              <input
                                type="radio"
                                name="paymentSource"
                                value={option.value}
                                checked={isActive}
                                onChange={() =>
                                  setDraftPaymentSource(option.value)
                                }
                                className="mt-0.5"
                              />

                              <div className="min-w-0 flex-1">
                                <div className="font-medium">
                                  {option.label}
                                </div>

                                <div className="text-[10px] leading-snug text-muted-foreground">
                                  {isActive
                                    ? activeDetail
                                    : (option.blockedReason ?? option.detail)}
                                </div>

                                {/*
                                  * Shown even when the option is picked, so
                                  * a lapsed feature stays visible on the
                                  * pot actually being settled. Amber, not
                                  * red: this pot is spendable.
                                */}
                                {option.note && (
                                  <div className="mt-0.5 text-[10px] leading-snug text-amber-700">
                                    {option.note}
                                  </div>
                                )}
                              </div>
                            </label>
                          );
                        })}
                    </div>

                    {(() => {
                      const unavailable = sourceOptions.filter(
                        (option) =>
                          !option.available && option.value !== paymentSource,
                      );

                      if (unavailable.length === 0) return null;

                      return (
                        <div className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                          <p>
                            Not available:{" "}
                            {unavailable
                              .map(
                                (option) =>
                                  `${option.label} (${option.blockedReason})`,
                              )
                              .join(" · ")}
                          </p>

                          {/*
                           * Only when the pot is unavailable AND holds
                           * nothing to settle from. With live credit and the
                           * feature off the option is usable, so an
                           * upsell here would contradict the UI sitting
                           * right above it. "Not a member" is about this
                           * record's customer and is fixed by enrolling
                           * them, not by buying anything.
                         */}
                          {!membershipFeatureActive &&
                            !canUseMembership && (
                            <p className="mt-1">
                              <Link
                                href="/business/features"
                                className="font-semibold text-orange-600 underline-offset-2 hover:underline"
                              >
                                Activate Membership
                              </Link>{" "}
                              to settle records from membership credit.
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                      {chosenSource === paymentSource
                        ? "Pick a method, then save the record. Changing the method does not move money."
                        : `Save the record to switch to ${
                            sourceOptions.find(
                              (o) => o.value === chosenSource,
                            )?.label
                          }. Changing the method does not move money.`}
                    </p>
                  </div>
                )}
              </div>

              {/*
                The wallet block is scoped to the states in which it has
                something to say: the wallet is the pot being settled, or there
                is a general draw still to hand back. Returning money does not
                require the pot to stay put, which is why the second case
                stands on its own.

                Gating reads `chosenSource`, not `paymentSource` — this block
                is about the pot the counter is looking at, and a pick that
                hasn't been saved yet still has to hide the pots it replaced.
                The money guards below deliberately keep reading the SAVED
                `paymentSource`, so an unsaved pick can never make a balance
                look spendable before the server will accept a draw against it.

                `walletEnabled || hasWalletBalance` rather than the feature
                alone: with the feature off but a balance on the account the
                option is still selectable, so the control that actually takes
                the money has to be on screen to match.
              */}
              {(walletEnabled || hasWalletBalance) &&
                selectedOrder.customerId &&
                o.status !== "cancelled" &&
                (chosenSource === "wallet" || generalWalletPaid > 0) && (
                <div className="mt-2 rounded-md border border-dashed p-2">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Wallet className="h-3.5 w-3.5" />
                      Customer wallet
                    </div>

                    <div className="text-[11px] text-muted-foreground">
                      Balance{" "}
                      <span className="font-semibold text-foreground">
                        {inr(walletBalance ?? 0)}
                      </span>
                    </div>
                  </div>

                  {chosenSource !== "wallet" && (
                    <p className="mb-1.5 text-[10px] leading-snug text-amber-700">
                      {inr(generalWalletPaid)} is currently taken from this
                      wallet. Return it before recording a different payment
                      method.
                    </p>
                  )}

                  {chosenSource === "wallet" &&
                    paymentSource !== "wallet" && (
                      <p className="mb-1.5 text-[10px] leading-snug text-muted-foreground">
                        Save the record to switch this bill to the customer
                        wallet — the draw itself is a separate action.
                      </p>
                    )}

                  {chosenSource === "wallet" &&
                    paymentSource === "wallet" &&
                    walletSpendable <= 0 && (
                      <p className="mb-1.5 text-[10px] leading-snug text-muted-foreground">
                        {reservedForMembership > 0
                          ? `Nothing is left for the wallet — ${inr(
                              reservedForMembership,
                            )} of this bill is reserved for membership credit, which is applied first.`
                          : "Nothing further is payable from the wallet on this record."}
                      </p>
                    )}

                  <div className="flex flex-wrap items-end gap-1.5">
                    <div className="w-32">
                      <div className="mb-1 text-[11px] text-muted-foreground">
                        Amount (₹)
                      </div>

                      <Input
                        type="number"
                        min={0}
                        step="1"
                        placeholder={
                          chosenSource === "wallet" &&
                          paymentSource === "wallet" &&
                          walletSpendable > 0
                            ? String(Math.round(walletSpendable))
                            : String(Math.round(generalWalletPaid))
                        }
                        value={walletAmount}
                        onChange={(e) => setWalletAmount(e.target.value)}
                        disabled={walletBusy}
                        className="h-8 text-xs"
                      />
                    </div>

                    {chosenSource === "wallet" &&
                      paymentSource === "wallet" &&
                      walletSpendable > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={walletBusy}
                        onClick={() => {
                          const amount =
                            Number(walletAmount) > 0
                              ? Number(walletAmount)
                              : walletSpendable;

                          if (
                            !window.confirm(
                              `Take ${inr(amount)} from this customer's wallet balance?\n\n` +
                                `This moves real money and is recorded on the record's ledger.`,
                            )
                          ) {
                            return;
                          }

                          moveWallet({ type: "debit", amount });
                        }}
                        className="h-8 px-2 text-xs"
                      >
                        {walletBusy ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Wallet className="mr-1 h-3.5 w-3.5" />
                        )}
                        Take from wallet
                      </Button>
                    )}

                    {/*
                      Return is a CREDIT, and credits stay gated on the
                      feature — the grace period only covers spending what
                      the customer already holds. Offering the button while
                      the server would refuse it turns a lapsed feature into
                      a dead control, so it is hidden and the reason shown
                      instead.
                    */}
                    {generalWalletPaid > 0 &&
                      (!walletEnabled ? (
                        <p className="text-[10px] leading-snug text-amber-700">
                          {inr(generalWalletPaid)} was taken from this wallet.
                          Reactivating the wallet feature is needed to return
                          it.
                        </p>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={walletBusy}
                          onClick={() => {
                            const amount =
                              Number(walletAmount) > 0
                                ? Number(walletAmount)
                                : generalWalletPaid;

                            if (
                              !window.confirm(
                                `Return ${inr(amount)} to this customer's wallet balance?\n\n` +
                                  `The membership portion is not included and stays with the membership.`,
                              )
                            ) {
                              return;
                            }

                            moveWallet({ type: "credit", amount });
                          }}
                          className="h-8 px-2 text-xs"
                        >
                          Return to wallet
                        </Button>
                      ))}
                  </div>

                  <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                    Saved separately from the record fields above — changing
                    the status or items and saving will not move wallet
                    balance.
                  </p>
                </div>
              )}

              {/*
                The membership pot has no action of its own — credit is drawn
                when the record completes, not from this screen. It gets a
                block for symmetry with the wallet so that picking it swaps
                the panel rather than leaving whatever was there before.
              */}
              {chosenSource === "membership" && (
                <div className="mt-2 rounded-md border border-dashed p-2">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Crown className="h-3.5 w-3.5" />
                      Membership wallet
                    </div>

                    <div className="text-[11px] text-muted-foreground">
                      Credit{" "}
                      <span className="font-semibold text-foreground">
                        {inr(membershipAvailable)}
                      </span>
                    </div>
                  </div>

                  {canUseMembership ? (
                    <p className="text-[10px] leading-snug text-muted-foreground">
                      {inr(membershipWillDraw)} will be drawn from membership
                      credit when this record is completed. Nothing to collect
                      from the customer — this bill is already covered.
                    </p>
                  ) : (
                    <p className="text-[10px] leading-snug text-muted-foreground">
                      Not a member on this record, so no membership credit
                      applies. Save with Cash / UPI / Card to settle it
                      externally.
                    </p>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>

        {/* ==============================================================
            MOBILE ACTION BAR
            The sticky header already carries Save on desktop; on a phone
            it is hidden behind the icon, so the primary action is repeated
            here against the bottom of the viewport.
        ================================================================= */}

        <div className="sticky bottom-0 z-30 flex items-center justify-end gap-1.5 rounded-lg border bg-background/95 p-1.5 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={closeOrderDetails}
            className="h-8 flex-1 text-xs"
          >
            <X className="mr-1 h-3.5 w-3.5" />
            Back
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={saveOrderChanges}
            disabled={orderSaving}
            className="h-8 flex-1 bg-gradient-to-r from-orange-500 to-rose-500 text-xs"
          >
            {orderSaving ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="mr-1 h-3.5 w-3.5" />
            )}
            {orderSaving
              ? "Saving..."
              : type === "booking"
                ? "Save booking"
                : "Save changes"}
          </Button>
        </div>

        {/* SEARCHABLE CATALOG PICKER (edit view) */}

        <ServiceProductPicker
          open={pickerOpen && pickerTarget === "edit"}
          onOpenChange={setPickerOpen}
          products={catalogProducts}
          categories={catalogCategories}
          title={`Add ${isSalon ? "service" : "product"}`}
          onSelect={addDraftItemFromCatalog}
        />

        {/* CUSTOMER DIRECTORY PICKER (edit view) */}

        <CustomerPickerDialog
          open={customerPickerOpen && customerPickerFor === "edit"}
          onOpenChange={(next) => {
            setCustomerPickerOpen(next);
            if (!next) setCustomerPickerFor(null);
          }}
          query={customerQuery}
          onQueryChange={setCustomerQuery}
          results={customerResults}
          searching={customerSearching}
          onSelect={applyCustomerPick}
        />
      </div>
    );
  }

  // ============================================================
  // CALENDAR / LIST VIEW
  // ============================================================

  /*
   * `&& !isBookingsLocked` is deliberate: when the tenant cannot take
   * bookings, a `?type=calendar` link must fall through to the list
   * layout, which renders the upgrade card. Returning the month grid here
   * would show an empty calendar with no explanation of why.
   */
  if (typeFilter === "calendar" && !isBookingsLocked) {
    const selectedDateObject = selectedCalendarDate
      ? new Date(`${selectedCalendarDate}T12:00:00`)
      : new Date();

    return (
      <div className="space-y-2">
        {/* COMPACT CALENDAR HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-lg font-bold tracking-tight">
              {isSalon ? "Appointments" : "Bookings"}
            </h1>

            <Badge variant="secondary" className="shrink-0 text-[10px]">
              {loading ? "…" : total}
            </Badge>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={goToToday}
              className="h-8 px-2.5 text-xs"
            >
              Today
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={goToPreviousMonth}
              aria-label="Previous month"
              className="h-8 w-8"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-[104px] text-center text-sm font-semibold">
              {formatMonthYear(calendarMonth)}
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={goToNextMonth}
              aria-label="Next month"
              className="h-8 w-8"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Same switcher the list uses, so the calendar can be left
            without hunting for a back arrow. */}
        <RecordTypeTabs
          typeFilter={typeFilter}
          onChange={setTypeFilter}
          access={access}
          orderLabel={orderLabel}
          bookingLabel={bookingLabel}
        />

        {/* COMPACT MONTH GRID */}
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b bg-muted/30">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div
                key={day}
                className="border-r px-1 py-1 text-center text-[9px] font-semibold uppercase tracking-wide text-muted-foreground last:border-r-0 sm:text-[10px]"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarDays.map((date, index) => {
              if (!date) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="min-h-[44px] border-b border-r bg-muted/5 sm:min-h-[62px]"
                  />
                );
              }

              const key = getDateKey(date);
              const records = calendarRecords[key] || [];
              const hasOverlap = records.some(
                (record) => getOverlapCount(record, records) > 0,
              );
              const isSelected = selectedCalendarDate === key;
              const isToday = sameDay(date, new Date());

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedCalendarDate(key)}
                  className={[
                    "min-h-[44px] border-b border-r p-0.5 text-left transition sm:min-h-[62px] sm:p-1",
                    "hover:bg-muted/50",
                    isSelected ? "bg-primary/5 ring-2 ring-inset ring-primary" : "",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-0.5">
                    <span
                      className={[
                        "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                        isToday ? "bg-primary text-primary-foreground" : "",
                      ].join(" ")}
                    >
                      {date.getDate()}
                    </span>

                    {hasOverlap && (
                      <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-orange-500" />
                    )}
                  </div>

                  {records.length > 0 && (
                    <div className="mt-0.5 space-y-0.5">
                      {records.slice(0, 2).map((record) => {
                        const overlap = getOverlapCount(record, records) > 0;

                        return (
                          <div
                            key={record.id}
                            className={[
                              "truncate rounded px-1 py-0.5 text-[9px] font-medium leading-tight",
                              overlap
                                ? "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300"
                                : "bg-primary/10 text-primary",
                            ].join(" ")}
                          >
                            {formatTime(record.scheduledAt)}
                            {record.customer?.name
                              ? ` · ${record.customer.name}`
                              : ""}
                          </div>
                        );
                      })}

                      {records.length > 2 && (
                        <div className="px-1 text-[9px] text-muted-foreground">
                          +{records.length - 2} more
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* SELECTED DAY */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />

              <div className="min-w-0">
                <div className="truncate text-xs font-semibold">
                  {formatCalendarDate(selectedDateObject)}
                </div>

                <div className="text-[10px] text-muted-foreground">
                  {formatDayName(selectedDateObject)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Badge
                variant="outline"
                className="px-1.5 py-0 text-[10px]"
              >
                {selectedDayRecords.length}{" "}
                {isSalon ? "appointment" : "booking"}
                {selectedDayRecords.length === 1 ? "" : "s"}
              </Badge>

              {selectedDayOverlapRecords.length > 0 && (
                <Badge className="bg-orange-100 px-1.5 py-0 text-[10px] text-orange-800 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-300">
                  <AlertTriangle className="mr-1 h-3 w-3" />
                  {selectedDayOverlapRecords.length} overlap
                </Badge>
              )}
            </div>
          </div>

          {selectedDayRecords.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <CalendarDays className="mx-auto mb-1.5 h-6 w-6 text-muted-foreground/40" />

              <p className="text-xs font-medium">
                No {isSalon ? "appointments" : "bookings"}
              </p>

              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Nothing scheduled for this day.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {selectedDayRecords.map((record) => {
                const customer = record.customer || {};
                const end = getScheduledEnd(record);
                const overlaps = getOverlapRecords(record, selectedDayRecords);
                const hasOverlap = overlaps.length > 0;

                return (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => openOrder(record)}
                    className="group w-full px-3 py-1.5 text-left transition hover:bg-muted/40"
                  >
                    <div
                      className={[
                        "grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[76px_minmax(0,1fr)_auto]",
                        hasOverlap
                          ? "border-l-2 border-l-orange-500 bg-orange-50/30 dark:bg-orange-950/10"
                          : "border-l-2 border-l-transparent",
                      ].join(" ")}
                    >
                      <div>
                        <div className="text-xs font-bold tabular-nums">
                          {formatTime(record.scheduledAt)}
                        </div>

                        <div className="text-[10px] text-muted-foreground">
                          to {formatTime(end)}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-semibold">
                            {customer.name || "Unknown customer"}
                          </span>

                          <OrderStatusBadge
                            status={record.status}
                            className="px-1.5 py-0 text-[10px]"
                          />

                          {hasOverlap && (
                            <Badge className="bg-orange-100 px-1.5 py-0 text-[9px] text-orange-800 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-300">
                              Overlap
                            </Badge>
                          )}
                        </div>

                        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[10px] text-muted-foreground">
                          <span className="truncate">
                            {customer.phone || "No phone"}
                          </span>

                          {record.assignedStaffId &&
                            staffNameById(record.assignedStaffId) && (
                              <span className="inline-flex items-center gap-0.5">
                                <UserCheck className="h-2.5 w-2.5" />
                                {staffNameById(record.assignedStaffId)}
                              </span>
                            )}

                          {Array.isArray(record.items) && record.items.length && (
                            <span>
                              {record.items.length} item
                              {record.items.length === 1 ? "" : "s"}
                            </span>
                          )}

                          <span>{getDurationMinutes(record)} min</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 text-right">
                        <div className="text-sm font-bold tabular-nums">
                          {inr(record.total)}
                        </div>

                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    );
  }

  // ============================================================
  // LIST VIEW
  // ============================================================

  return (
    <div className="space-y-2">
      {/* COMPACT HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">
            {access.hasOrders && access.supportsBookings
              ? "Orders & Appointments"
              : access.isService
                ? "Appointments"
                : "Orders"}
          </h1>

          <Badge
            variant="secondary"
            className="shrink-0 text-[10px] font-medium"
          >
            {loading ? "…" : total}{" "}
            {total === 1
              ? isSalon
                ? "appointment"
                : "record"
              : isSalon
                ? "appointments"
                : "records"}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => loadOrders(false)}
            disabled={refreshing}
            aria-label="Refresh"
            className="h-8 w-8"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={openCreateDialog}
            className="h-8 bg-gradient-to-r from-orange-500 to-rose-500 text-xs"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {recordCaps.isService ? "New appointment" : "New order"}
          </Button>
        </div>
      </div>

      {/* SEGMENTED VIEW TABS */}
      <RecordTypeTabs
        typeFilter={typeFilter}
        onChange={setTypeFilter}
        access={access}
        orderLabel={orderLabel}
        bookingLabel={bookingLabel}
      />

      {/* COMPACT FILTER TOOLBAR */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-background p-1.5">
        <div className="relative min-w-[160px] flex-1">
          <Input
            value={searchTerm}
            onChange={(e) =>
              applyFilters({
                search: e.target.value || undefined,
                page: undefined,
              })
            }
            placeholder="Search name, phone or order ID…"
            aria-label="Search by customer name, phone or order ID"
            className="h-8 pl-7 text-xs"
          />

          <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
        </div>

        <Select
          value={activePreset}
          onValueChange={(value) => {
            if (value === "custom") {
              // Opens the More Filters popover, which owns the picker.
              setRangeOpen(true);
              setRangeDraft({
                from: dateFrom ? new Date(dateFrom) : undefined,
                to: dateTo ? new Date(dateTo) : undefined,
              });
            } else {
              setDatePreset(value);
            }
          }}
        >
          <SelectTrigger
            className="h-8 w-[124px] shrink-0 text-xs"
            aria-label="Date range"
          >
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            {DATE_PRESETS.map((preset) => (
              <SelectItem key={preset.key} value={preset.key}>
                {preset.label}
              </SelectItem>
            ))}
            <SelectItem value="custom">Custom range</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter || "all"}
          onValueChange={(value) => setStatusFilter(value === "all" ? null : value)}
        >
          <SelectTrigger
            className="h-8 w-[112px] shrink-0 text-xs"
            aria-label="Status"
          >
            <SelectValue placeholder="Status" />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {ORDER_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/*
          Custom range and page size live in here rather than as permanent
          toolbar controls, so the bar stays one row tall. `rangeOpen` is
          the same state the "Custom range" item in the Date dropdown sets,
          so both entries point at one popover.
        */}
        <Popover
          open={rangeOpen}
          onOpenChange={(open) => {
            setRangeOpen(open);

            if (open) {
              setRangeDraft({
                from: dateFrom ? new Date(dateFrom) : undefined,
                to: dateTo ? new Date(dateTo) : undefined,
              });
            }
          }}
        >
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant={activePreset === "custom" ? "default" : "outline"}
              className="h-8 shrink-0 px-2 text-xs"
            >
              <ChevronDown className="mr-1 h-3.5 w-3.5" />
              More filters
            </Button>
          </PopoverTrigger>

          <PopoverContent align="end" className="w-[290px] space-y-2 p-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Custom date range
            </div>

            <p className="text-[11px] text-muted-foreground">
              {describeDateRange(dateFrom, dateTo)}
            </p>

            <div className="-mx-1">
              <Calendar
                mode="range"
                numberOfMonths={1}
                selected={rangeDraft}
                onSelect={(range) => {
                  setRangeDraft(range || {});

                  if (range?.from && range?.to) {
                    setDateRange(
                      dayStartIso(range.from),
                      dayAfterEndIso(range.to),
                    );
                  }
                }}
                initialFocus
              />
            </div>

            <div className="flex items-center justify-between gap-2 border-t pt-2">
              <span className="text-[11px] text-muted-foreground">
                Rows per page
              </span>

              <Select value={String(pageSize)} onValueChange={setPageSize}>
                <SelectTrigger className="h-7 w-[92px] text-[11px]">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {[10, 25, 50, 100].map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size} / page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </PopoverContent>
        </Popover>

        {hasActiveFilters && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={clearFilters}
            className="h-8 shrink-0 px-2 text-xs"
          >
            Clear
          </Button>
        )}
      </div>

      {/* LIST

          The bookings segments resolve to the upgrade state instead of a
          list. Tested before the emptiness check so a locked tenant gets
          the same upsell whether or not the active filter happens to
          return rows — otherwise "no bookings match today" would read as
          a normal empty result and never mention the upgrade. */}
      {isBookingsLocked ? (
        <BookingsUpgradeCard access={access} />
      ) : filteredOrders.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm font-medium text-foreground">
            No{" "}
            {statusFilter
              ? `${statusFilter.charAt(0).toUpperCase()}${statusFilter.slice(1)} `
              : ""}
            {typeFilter === "booking"
              ? bookingLabel.toLowerCase()
              : typeFilter === "order"
                ? orderLabel.toLowerCase()
                : "records"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Nothing matches{" "}
            {describeDateRange(dateFrom, dateTo).toLowerCase()}
            {statusFilter ? ` with status ${statusFilter}` : ""}.
          </p>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 h-8"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* TABLE HEADER — desktop only */}
          <div className="hidden grid-cols-[minmax(0,1fr)_104px_56px_112px_100px_86px] items-center gap-2 border-b bg-muted/30 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground lg:grid">
            <span>Order / customer</span>
            <span>Schedule</span>
            <span className="text-center">Items</span>
            <span>Payment</span>
            <span>Status</span>
            <span className="text-right">Total</span>
          </div>

          <div className="divide-y">
            {filteredOrders.map((o) => {
              const type = getRecordType(o);
              const customer = o.customer || {};

              const itemCount = Array.isArray(o.items)
                ? o.items.reduce((sum, item) => sum + Number(item?.qty || 1), 0)
                : 0;

              const staffName =
                o.assignedStaffId && staffNameById(o.assignedStaffId)
                  ? staffNameById(o.assignedStaffId)
                  : null;

              const hasOverlap =
                type === "booking" &&
                Boolean(o.scheduledAt) &&
                getOverlapCount(
                  o,
                  bookingRecords.filter((record) =>
                    sameDay(record.scheduledAt, o.scheduledAt),
                  ),
                ) > 0;

              // Bookings lead with their slot; orders fall back to when
              // the record was raised.
              const rowTime = o.scheduledAt || o.createdAt;

              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => openOrder(o)}
                  className="group block w-full text-left transition hover:bg-muted/40"
                >
                  {/* DESKTOP — one dense row */}
                  <div className="hidden min-h-[68px] grid-cols-[minmax(0,1fr)_104px_56px_112px_100px_86px] items-center gap-2 px-3 py-2 lg:grid">
                    {/* ID + CUSTOMER */}
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        #{String(o.id).slice(0, 8).toUpperCase()}
                      </span>

                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold leading-tight">
                          {customer.name || "Unknown customer"}
                        </div>

                        <div className="truncate text-[10px] leading-tight text-muted-foreground">
                          {customer.phone || "No phone"}
                        </div>
                      </div>
                    </div>

                    {/* SCHEDULE */}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold leading-tight tabular-nums">
                        {rowTime ? formatRowTime(rowTime) : "—"}
                      </div>

                      <div className="truncate text-[10px] leading-tight text-muted-foreground">
                        {rowTime ? formatRowDate(rowTime) : "No date"}
                        {o.scheduledAt ? ` · ${getDurationMinutes(o)}m` : ""}
                      </div>
                    </div>

                    {/* ITEM COUNT */}
                    <div className="text-center text-xs tabular-nums text-muted-foreground">
                      {itemCount > 0 ? itemCount : "—"}
                    </div>

                    {/* PAYMENT STATE */}
                    <PaymentStateChip order={o} />

                    {/* STATUS */}
                    <div className="flex min-w-0 flex-col items-start gap-0.5">
                      <OrderStatusBadge
                        status={o.status}
                        className="max-w-full truncate px-1.5 py-0 text-[10px]"
                      />

                      <div className="flex min-w-0 items-center gap-1 text-[9px] text-muted-foreground">
                        <span className="truncate">
                          {type === "booking" ? bookingLabel : orderLabel}
                        </span>

                        {staffName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex min-w-0 items-center gap-0.5">
                              <UserCheck className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{staffName}</span>
                            </span>
                          </>
                        )}
                      </div>

                      {o.invoiceId && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                          <Receipt className="h-2.5 w-2.5" />
                          {o.invoiceNumber || "Invoice"}
                        </span>
                      )}
                    </div>

                    {/* TOTAL */}
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-sm font-bold tabular-nums">
                        {inr(o.total)}
                      </span>

                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>

                  {/* MOBILE — two compact lines */}
                  <div className="space-y-1 px-3 py-2 lg:hidden">
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        #{String(o.id).slice(0, 8).toUpperCase()}
                      </span>

                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {customer.name || "Unknown customer"}
                      </span>

                      <span className="shrink-0 text-sm font-bold tabular-nums">
                        {inr(o.total)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] text-muted-foreground">
                      {rowTime && (
                        <span className="tabular-nums">
                          {formatRowTime(rowTime)} · {formatRowDate(rowTime)}
                        </span>
                      )}

                      <span>{customer.phone || "No phone"}</span>

                      {itemCount > 0 && (
                        <span>
                          {itemCount} item{itemCount === 1 ? "" : "s"}
                        </span>
                      )}

                      {staffName && (
                        <span className="inline-flex items-center gap-0.5">
                          <UserCheck className="h-2.5 w-2.5" />
                          {staffName}
                        </span>
                      )}

                      {hasOverlap && (
                        <Badge className="bg-orange-100 px-1.5 py-0 text-[9px] text-orange-800 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-300">
                          <AlertTriangle className="mr-1 h-2.5 w-2.5" />
                          Overlap
                        </Badge>
                      )}

                      {o.invoiceId && (
                        <span className="inline-flex items-center gap-0.5">
                          <Receipt className="h-2.5 w-2.5" />
                          {o.invoiceNumber || "Invoice"}
                        </span>
                      )}

                      <OrderStatusBadge
                        status={o.status}
                        className="px-1.5 py-0 text-[9px]"
                      />

                      <PaymentStateChip order={o} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {/* PAGINATION */}
      {!isCalendarView && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <Select value={String(pageSize)} onValueChange={setPageSize}>
              <SelectTrigger className="h-7 w-[92px] text-[11px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[10, 25, 50, 100].map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size} / page
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="mr-1 h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(page + 1)}
            >
              Next
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* CREATE ORDER / APPOINTMENT DIALOG */}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {createForm.mode === "booking"
                ? "New booking"
                : recordCaps.isService
                  ? "New appointment"
                  : "New order"}
            </DialogTitle>

            <DialogDescription>
              Record an offline{" "}
              {createForm.mode === "booking"
                ? "booking"
                : recordCaps.isService
                  ? "appointment"
                  : "order"}{" "}
              with your customer.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* CUSTOMER */}

            <div className="rounded-lg border bg-muted/10 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-muted-foreground">
                  Customer
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCustomerPickerFor("create");
                    setCustomerPickerOpen(true);
                  }}
                >
                  <User className="mr-1.5 h-3.5 w-3.5" />
                  Link existing
                </Button>
              </div>

              {createCustomerId && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate font-medium">
                      Linked to {createForm.customer.name}
                    </span>
                  </span>

                  <button
                    type="button"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      setCreateCustomerId(null);
                      setCreateCustomerMembership(null);
                      setUseCreateMembership(false);
                    }}
                    aria-label="Unlink customer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* POS MEMBERSHIP CONSENT (opt-in off by default) */}
              {createCustomerMembership && (
                <div className="mb-2 rounded-md border bg-neutral-50 px-2.5 py-2">
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={useCreateMembership}
                        onChange={(e) =>
                          setUseCreateMembership(e.target.checked)
                        }
                        className="h-3.5 w-3.5 accent-green-600"
                      />
                      Apply membership discount
                    </span>

                    <span className="font-bold text-green-700">
                      −
                      {inr(
                        Math.min(
                          Math.round(
                            (Number(
                              createCustomerMembership.discountPercent || 0,
                            ) /
                              100) *
                              createForm.items.reduce(
                                (sum, it) =>
                                  sum +
                                  (Number(it.unitPrice) || 0) *
                                    (Number(it.qty) || 1),
                                0,
                              ),
                          ),
                          Number(createCustomerMembership.remaining || 0),
                        ),
                      )}
                    </span>
                  </label>

                  <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
                    👑 {createCustomerMembership.planName || "Membership"} ·{" "}
                    {inr(createCustomerMembership.remaining)} balance left · the
                    discount is deducted when the record is completed.
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">
                    Name {createCustomerId ? "" : "*"}
                  </div>

                  <Input
                    value={createForm.customer.name}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        customer: { ...prev.customer, name: e.target.value },
                      }))
                    }
                    placeholder="Customer name"
                  />
                </div>

                <div>
                  <div className="mb-1 text-xs text-muted-foreground">
                    Phone
                  </div>

                  <Input
                    value={createForm.customer.phone}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        customer: { ...prev.customer, phone: e.target.value },
                      }))
                    }
                    placeholder="Mobile number"
                  />
                </div>
              </div>

              {!createCustomerId && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Entering a phone number that already exists in the directory
                  will link this record to that customer automatically.
                </p>
              )}
            </div>

            {/* MODE + SCHEDULE */}

            {!recordCaps.isService && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">Mode</div>

                  <select
                    value={createForm.mode}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        mode: e.target.value,
                      }))
                    }
                    className="w-full rounded-md border bg-background px-2 py-2 text-sm capitalize outline-none focus:ring-2 focus:ring-ring"
                  >
                    {[
                      ["pickup", "Pickup"],
                      ["delivery", "Delivery"],
                      ["dine-in", "Dine-in"],
                      ...(recordCaps.hasBookings
                        ? [["booking", "Booking"]]
                        : []),
                    ].map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 text-xs text-muted-foreground">
                    {createForm.mode === "booking"
                      ? "Schedule time *"
                      : "Schedule (optional)"}
                  </div>

                  <input
                    type="datetime-local"
                    value={createForm.scheduledAt}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        scheduledAt: e.target.value,
                      }))
                    }
                    className="w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>
            )}

            {recordCaps.isService && (
              <div>
                <div className="mb-1 text-xs text-muted-foreground">
                  Appointment time
                </div>

                <input
                  type="datetime-local"
                  value={createForm.scheduledAt}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      scheduledAt: e.target.value,
                    }))
                  }
                  className="w-full rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            )}

            {/* STAFF ASSIGNMENT (bookings / appointments only) */}

            {canAssignStaff &&
              staffList.length > 0 &&
              ["booking", "appointment", "reservation"].includes(
                createForm.mode,
              ) && (
                <div className="rounded-lg border bg-muted/10 p-3">
                  <div className="mb-2 text-xs font-medium text-muted-foreground">
                    Assigned staff
                  </div>

                  <select
                    value={createStaffId}
                    onChange={(e) => setCreateStaffId(e.target.value)}
                    className="w-full rounded-md border bg-background px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Unassigned</option>

                    {staffList.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name}
                      </option>
                    ))}
                  </select>

                  <div className="mt-2">
                    <AvailabilityWarning
                      availability={createAvailability}
                      checking={availabilityChecking}
                      compact
                    />
                  </div>
                </div>
              )}

            {/* ITEMS */}

            <div>
              <div className="mb-2 text-xs font-medium text-muted-foreground">
                Items
              </div>

              <div className="space-y-2">
                {createForm.items.length === 0 && (
                  <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                    No items yet. Use "Add item" to search the catalog.
                  </div>
                )}

                {createForm.items.map((item, index) => (
                  <div key={index} className="rounded-lg border p-3">
                    <div className="grid grid-cols-[1fr_56px_76px_32px] items-center gap-2">
                      <Input
                        value={item.name || ""}
                        onChange={(e) =>
                          updateCreateItem(index, "name", e.target.value)
                        }
                        placeholder="Item name"
                        className="font-medium"
                      />

                      <Input
                        type="number"
                        min={1}
                        value={item.qty || 1}
                        onChange={(e) =>
                          updateCreateItem(
                            index,
                            "qty",
                            Number(e.target.value) || 1,
                          )
                        }
                        placeholder="Qty"
                      />

                      <Input
                        type="number"
                        min={0}
                        value={item.unitPrice ?? 0}
                        onChange={(e) =>
                          updateCreateItem(
                            index,
                            "unitPrice",
                            Number(e.target.value) || 0,
                          )
                        }
                        placeholder="Price"
                      />

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeCreateItem(index)}
                        aria-label="Remove item"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  setPickerTarget("create");
                  setPickerOpen(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add {recordCaps.isService ? "service" : "product"}
              </Button>
            </div>

            {/* NOTES */}

            <div>
              <div className="mb-1 text-xs text-muted-foreground">Notes</div>

              <Textarea
                value={createForm.notes}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    notes: e.target.value,
                  }))
                }
                placeholder="Optional notes"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>

            <Button
              onClick={submitCreateOrder}
              disabled={creating}
              className="bg-gradient-to-r from-orange-500 to-rose-500"
            >
              {creating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-2 h-4 w-4" />
              )}

              {creating
                ? "Creating..."
                : createForm.mode === "booking"
                  ? "Create booking"
                  : recordCaps.isService
                    ? "Create appointment"
                    : "Create order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SEARCHABLE CATALOG PICKER (create view) */}

      <ServiceProductPicker
        open={pickerOpen && pickerTarget === "create"}
        onOpenChange={setPickerOpen}
        products={catalogProducts}
        categories={catalogCategories}
        title={`Add ${recordCaps.isService ? "service" : "product"}`}
        onSelect={addCreateItemFromCatalog}
      />

      {/* CUSTOMER DIRECTORY PICKER (shared create/edit) */}

      <CustomerPickerDialog
        open={customerPickerOpen && customerPickerFor === "create"}
        onOpenChange={(next) => {
          setCustomerPickerOpen(next);
          if (!next) setCustomerPickerFor(null);
        }}
        query={customerQuery}
        onQueryChange={setCustomerQuery}
        results={customerResults}
        searching={customerSearching}
        onSelect={applyCustomerPick}
      />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { ProfileCircle } from "@/components/business/ProfileCircle";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useOutletStore } from "@/lib/outlet-context";
import { canAccess, hasPermission } from "@/lib/permissions";
import { formatDateTime } from "@/lib/utils";
import PosWorkspace from "@/components/pos/layout/pos-workspace";
import { isServiceTemplate } from "@/lib/product-types";
import { formatOrderItemOptions } from "@/lib/product-options";
import { resolveProductMessage } from "@/lib/product-message";
import {
  ORDER_STATUS_OPTIONS,
  DEFAULT_ORDER_STATUS,
  normalizeOrderStatus,
  getOrderStatusLabel,
  canEditMembership,
  canEditRecord,
} from "@/lib/order-status";
import { buildInvoiceShareUrl } from "@/lib/invoice-share";
import { browserUtcOffsetMinutes, formatUtcOffset } from "@/lib/order-window";
import { normalizePaymentSource } from "@/lib/payment-source";
import { getOrderPaymentState } from "@/lib/order-payment-state";
import { getUpiPaymentForOrder } from "@/lib/payment-settings";
import UpiPayButton from "@/components/payment/upi-pay-button";
import {
  getRecordCapabilities,
  supportsDelivery,
  supportsOrders,
} from "@/lib/business-capabilities";
import {
  resolveOrderStatusSettings,
  statusOptionsForKind,
  kindForRecordType,
  buildStages,
  withOrphanStage,
  buildStageStatusMap,
  stageKeyForStatus,
  getStatusLabel,
  canonicalStatusKey,
  withCurrentStatusOption,
} from "@/lib/order-status-config";
import { getRecordAccess, getRecordKind } from "@/lib/record-access";
import ServiceProductPicker from "@/components/business/ServiceProductPicker";
import OrderStatusBadge from "@/components/business/OrderStatusBadge";
import OrderStatusStepper from "@/components/business/OrderStatusStepper";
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
  Armchair,
  Briefcase,
  BedDouble,
  CalendarDays,
  Car,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  MapPin,
  Monitor,
  ShoppingBag,
  ShoppingCart,
  User,
  Utensils,
  X,
  Plus,
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  History,
  Loader2,
  MonitorSmartphone,
  Pencil,
  Receipt,
  RefreshCw,
  Search,
  Truck,
  UserCheck,
  UserRound,
  Wallet,
  CalendarClock,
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

const RESOURCE_TYPE_META = {
  table: { label: "Table", icon: Utensils },
  room: { label: "Room", icon: BedDouble },
  bed: { label: "Bed", icon: BedDouble },
  seat: { label: "Seat", icon: Armchair },
  chair: { label: "Chair", icon: Armchair },
  parking: { label: "Parking", icon: Car },
  workstation: { label: "Workstation", icon: Monitor },
  other: { label: "Other", icon: Armchair },
  appointment: { label: "Appointment", icon: CalendarClock },
};

const RESOURCE_LIVE_TONES = {
  reserved: {
    badge: "border-primary/20 bg-primary/5 text-primary",
    dot: "bg-primary",
  },
  partial: {
    badge: "border-warning/30 bg-warning-surface text-warning-foreground",
    dot: "bg-warning",
  },
  vacated: {
    badge: "border-border bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
  open: {
    badge: "border-success/30 bg-success-surface text-success-foreground",
    dot: "bg-success",
  },
  inactive: {
    badge: "border-border bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/60",
  },
};

/**
 * Multi-resource picker used by the create form and the detail view.
 * A booking can reserve more than one table/room/chair, so this is a
 * checkbox list rather than the old single-value select.
 */
function ResourceMultiPicker({
  resources,
  selectedIds,
  onChange,
  disabled = false,
}) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const ids = Array.isArray(selectedIds) ? selectedIds : [];

  if (!Array.isArray(resources) || resources.length === 0) return null;

  return (
    <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-md border border-border bg-card p-1.5">
      {resources.map((resource) => {
        const checked = selected.has(resource.id);

        return (
          <label
            key={resource.id}
            className={`flex items-center gap-2 rounded px-1.5 py-1 text-xs ${ disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted" }`}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => {
                if (disabled) return;

                onChange(
                  checked
                    ? ids.filter((id) => id !== resource.id)
                    : [...ids, resource.id],
                );
              }}
              className="h-3.5 w-3.5 rounded border-border accent-primary"
            />

            <span className="truncate font-medium text-foreground">
              {resource.name}
            </span>

            {resource.zone ? (
              <span className="truncate text-[10px] text-muted-foreground/60">
                {resource.zone}
              </span>
            ) : null}

            {resource.isActive === false ? (
              <span className="ml-auto text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                Inactive
              </span>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}

/**
 * Parse the mixed timestamp shapes this app stores without forcing a
 * date-only value through UTC midnight (which is the previous day in IST).
 */
const parseBookingMoment = (value) => {
  if (!value) return null;

  const raw = String(value);

  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T12:00:00`)
    : new Date(raw);

  return Number.isNaN(date.getTime()) ? null : date;
};

const getBookingEndMoment = (booking) => {
  const start = parseBookingMoment(booking?.scheduledAt);

  if (!start) return null;

  /*
   * A stay is blocked until the end of its check-out day. The exact
   * check-out hour belongs to the property, but keeping the room marked
   * occupied through the checkout date is safer than showing it free at
   * midnight while the guest may still be in it.
   */
  if (booking?.checkOut) {
    const raw = String(booking.checkOut);

    return /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? new Date(`${raw}T23:59:59`)
      : parseBookingMoment(raw);
  }

  const itemDuration =
    booking?.items?.[0]?.duration ?? booking?.items?.[0]?.durationMinutes;

  return getScheduledEnd({
    ...booking,
    duration: itemDuration ?? booking?.duration,
  });
};

/**
 * The live state shown on a resource card:
 *
 *   reserved / partial - one or more units are occupied right now
 *   vacated             - the last booking ended and no booking is active
 *   open                - bookable with no recently ended booking
 *   inactive            - the resource is switched off
 */
const getResourceLiveState = (resource, now) => {
  const activeFlag = String(resource?.isActive ?? "")
    .trim()
    .toLowerCase();

  if (
    resource?.isActive === false ||
    resource?.isActive === 0 ||
    activeFlag === "false" ||
    activeFlag === "0" ||
    activeFlag === "inactive"
  ) {
    return {
      key: "inactive",
      label: "Inactive",
      detail: "Not taking bookings",
      ...RESOURCE_LIVE_TONES.inactive,
    };
  }

  const capacity = Math.max(1, Number(resource?.stockQty) || 1);

  const bookings = Array.isArray(resource?.todayBookings)
    ? resource.todayBookings
    : [];

  const active = [];
  let lastEnded = null;
  let next = null;
  const nowMs = now.getTime();

  for (const booking of bookings) {
    const start = parseBookingMoment(booking.scheduledAt);

    if (!start) continue;

    const end = getBookingEndMoment(booking);

    if (!end) continue;

    const status = String(booking.status || "")
      .trim()
      .toLowerCase();

    if (status === "cancelled") continue;

    const completed = status === "completed";

    if (completed) {
      const completedAt = parseBookingMoment(booking.updatedAt);
      const endedAt =
        completedAt && completedAt.getTime() <= nowMs
          ? completedAt
          : end.getTime() <= nowMs
            ? end
            : new Date(nowMs);

      if (!lastEnded || endedAt.getTime() > lastEnded.end.getTime()) {
        lastEnded = { booking, start, end: endedAt };
      }

      continue;
    }

    if (start.getTime() <= nowMs && end.getTime() > nowMs) {
      active.push({ booking, start, end });
      continue;
    }

    if (end.getTime() <= nowMs) {
      if (!lastEnded || end.getTime() > lastEnded.end.getTime()) {
        lastEnded = { booking, start, end };
      }

      continue;
    }

    if (!next || start.getTime() < next.start.getTime()) {
      next = { booking, start, end };
    }
  }

  if (active.length > 0) {
    const primary = active.reduce((soonest, current) =>
      current.end.getTime() < soonest.end.getTime() ? current : soonest,
    );

    const detail = primary.booking.checkOut
      ? `Check-out ${formatCalendarDate(primary.booking.checkOut)}`
      : `Vacates ${formatTime(primary.end)}`;

    if (active.length >= capacity) {
      return {
        key: "reserved",
        label: "In use",
        detail,
        ...RESOURCE_LIVE_TONES.reserved,
      };
    }

    return {
      key: "partial",
      label: `${active.length}/${capacity} in use`,
      detail,
      ...RESOURCE_LIVE_TONES.partial,
    };
  }

  if (lastEnded) {
    return {
      key: "vacated",
      label: "Vacated",
      detail: formatTime(lastEnded.end),
      detailKind: "vacated",
      upcoming: next
        ? sameDay(next.start, now)
          ? `Next ${formatTime(next.start)}`
          : `Next ${formatCalendarDate(next.start)}`
        : null,
      ...RESOURCE_LIVE_TONES.vacated,
    };
  }

  if (next) {
    return {
      key: "open",
      label: "Available",
      detail: sameDay(next.start, now)
        ? `Next ${formatTime(next.start)}`
        : `Next ${formatCalendarDate(next.start)}`,
      ...RESOURCE_LIVE_TONES.open,
    };
  }

  return {
    key: "open",
    label: "Available",
    detail: "No bookings today",
    ...RESOURCE_LIVE_TONES.open,
  };
};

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
 * The orders list filters server-side on a half-open instant range
 * (`>= from` AND `< to`) against the record's fulfillment moment -
 * COALESCE("scheduledAt","createdAt"), parsed as a timestamp rather than
 * compared as text.
 *
 * "Today" has to mean today *where the business owner is sitting*, so the
 * browser's local calendar day is converted to UTC instants before being
 * put in the URL. Sending a bare `YYYY-MM-DD` would slice on the UTC date
 * and quietly drop or duplicate orders around midnight.
 *
 * The list also sends this browser's UTC offset as `tz`. `scheduledAt` is a
 * text column holding a mix of shapes, some of them offset-free
 * (`2026-10-04T20:00`), and a server reading those has to be told which
 * clock they were typed on - see lib/order-window.js. Without it the server
 * falls back to the database's own zone, which is right on this deployment
 * and quietly wrong for anyone whose browser is set elsewhere.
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
 * THE shared resolver (`lib/order-payment-state.js`) - the same one the
 * POS register reads. It used to live here with the logic inline, and the
 * moment the register grew its own read of the money columns the two
 * screens began to disagree on closed records: a row said "Nothing to pay"
 * while the same record was open in the register as "Payment refunded".
 * One function, imported by both, is the only way they cannot drift.
 *
 * It reads only the stored columns the list query already returns
 * (`paymentStatus`, `paymentAmount`, `walletApplied`,
 * `membershipWalletPaid`, `membershipDiscount`) and labels them. It does
 * not recompute what is owed - the server stays the only authority on
 * the bill - so a row can never disagree with the detail view.
 */
const getPaymentState = getOrderPaymentState;

const PAYMENT_STATE_STYLES = {
  paid: "border-success/30 bg-success-surface text-success-foreground",
  refunded: "border-warning/30 bg-warning-surface text-warning-foreground",
  nothing: "border-border bg-muted text-muted-foreground",
  partial: "border-warning/30 bg-warning-surface text-warning-foreground",
  pending: "border-border bg-muted text-muted-foreground",
  wallet: "border-info/30 bg-info-surface text-info-foreground",
  membership: "border-primary/30 bg-primary/10 text-primary",
  cod: "border-border bg-muted text-muted-foreground",
  unpaid: "border-danger/30 bg-danger-surface text-danger-foreground",
};

/*
 * The workflow steps are tenant-configured, but the canonical status keys
 * behind them are stable. Styling by key (rather than by fixed Stage 1..4)
 * means renaming or reordering a step keeps its familiar colour, and a new
 * delivery step does not inherit a random "stage 5" look.
 */
const STAGE_THEMES = {
  pending: {
    dot: "bg-warning",
    text: "text-warning-foreground",
    activeBg: "bg-warning-surface",
    activeBorder: "border-warning",
    hover: "hover:border-warning/40 hover:bg-muted",
    badge: "border-warning/30 bg-warning-surface text-warning-foreground",
    badgeActive: "border-warning bg-warning text-warning-foreground",
    arrow: "text-warning",
  },
  confirmed: {
    dot: "bg-primary",
    text: "text-primary",
    activeBg: "bg-primary/5",
    activeBorder: "border-primary",
    hover: "hover:border-primary/30 hover:bg-muted",
    badge: "border-primary/30 bg-primary/5 text-primary",
    badgeActive: "border-primary bg-primary text-primary-foreground",
    arrow: "text-primary",
  },
  preparing: {
    dot: "bg-info",
    text: "text-info-foreground",
    activeBg: "bg-info-surface",
    activeBorder: "border-info",
    hover: "hover:border-info/40 hover:bg-muted",
    badge: "border-info/30 bg-info-surface text-info-foreground",
    badgeActive: "border-info bg-info text-info-foreground",
    arrow: "text-info",
  },
  ready: {
    dot: "bg-primary",
    text: "text-primary",
    activeBg: "bg-primary/5",
    activeBorder: "border-primary",
    hover: "hover:border-primary/30 hover:bg-muted",
    badge: "border-primary/30 bg-primary/5 text-primary",
    badgeActive: "border-primary bg-primary text-primary-foreground",
    arrow: "text-primary",
  },
  in_transit: {
    dot: "bg-info",
    text: "text-info-foreground",
    activeBg: "bg-info-surface",
    activeBorder: "border-info",
    hover: "hover:border-info/40 hover:bg-muted",
    badge: "border-info/30 bg-info-surface text-info-foreground",
    badgeActive: "border-info bg-info text-info-foreground",
    arrow: "text-info",
  },
  delivered: {
    dot: "bg-success",
    text: "text-success-foreground",
    activeBg: "bg-success-surface",
    activeBorder: "border-success",
    hover: "hover:border-success/40 hover:bg-muted",
    badge: "border-success/30 bg-success-surface text-success-foreground",
    badgeActive: "border-success bg-success text-success-foreground",
    arrow: "text-success",
  },
  completed: {
    dot: "bg-success",
    text: "text-success-foreground",
    activeBg: "bg-success-surface",
    activeBorder: "border-success",
    hover: "hover:border-success/40 hover:bg-muted",
    badge: "border-success/30 bg-success-surface text-success-foreground",
    badgeActive: "border-success bg-success text-success-foreground",
    arrow: "text-success",
  },
  cancelled: {
    dot: "bg-danger",
    text: "text-danger-foreground",
    activeBg: "bg-danger-surface",
    activeBorder: "border-danger",
    hover: "hover:border-danger/40 hover:bg-muted",
    badge: "border-border bg-muted text-muted-foreground",
    badgeActive: "border-danger bg-danger text-danger-foreground",
    arrow: "text-danger",
  },
  orphan: {
    dot: "bg-muted-foreground/60",
    text: "text-muted-foreground",
    activeBg: "bg-muted",
    activeBorder: "border-border",
    hover: "hover:border-border hover:bg-muted",
    badge: "border-border bg-muted text-muted-foreground",
    badgeActive: "border-border bg-secondary text-secondary-foreground",
    arrow: "text-muted-foreground",
  },
};

const DEFAULT_STAGE_THEME = STAGE_THEMES.orphan;

const STAGE_HINTS = {
  pending: "Action needed: Confirm",
  confirmed: "Ready to prepare",
  preparing: "In progress",
  ready: "Ready for pickup/service",
  in_transit: "Out for delivery",
  delivered: "Awaiting completion",
  completed: "Delivered & checked out",
  cancelled: "Void or refunded",
  orphan: "Unclassified statuses",
};

/*
 * Old bookmarks used the fixed Stage 1..4 vocabulary. The workflow now has
 * separate steps, so map each legacy bucket onto the first still-visible step
 * it used to contain. That keeps deep links close to their original meaning
 * instead of dropping the visitor on the first step.
 */
const LEGACY_STAGE_FALLBACKS = {
  stage1: ["pending"],
  stage2: ["confirmed", "preparing"],
  stage3: ["ready", "in_transit", "delivered"],
  stage4: ["completed"],
};

function stageForLegacyKey(key, stages) {
  const candidates = LEGACY_STAGE_FALLBACKS[key];

  if (!candidates) return null;

  for (const candidate of candidates) {
    const match = stages.find((stage) => stage.key === candidate);

    if (match) return match.key;
  }

  return null;
}

/**
 * One row's payment state, plus the membership discount indicator when
 * one was granted. Purely presentational - the parent passes the record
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
        <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-success/30 bg-success-surface px-1.5 py-0.5 text-[10px] font-medium text-success dark:border-success dark:bg-success-surface/60 dark:text-success">
          <Crown className="h-2.5 w-2.5" />−{inr(membershipDiscount)}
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
 * Advisory staff-availability banner. Shows green when the slot is
 * clear, amber when there are reasons the staff member is busy or
 * unshifted (warn-and-allow - the caller chooses whether to save).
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
      <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-surface px-3 py-2 text-xs text-success">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Staff member is available at this time.
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs text-warning-foreground ${compact ? "" : ""}`}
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
        <div className="mt-1 text-[11px] text-warning-foreground/80">
          You can still save - this is a heads-up, not a block.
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
                <div className="flex min-w-0 items-center gap-2.5">
                  <ProfileCircle
                    name={customer.name}
                    phone={customer.phone}
                    className="h-8 w-8 text-[11px]"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {customer.name || "Unnamed customer"}
                    </div>

                    <div className="truncate text-xs text-muted-foreground">
                      {customer.phone || "No phone"}
                    </div>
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
  const view = searchParams.get("view");
  const legacyOrderId = searchParams.get("id");

  useEffect(() => {
    if (view === "pos" || !legacyOrderId) return;

    const params = new URLSearchParams(searchParams.toString());
    params.delete("id");
    params.delete("view");
    params.set("view", "pos");
    params.set("orderId", legacyOrderId);
    router.replace(`/business/orders?${params.toString()}`);
  }, [legacyOrderId, router, searchParams, view]);

  if (view === "pos" || legacyOrderId) {
    return <PosWorkspace orderIdOverride={legacyOrderId || undefined} />;
  }

  return <OrdersWorkspace />;
}

function OrdersWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [tenantTemplate, setTenantTemplate] = useState(null);

  /*
   * The tenant row as the list API returned it, kept whole so the status
   * workflow resolver can read the tenant's stored `orderStatusSettings`
   * (lib/order-status-config.js). `tenantTemplate` above already serves the
   * capability checks; this serves label resolution.
   */
  const [tenantInfo, setTenantInfo] = useState(null);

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

  /*
   * Opening a stage or switching type can start a second list request while
   * the first is still in flight. Only the newest response may write state;
   * otherwise a slow response for the previous tab can restore its stages
   * and counts after the user has already moved on.
   */
  const loadSequence = useRef(0);

  // Server-side pagination metadata.
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Header count: every record in the current date/search/outlet scope,
  // across both record types and every stage - not just the active tab.
  const [scopeTotal, setScopeTotal] = useState(0);

  // Per-type totals over every stage. The tab badges must not be derived
  // from the current page: the API only returns the active type, so the
  // inactive tab would always read zero.
  const [typeCounts, setTypeCounts] = useState({ order: 0, booking: 0 });

  // Per-stage totals from the API, so a tab badge is the whole stage rather
  // than however many of its records happened to land on this page. The
  // visible workflow steps (and their counts) arrive together in `serverStages`.
  const [serverStages, setServerStages] = useState(null);

  // Filter sheet and custom range picker. Consuming the sheet's controls one
  // at a time keeps mobile from stacking a box per filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateCustomMode, setDateCustomMode] = useState(false);
  const [rangeDraft, setRangeDraft] = useState({
    from: undefined,
    to: undefined,
  });

  // ============================================================
  // FILTERS (URL IS THE SOURCE OF TRUTH)
  // ============================================================

  // Declared up here rather than beside loadOrders: the filter block below
  // builds its query string from it, so it has to exist first.
  const outletId = useOutletStore((s) => s.outletId);

  /*
   * Every filter below is read straight off the query string so that a
   * refresh keeps the view, back/forward works, and a filtered view can be
   * bookmarked or shared. With no params the view is all time and opens on
   * the first workflow stage.
   */

  /*
   * "No filter" has to be representable in the URL, and a *missing* param
   * has to mean "use the default". Those are different things, so the
   * explicit `all` sentinel carries "no filter" and an absent param keeps
   * meaning the default (attention items).
   *
   * Prioritize orders/appointments needing attention across a wider window.
   */
  const isAllTime = searchParams.get("range") === "all";

  const dateFrom = isAllTime ? null : (searchParams.get("from") ?? null);

  const dateTo = isAllTime ? null : (searchParams.get("to") ?? null);

  const statusParam = searchParams.get("status");

  // Absent → the default. Present as "all" (or anything unrecognised) →
  // no status narrowing at all. Prioritize orders that need attention.
  const statusFilter =
    statusParam === null
      ? "pending,confirmed,preparing,ready,in_transit,delivered"
      : statusParam === "all"
        ? null
        : normalizeOrderStatus(statusParam);

  /*
   * Paid/unpaid pick for the toolbar select. Independent of `statusFilter`,
   * which is a record-STATUS filter (pending/confirmed/...); "paid" is a
   * payment state, not a status, so it gets its own URL param. Absent → all.
   */
  const payParam = searchParams.get("pay");

  const paymentFilter =
    payParam === "paid" || payParam === "unpaid" ? payParam : null;

  const searchTerm = searchParams.get("search") || "";

  const page = Math.max(Number(searchParams.get("page")) || 1, 1);

  const pageSize = Math.min(
    Math.max(Number(searchParams.get("limit")) || 25, 1),
    100,
  );

  const typeFilter = ["all", "order", "booking", "resource"].includes(
    searchParams.get("type"),
  )
    ? searchParams.get("type")
    : "all";

  /*
   * The open resource panel is URL-backed so a refresh lands on the same
   * resource's booking history instead of the full directory. The POS also
   * carries it through so its back button can return to this panel.
   */
  const returnResourceId = searchParams.get("resource") || "";

  /*
   * The stage tab is a real filter, not just a highlight - it is sent to the
   * API with the page number. Keeping it in the URL means pagination and
   * deep links describe the same view, and switching tabs resets to page 1
   * instead of landing on a page that does not exist for the new stage.
   *
   * The stage list comes from the tenant's workflow settings (via the API).
   * Until the first response arrives, resolve the same config locally so the
   * page has a sensible first-stage default instead of the old fixed Stage 1.
   */
  const resolvedStatusConfig = useMemo(
    () => resolveOrderStatusSettings(tenantInfo || {}),
    [tenantInfo],
  );

  const stages = useMemo(() => {
    if (serverStages?.length) return serverStages;

    const defs = withOrphanStage(
      buildStages(resolvedStatusConfig, kindForRecordType(typeFilter)),
    );
    const counts = Object.fromEntries(defs.map((stage) => [stage.key, 0]));
    const statusToStage = buildStageStatusMap(defs);

    for (const order of orders) {
      if (typeFilter !== "all" && getRecordKind(order) !== typeFilter) {
        continue;
      }

      const status = String(order.status || "")
        .trim()
        .toLowerCase();
      const key = statusToStage[status] || "orphan";

      counts[key] = (counts[key] || 0) + 1;
    }

    return defs.map((stage) => ({
      ...stage,
      count: counts[stage.key] || 0,
    }));
  }, [serverStages, resolvedStatusConfig, typeFilter, orders]);

  const stageParam = searchParams.get("stage");

  const stageKeys = useMemo(
    () => new Set(stages.map((stage) => stage.key)),
    [stages],
  );

  const defaultStage = stages[0]?.key || "pending";

  /*
   * A deep link to a step the tenant has since hidden/removed falls back to
   * the first visible step rather than showing an empty list. Legacy
   * stage1..stage4 links map onto the first matching modern step; the URL is
   * rewritten by the effect below once the server confirms the workflow.
   */
  const requestedStage = stageParam
    ? stageKeys.has(stageParam)
      ? stageParam
      : serverStages
        ? stageForLegacyKey(stageParam, stages)
        : stageParam
    : null;

  const activeStage = requestedStage || defaultStage;

  const activePreset = matchDatePreset(dateFrom, dateTo);

  const hasActiveFilters =
    Boolean(dateFrom || dateTo) ||
    Boolean(paymentFilter) ||
    (statusFilter &&
      statusFilter !==
        "pending,confirmed,preparing,ready,in_transit,delivered") ||
    Boolean(searchTerm);

  const listParams = useMemo(() => {
    const params = new URLSearchParams();

    if (outletId && outletId !== "all") {
      params.set("outletId", outletId);
    }

    /*
     * The zone to read offset-less timestamps in. Resolved inside the memo so
     * it is sampled the same way as the date window it belongs to - the two
     * have to describe one clock, and a memo that captured the offset hours
     * ago would quietly disagree with a freshly resolved "today".
     */
    const utcOffset = formatUtcOffset(browserUtcOffsetMinutes());

    if (utcOffset) params.set("tz", utcOffset);

    if (searchTerm) params.set("search", searchTerm);

    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    /*
     * The stage is the status filter now. `status` is still sent for
     * compatibility with direct API callers, but the server gives the
     * stage precedence - paginating a stage must not be narrowed again by
     * the attention-status default.
     */
    params.set("stage", activeStage);
    if (statusFilter) params.set("status", statusFilter);
    if (paymentFilter) params.set("pay", paymentFilter);
    if (typeFilter === "order" || typeFilter === "booking") {
      params.set("type", typeFilter);
    }
    params.set("page", String(page));
    params.set("limit", String(pageSize));

    return params.toString();
  }, [
    outletId,
    searchTerm,
    dateFrom,
    dateTo,
    statusFilter,
    paymentFilter,
    activeStage,
    typeFilter,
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
      // `range=all` - dropping from/to would let the default put today back.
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

  const setPaymentFilter = useCallback(
    (value) => {
      // "All payments" clears the param rather than sending a value, so the
      // URL stays clean - `pay` absent means unfiltered.
      applyFilters(
        { pay: value === "all" ? undefined : value, page: undefined },
        { replace: false },
      );
    },
    [applyFilters],
  );

  const setTypeFilter = useCallback(
    (value) => {
      if (value === typeFilter) {
        applyFilters({ type: value, page: undefined }, { replace: false });
        return;
      }

      /*
       * The two record kinds have different workflows, so the current stage
       * key and cached stage tabs belong to the old kind. Clearing both lets
       * the next response pick the first step of the new kind instead of
       * keeping a stage that may not exist (or means something else) there.
       */
      setServerStages(null);

      applyFilters(
        { type: value, stage: undefined, page: undefined },
        { replace: false },
      );
    },
    [applyFilters, typeFilter],
  );

  const setActiveStage = useCallback(
    (value) => {
      // The first visible step is the default and does not need a URL param.
      applyFilters(
        {
          stage: value === defaultStage ? undefined : value,
          page: undefined,
        },
        { replace: false },
      );
    },
    [applyFilters, defaultStage],
  );

  /*
   * A saved link can point at a step this tenant has since hidden, renamed
   * away, or expressed in the old stage1..stage4 vocabulary. Rewrite it to
   * the modern key so a refresh does not keep sending the stale value.
   */
  useEffect(() => {
    if (!serverStages?.length) return;

    const requested = searchParams.get("stage");

    if (!requested || serverStages.some((stage) => stage.key === requested)) {
      return;
    }

    const mapped = stageForLegacyKey(requested, serverStages);

    applyFilters(
      { stage: !mapped || mapped === defaultStage ? undefined : mapped },
      { replace: true },
    );
  }, [serverStages, searchParams, applyFilters, defaultStage]);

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
    // Reset to the page's real defaults: all time, all payments, first stage.
    // Leaving any of these behind made "Clear" only partly clear the view.
    setDateCustomMode(false);
    applyFilters(
      {
        range: undefined,
        from: undefined,
        to: undefined,
        status: undefined,
        search: undefined,
        pay: undefined,
        stage: undefined,
        page: undefined,
      },
      { replace: false },
    );
  }, [applyFilters]);

  // ============================================================
  // EDIT DRAFT STATE (items / status / payment)
  // ============================================================

  const [draftItems, setDraftItems] = useState([]);
  const [draftDeliveryFee, setDraftDeliveryFee] = useState(undefined);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftTrackingNote, setDraftTrackingNote] = useState("");
  const [draftPaymentType, setDraftPaymentType] = useState("");
  const [draftPaymentAmount, setDraftPaymentAmount] = useState(0);
  const [draftPaymentStatus, setDraftPaymentStatus] = useState("unpaid");
  const [orderSaving, setOrderSaving] = useState(false);

  /*
   * Staff-initiated wallet payment. Kept out of the record draft on
   * purpose: a draw moves real money in its own transaction, so it must
   * not ride along with a "Save changes" that also rewrites items and
   * status. Deliberately not persisted as draft state - the amount is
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
   * customer already holds money or credit in it - the grace period in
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
   * Server-computed membership preview for the in-progress items draft
   * (null when the draft matches the saved order). The discount is
   * scope-aware and capped by the member's balance, so it can only be
   * derived server-side - this mirrors what a save would persist.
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

  /*
   * The Teams & Staff feature. Assignment controls only make sense while it
   * is active; the server also only scopes a staff user's records while it
   * is on. Populated from /business/me, with the orders list payload as a
   * fallback so the controls are not gated on a second request.
   */
  const [teamsEnabled, setTeamsEnabled] = useState(false);

  // Whether the Resources feature is enabled for this tenant.
  const [resourcesEnabled, setResourcesEnabled] = useState(false);

  // Whether the Resources feature is enabled for this tenant.
  // Active staff list ({ id, name }) for assignment dropdowns.
  const [staffList, setStaffList] = useState([]);

  // Whether the Resources feature is enabled for this tenant.
  // Bookable resources (tables, rooms, beds…) for the booking dropdown.
  const [resourceList, setResourceList] = useState([]);

  // Virtual directory entry for bookings that have no resource link.
  const [unmappedResource, setUnmappedResource] = useState(null);

  // Resource-first view: the resource whose bookings are open, and the
  // bookings fetched for it. Kept separate from `resourceList` because the
  // inline detail panel loads the full history on demand while the cards
  // only carry today's/total counts.
  const [selectedResource, setSelectedResource] = useState(null);
  const [resourceBookings, setResourceBookings] = useState([]);
  const [resourceBookingsOpen, setResourceBookingsOpen] = useState(false);
  const [resourceBookingsLoading, setResourceBookingsLoading] = useState(false);
  const [resourceBookingView, setResourceBookingView] = useState("all");

  /*
   * Workflow-step filter inside the resource detail panel. Null shows
   * every booking; a stage key (pending, confirmed, …) narrows the
   * panel's list exactly the way the top tabs' step cards do.
   */
  const [resourceStageFilter, setResourceStageFilter] = useState(null);

  /*
   * The resource panel reuses the main listing's filter vocabulary, applied
   * client-side to the bookings already loaded for the open resource:
   * date-window preset + custom range, paid/unpaid, and the same search
   * (record id / customer name / phone). Each filter resets the panel's
   * own pager, which is client-side because the dataset is small.
   */
  const [resourceSearch, setResourceSearch] = useState("");
  const [resourcePay, setResourcePay] = useState("all");
  const [resourceDateRange, setResourceDateRange] = useState(null);
  const [resourceFiltersOpen, setResourceFiltersOpen] = useState(false);
  const [resourceBookingFiltersOpen, setResourceBookingFiltersOpen] =
    useState(false);
  const [resourceDateCustomMode, setResourceDateCustomMode] =
    useState(false);
  const [resourceRangeDraft, setResourceRangeDraft] = useState({
    from: undefined,
    to: undefined,
  });
  const [resourcePage, setResourcePage] = useState(1);
  const [resourcePageSize, setResourcePageSize] = useState(25);

  useEffect(() => {
    if (!filtersOpen && !resourceFiltersOpen && !resourceBookingFiltersOpen) {
      return undefined;
    }

    /*
     * Wheel, touchmove and scroll are all continuous events to React, so a
     * plain setState can sit in the scheduler for a frame or two while the
     * page is being scrolled - the sheet then floats over the list and only
     * disappears once the gesture settles. flushSync unmounts it on the same
     * event, which is what "close on scroll" has to look like.
     */
    const closeOpenFilters = () => {
      flushSync(() => {
        setFiltersOpen(false);
        setResourceFiltersOpen(false);
        setResourceBookingFiltersOpen(false);
      });
    };

    // A gesture that starts inside one of the portalled panels is the panel's
    // own scrolling (or a select list opened from it) - the page is not moving
    // and closing here would make the filter unusable on small screens.
    const isInsidePanel = (target) =>
      target instanceof Element &&
      Boolean(target.closest("[data-radix-popper-content-wrapper]"));

    const closeUnlessInsidePanel = (event) => {
      if (isInsidePanel(event.target)) {
        return;
      }

      closeOpenFilters();
    };

    // Window capture sees every scroll in the document, whether the page or an
    // inner container moved, without waiting for a scroll-end event.
    window.addEventListener("scroll", closeUnlessInsidePanel, true);
    window.addEventListener("wheel", closeUnlessInsidePanel, {
      passive: true,
      capture: true,
    });
    window.addEventListener("touchmove", closeUnlessInsidePanel, {
      passive: true,
      capture: true,
    });
    document.addEventListener("pointerdown", closeUnlessInsidePanel, true);

    return () => {
      window.removeEventListener("scroll", closeUnlessInsidePanel, true);
      window.removeEventListener("wheel", closeUnlessInsidePanel, true);
      window.removeEventListener("touchmove", closeUnlessInsidePanel, true);
      document.removeEventListener("pointerdown", closeUnlessInsidePanel, true);
    };
  }, [filtersOpen, resourceFiltersOpen, resourceBookingFiltersOpen]);

  /*
   * Per-resource detail panel tabs. "bookings" renders the grouped list
   * with the All / Upcoming / Past filter; "calendar" renders this
   * resource's own month grid with a selected-day breakdown - the same
   * two views the old site-wide tabs offered, now scoped to one resource
   * because bookings are owned by resources.
   */
  const [resourceDetailTab, setResourceDetailTab] = useState("bookings");

  const [resourceCalendarMonth, setResourceCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  const [resourceCalendarDate, setResourceCalendarDate] = useState(() =>
    getDateKey(new Date()),
  );

  const [resourceQuery, setResourceQuery] = useState("");
  const [resourceFloorFilter, setResourceFloorFilter] = useState("all");
  const [resourceTypeFilter, setResourceTypeFilter] = useState("all");
  const [resourceStatusFilter, setResourceStatusFilter] = useState("all");
  const [resourceSort, setResourceSort] = useState("name");
  const resourceDetailRef = useRef(null);

  // Live occupancy clock for the resource cards ("Reserved now", "Open").
  const [resourceNow, setResourceNow] = useState(() => new Date());

  // Customer directory search (create + edit customer picker).
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState([]);
  const [customerSearching, setCustomerSearching] = useState(false);
  const [customerPickerFor, setCustomerPickerFor] = useState(null); // "create" | "edit"
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);

  // Selected staff member on the create form / detail draft.
  const [createStaffId, setCreateStaffId] = useState("");
  const [draftStaffId, setDraftStaffId] = useState("");

  // Resources chosen on the create form / detail draft (bookings only).
  // A booking may reserve several resources at once.
  const [createResourceIds, setCreateResourceIds] = useState([]);
  const [draftResourceIds, setDraftResourceIds] = useState([]);

  // Linked customer id (create form) + availability advisory.
  const [createCustomerId, setCreateCustomerId] = useState(null);
  const [draftCustomerId, setDraftCustomerId] = useState(null);
  const [createAvailability, setCreateAvailability] = useState(null);
  const [draftAvailability, setDraftAvailability] = useState(null);
  const [availabilityChecking, setAvailabilityChecking] = useState(false);

  /*
   * The customer the payment rail reads money for: the DRAFT link, not the
   * stored one.
   *
   * Picking someone in the directory fills the link banner immediately,
   * but the record is only linked server-side once the phone is saved, so
   * reading `selectedOrder.customerId` left the rail contradicting the
   * banner right above it - "Link a customer to this record first", ₹0
   * balance, no draw button, on a record it had just been told was linked
   * to RAJ. Every other part of the link is already draft-reactive (the
   * membership fetch keys on `draftCustomerId`, the discount preview on
   * the draft phone); this is the one that was left on the saved id.
   *
   * Falls back to the stored link so clearing the draft does not blank a
   * record that is still linked on the server - the unlink button only
   * clears the draft, and an unchanged phone leaves `customerId` alone.
   */
  const paymentCustomerId =
    draftCustomerId || selectedOrder?.customerId || null;

  /*
   * The pot this record is being settled from, as the owner currently sees
   * it - the draft, not the stored `paymentSource`.
   *
   * Declared at component scope because the membership discount now depends
   * on it from an effect, and the detail view reads this same value rather
   * than re-deriving it. One pot, one meaning, so the discount can never be
   * automatic under one derivation and manual under another.
   */
  const chosenPaymentPot = normalizePaymentSource(draftPaymentSource);

  /*
   * POS membership consent - opt-in off by default. When a linked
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
  const [draftCustomerMembership, setDraftCustomerMembership] = useState(null);

  /*
   * Which customer's run is currently in `draftCustomerMembership`.
   *
   * The membership fetch is async, so for a moment after linking a customer
   * the answer is "not yet", and `draftCustomerMembership === null` cannot
   * tell that apart from "this customer has no membership" - two completely
   * different situations that must not be allowed to look the same. Without
   * this marker, a save landing inside that window reads the missing run as
   * "no discount" and withdraws one the record already had.
   *
   * An id rather than a boolean, and for the reason `draftsSeededFor` is one:
   * re-linking swaps the customer without an intervening `false`, so a plain
   * "have we loaded" flag would still read true from the previous customer.
   * Comparing ids makes a stale answer impossible to mistake for a fresh one.
   */
  const [draftMembershipFor, setDraftMembershipFor] = useState(null);

  /*
   * THE MEMBERSHIP DISCOUNT IS A FUNCTION OF THE CHOSEN WALLET. Not a toggle.
   *
   * This was state plus an effect, and the effect was the bug: it fired on a
   * dependency list that could not see the thing it was actually gating on,
   * so choosing the membership wallet left the discount OFF (and the record
   * re-priced at full price while the UI showed it selected), while choosing
   * any other wallet left the owner free to tick a discount the pot had no
   * claim to. Both directions were wrong, and both came from the same cause
   * - deriving a value that is already a pure function of state, by way of a
   * second piece of state that has to be kept in sync with the first.
   *
   * So there is now one rule, read in one place:
   *
   *   membership wallet chosen  → the discount is ON  (locked, not a choice)
   *   any other wallet chosen   → the discount is OFF
   *
   * The gate is the run having actually ARRIVED, not merely the id being
   * known: the fetch is async, and deriving "off" from a run that has not
   * answered would withdraw a discount the record already carries. So an
   * unresolved fetch falls through to the stored value rather than to false.
   *
   * `canEditMembership` keeps a settled record out of it. A completed or
   * cancelled record carries its discount as a stored fact and is not
   * re-derivable - the server refuses a consent change there, so offering
   * one the save cannot send would be a control that silently does nothing.
   *
   * Consequences, stated rather than discovered:
   *
   *   - A member paying cash does NOT get the discount. That was the
   *     opposite of the earlier rule here, and it is a real change: this is
   *     the membership's benefit being spent as a discount only when the
   *     member settles from the membership itself.
   *   - Picking a non-membership wallet on a record whose discount is
   *     already stored makes `consentChanged` true, so the next save
   *     withdraws it and the bill re-prices UP. The row below says so, with
   *     the rupee figure, before the save - not after.
   *
   * While the run is still in flight there is no opinion to derive from, so
   * the STORED value stands rather than defaulting to off. Deriving "off"
   * from a fetch that has not answered would make every save inside that
   * window withdraw the discount - the same class of bug as the one this
   * replaced, just with the network in the wrong role.
   */
  const draftMembershipResolved =
    Boolean(draftCustomerId) && draftMembershipFor === String(draftCustomerId);

  const membershipDiscountOn = draftMembershipResolved
    ? chosenPaymentPot === "membership" &&
      Boolean(draftCustomerMembership) &&
      canEditMembership(selectedOrder)
    : selectedOrder?.membershipApplied === true;

  // Detail-view activity timeline.
  const [historyEvents, setHistoryEvents] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  /*
   * Which record the drafts currently belong to, published by the re-seed
   * effect below once it has written them.
   *
   * Effects run in declaration order, so on the commit that opens a different
   * record this effect runs BEFORE the re-seed has written anything - and an
   * effect later in that same commit still reads the PREVIOUS record's drafts.
   * Anything that has to reason about a whole bill therefore needs to know
   * whether the drafts it can see belong to the open record yet, and that is
   * not something it can infer from the values themselves: a settled previous
   * record and a settled new one look identical. Publishing the id is the
   * honest signal, and it costs one render on record open.
   */
  const [draftsSeededFor, setDraftsSeededFor] = useState(null);

  useEffect(() => {
    if (!selectedOrder) {
      setDraftsSeededFor(null);

      return;
    }

    const customerData = selectedOrder.customer || {};

    setDraftItems(
      Array.isArray(selectedOrder.items)
        ? selectedOrder.items.map((item) => ({ ...item }))
        : [],
    );
    setDraftDeliveryFee(selectedOrder.deliveryFee);
    setDraftStatus(selectedOrder.status || "pending");
    setDraftTrackingNote(selectedOrder.trackingNote || "");
    setDraftPaymentType(selectedOrder.paymentType || "");
    setDraftPaymentAmount(Number(selectedOrder.paymentAmount || 0));
    setDraftPaymentStatus(selectedOrder.paymentStatus || "unpaid");
    setDraftPaymentSource(normalizePaymentSource(selectedOrder.paymentSource));
    setDraftStaffId(selectedOrder.assignedStaffId || "");
    setDraftCustomerId(selectedOrder.customerId || null);
    setDraftResourceIds(
      Array.isArray(selectedOrder.resourceIds) &&
        selectedOrder.resourceIds.length > 0
        ? selectedOrder.resourceIds
        : selectedOrder.resourceId
          ? [selectedOrder.resourceId]
          : [],
    );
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

    /*
     * `draftCustomerMembership` is deliberately NOT cleared here.
     *
     * The membership run belongs to the CUSTOMER, not to the record, and the
     * fetch above is keyed on `draftCustomerId` alone. Clearing it on a record
     * swap therefore wiped the run without ever causing a refetch, because the
     * customer did not change - and the run stayed null until the page was
     * reloaded.
     *
     * That was survivable while the discount was separate state seeded off the
     * order. It is not survivable now that the discount is DERIVED from this
     * run, because a null run derives "no discount": the bill re-prices upward
     * by the discount, `amountDue` climbs back above zero, the bill stops
     * reading settled, and the record can never auto-complete - leaving a
     * paid record stuck on `pending` with a cancelled invoice. Observed doing
     * exactly that: a ₹149 membership draw, the discount withdrawn twelve
     * seconds later by nothing the owner touched, and no completion.
     *
     * The only thing that clears it is the membership fetch's `!draftCustomerId`
     * branch - a record with no linked customer has no run to speak of. That
     * branch used to be reachable by unlinking; it is not any more, because the
     * link is permanent. It still fires for records that never had a customer,
     * which is why it stays.
     */

    // Last, and only now: the drafts above belong to this record. Stored as a
    // string so it compares directly against the ids consumers derive.
    setDraftsSeededFor(String(selectedOrder.id));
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
   * at creation. Keyed on the linked id alone, so opening a record and
   * re-linking a different customer both resolve here.
   */
  useEffect(() => {
    if (!draftCustomerId) {
      setDraftCustomerMembership(null);
      setDraftMembershipFor(null);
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
        if (cancelled) return;

        setDraftCustomerMembership(data?.membership || null);
        setDraftMembershipFor(String(draftCustomerId));
      })
      .catch(() => {
        if (cancelled) return;

        setDraftCustomerMembership(null);
        setDraftMembershipFor(String(draftCustomerId));
      });

    return () => {
      cancelled = true;
    };
  }, [draftCustomerId]);

  // Load the tenant's catalog once for the searchable item picker.
  useEffect(() => {
    /*
     * Staff who only have orders access still need this page - they are
     * assigned records and must be able to read them. The item picker is a
     * products feature, though, and fetching it without `products:read`
     * only produces a 403 in the console. Wait for the effective user, and
     * skip the catalog entirely when the permission is not granted.
     */
    if (!me) return;

    if (!hasPermission(me, "products", "read")) {
      setCatalogProducts([]);
      setCatalogCategories([]);
      return;
    }

    let cancelled = false;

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

        if (cancelled) return;

        setCatalogProducts(data.products || []);
        setCatalogCategories(data.categories || []);
      } catch (error) {
        if (!cancelled) console.error("Catalog loading error:", error);
      }
    };

    loadCatalog();

    return () => {
      cancelled = true;
    };
  }, [me]);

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

          const modules = Array.isArray(meData.tenant?.enabledModules)
            ? meData.tenant.enabledModules
            : Array.isArray(meData.business?.enabledModules)
              ? meData.business.enabledModules
              : [];

          setTeamsEnabled(modules.includes("teams"));
          setResourcesEnabled(modules.includes("resources"));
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

  // Bookable resources for the Table / spot dropdown (bookings) and the
  // Resources tab. Re-read when the tab changes so occupancy and counts
  // include bookings saved from POS during this session.
  const loadResources = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/resources", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();

      setResourceList(
        res.ok && Array.isArray(data.resources) ? data.resources : [],
      );
      setUnmappedResource(res.ok && data.unmapped ? data.unmapped : null);
    } catch {
      setResourceList([]);
      setUnmappedResource(null);
    }
  }, []);

  useEffect(() => {
    if (typeFilter === "resource") {
      setResourceNow(new Date());
    }

    loadResources();
  }, [typeFilter, loadResources]);

  useEffect(() => {
    const timer = setInterval(() => setResourceNow(new Date()), 30_000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!resourceBookingsOpen) return;

    const timer = setTimeout(() => {
      resourceDetailRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);

    return () => clearTimeout(timer);
  }, [resourceBookingsOpen, selectedResource?.id]);

  /*
   * Only owners / managers / super admins can assign staff, and only while
   * the Teams & Staff feature is active. With the feature off there is no
   * roster to assign to and the server leaves record visibility unscoped.
   */
  const canAssignStaff =
    teamsEnabled && ["owner", "manager", "super_admin"].includes(me?.role);

  const canCreateOrders =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "orders", "create");

  const canEditOrders =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "orders", "edit");

  const canReadOrders =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "orders", "read");

  const canReadProducts =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "products", "read");

  const canEditResources =
    ["owner", "manager", "super_admin"].includes(me?.role) ||
    canAccess(me?.permissions, "resources", "edit");

  const canUsePos =
    canReadOrders && canCreateOrders && canEditOrders && canReadProducts;

  /*
   * The tenant's resolved status workflows (lib/order-status-config.js):
   * per-business-type steps, renamed / hidden / reordered from Settings.
   * Undefined until the first list load resolves, but every consumer
   * guards on it and falls back to canonical labels, so the first paint
   * is never blocked on it.
   */
  const statusConfig = useMemo(
    () => resolveOrderStatusSettings(tenantInfo),
    [tenantInfo],
  );

  /*
   * The filter dropdown lists the workflow the ACTIVE TAB runs, labeled the
   * way Settings named it. The Bookings tab speaks the "bookings" workflow
   * (Requested → Confirmed → …), service templates (salon / spa / gym) run
   * no order workflow so their filter speaks bookings too, and everything
   * else speaks the orders workflow. The stage `status` request param stays
   * in sync with the same kind the stepper cards resolve.
   */
  const filterStatusOptions =
    statusOptionsForKind(
      statusConfig,
      typeFilter === "booking"
        ? "bookings"
        : supportsOrders(tenantTemplate)
          ? "orders"
          : "bookings",
    ) || [];

  /*
   * Options for one open record's dropdown: its own workflow kind. Every
   * enabled step is offered regardless of the record mode, so an owner can
   * move a pickup/dine-in order into in-transit/delivered too. The server
   * still validates every canonical key, so a stale filter can never
   * strangle a save - see the invariant in lib/order-status-config.js.
   *
   * A status hidden after the record was raised is added as a disabled
   * current value; otherwise the native select would render blank.
   */
  const recordStatusKind = selectedOrder
    ? getRecordKind(selectedOrder) === "booking"
      ? "bookings"
      : "orders"
    : "orders";
  const recordStatusOptions = withCurrentStatusOption(
    (selectedOrder && statusOptionsForKind(statusConfig, recordStatusKind)) ||
      [],
    statusConfig,
    recordStatusKind,
    draftStatus || selectedOrder?.status,
  );

  const posParams = new URLSearchParams(searchParams.toString());
  posParams.set("view", "pos");
  // The button's whole point is starting a bill, so the register is told
  // to land with the Add customer dialog already open.
  posParams.set("newOrder", "1");
  const posHref = `/business/orders?${posParams.toString()}`;

  /* --------------------------------------------------------
     SETTLED RECORDS ARE READ-ONLY

     One flag behind every lock on this screen. `completed` and `cancelled`
     have issued an invoice, deducted stock and moved money out of a
     wallet, so nothing about the record can change afterwards - the items,
     the customer, the schedule, the price, all of it.

     It reads the STORED status, not `draftStatus`, deliberately. The draft
     is what the owner is editing, so trusting it would mean a status that
     has merely been typed is treated as a fact about the record, and the
     locks would flicker on and off while typing. The PATCH route refuses
     the same writes server-side, so this is the visible half of one rule
     rather than the only half.
  -------------------------------------------------------- */

  const recordLocked = Boolean(selectedOrder) && !canEditRecord(selectedOrder);

  /*
   * Read-only access is not the same thing as a settled record. A staff
   * member can be assigned a record with `orders:read` only; they must be
   * able to open it, but every mutation - items, status, payment, staff
   * assignment - has to be inert. Keep the two reasons separate so the
   * copy can say "view-only" instead of pretending a live order is paid
   * or completed.
   */
  const viewOnlyRecord = Boolean(selectedOrder) && !canEditOrders;

  const recordReadOnly = recordLocked || viewOnlyRecord;

  const staffNameById = (staffId) => {
    if (!staffId) return null;

    const member = staffList.find((candidate) => candidate.id === staffId);

    if (member) return member.name;

    /*
     * The owner is a legitimate assignee - the DEFAULT while the team has
     * no staff (see lib/assign-staff.js) - but /api/business/staff lists
     * only `staff` and `manager`, so the owner is never in `staffList`.
     * Without this fallback every owner-assigned record rendered as
     * "Unassigned" while actually holding someone.
     */
    if (me?.id === staffId) return me?.name || "Owner";

    return null;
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
    if (
      !createStaffId ||
      !createForm.scheduledAt ||
      /*
       * Advisory only against the roster the tenant actually has. The
       * owner - the default assignee while there is no staff yet, see
       * lib/assign-staff.js - and anyone who has since left the team are
       * not on that roster, so the check could only ever come back "No
       * shift covers this time": noise on every record of a new business
       * that has no shifts to be covered by.
       */
      !staffList.some((member) => member.id === createStaffId)
    ) {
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
  }, [createStaffId, createForm.scheduledAt, staffList]);

  // Advisory staff-availability check for the DETAIL draft (reschedule / reassign).
  useEffect(() => {
    if (
      !draftStaffId ||
      !draftScheduledAt ||
      // Same roster guard as the create form above.
      !staffList.some((member) => member.id === draftStaffId)
    ) {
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
  }, [draftStaffId, draftScheduledAt, selectedOrder?.id, staffList]);

  const removeDraftItem = (index) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index));
  };

  /*
   * The quantity is decided in the picker, at the moment the item is chosen,
   * so it arrives here rather than being corrected afterwards on the line.
   *
   * The variant and add-ons are decided there too, and arrive as `selection`:
   * the base price with the chosen options already folded into it, plus the
   * labels that qualify the name. They are stored on the line so the order
   * says what was sold, and re-prices correctly wherever it is read.
   */
  const addDraftItemFromCatalog = (product, qty = 1, selection = null) => {
    const basePrice = Number(product.discountPrice ?? product.price) || 0;

    setDraftItems((prev) => [
      ...prev,
      {
        name: product.name,
        unitPrice:
          selection?.unitPrice != null
            ? Number(selection.unitPrice)
            : basePrice,
        qty: Math.max(1, Math.trunc(Number(qty) || 1)),
        catalogId: product.id,
        ...(selection?.variantLabel
          ? { variantLabel: selection.variantLabel }
          : {}),
        ...(selection?.variantKey
          ? { variantKey: selection.variantKey }
          : {}),
        ...(Array.isArray(selection?.addons) && selection.addons.length > 0
          ? { addons: selection.addons }
          : {}),
        ...(selection?.cakeMessage
          ? { cakeMessage: selection.cakeMessage }
          : {}),
      },
    ]);
  };

  /*
   * Recalculate the membership discount as the items draft changes.
   *
   * Debounced so dragging a quantity doesn't fire a request per frame,
   * and skipped entirely when the draft still matches the saved order -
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
     * Changing the chosen wallet re-prices the record on its own, because
     * the wallet decides the discount - so an untouched item list can't
     * short-circuit the preview.
     */
    const consentChanged =
      (selectedOrder.membershipApplied === true) !== membershipDiscountOn;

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
            applyMembership: membershipDiscountOn,
            /*
             * Price against the member this save would link, not the one
             * currently stored - otherwise the estimate jumps the moment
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
        // Preview is a convenience - keep the stored figures on failure.
      }
    }, 400);

    return () => {
      cancelled = true;

      clearTimeout(timer);
    };
  }, [draftItems, membershipDiscountOn, draftCustomer?.phone, selectedOrder]);

  /*
   * The customer block a save would send, and whether to send it at all.
   *
   * Name and phone are read-only from the directory now, so on a linked record
   * this is a copy of what the directory already says and there is nothing for
   * the owner to get wrong. On an unlinked one it is whatever the record
   * happened to carry - which for a genuinely customerless booking may be
   * nothing at all, and an empty block is refused by the server.
   */
  const customerPayload = {
    ...draftCustomer,
    name: String(draftCustomer.name || "").trim(),
    phone: String(draftCustomer.phone || "").trim(),
  };

  const customerPayloadWorthSending = [
    customerPayload.name,
    customerPayload.phone,
    customerPayload.address,
    customerPayload.tableNumber,
    customerPayload.googleMapsUrl,
  ].some((value) => String(value ?? "").trim() !== "");

  /*
   * Can this save carry a membership consent?
   *
   * The record must be open AND actually point at a member - either one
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
    if (!selectedOrder || orderSaving) return false;

    setOrderSaving(true);

    try {
      const token = localStorage.getItem("indocia-token");
      const paymentMethodChanged =
        normalizePaymentSource(draftPaymentSource) !==
        normalizePaymentSource(selectedOrder?.paymentSource);

      const res = await fetch(`/api/business/orders/${selectedOrder.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          /*
           * A settled record is read-only, so its save carries nothing but
           * the money-bookkeeping fields. Sending the drafts anyway would
           * now be refused outright - and rightly: the server cannot tell
           * an untouched draft from a re-priced one, so it has to refuse
           * both.
           *
           * The Save button is hidden on a settled record rather than
           * disabled, so this is a belt-and-braces guard for the paths that
           * can still reach a save - the keyboard, a stale click.
           */
          ...(recordReadOnly
            ? {}
            : {
                items: draftItems.map((item) => ({
                  ...item,
                  name: String(item.name || "").trim(),
                  qty: Math.max(1, Number(item.qty) || 1),
                  unitPrice: Math.max(0, Number(item.unitPrice) || 0),
                })),
                /*
                 * Omitted entirely when there is nothing in it.
                 *
                 * The server refuses a customer block with no name and no
                 * phone - a sensible rule when the page used to let you type
                 * both. It is now a dead end instead: a record with no linked
                 * customer has no name field to fill and no way to reach one,
                 * so Save would bounce off that guard on a draft the owner
                 * never asked to be rejected.
                 *
                 * The test is "is any of this worth writing", not "does it
                 * have a customer in it" - a booking with a typed address and
                 * no customer still needs that address saved, and dropping the
                 * whole block on an empty name would throw it away.
                 */
                ...(customerPayloadWorthSending
                  ? { customer: customerPayload }
                  : {}),
                scheduledAt: fromLocalValue(draftScheduledAt),
                // Keep the first resource as the legacy primary id and
                // send the complete list for multi-resource bookings.
                resourceId: draftResourceIds[0] || null,
                resourceIds: draftResourceIds,
                // Delivery tracking link/note, shown on the customer's order.
                trackingNote: draftTrackingNote.trim() || null,
                paymentType: draftPaymentType,
                paymentAmount: Number(draftPaymentAmount) || 0,
                paymentSource: normalizePaymentSource(draftPaymentSource),
                // Only owners/managers may assign or clear staff.
                ...(canAssignStaff
                  ? { assignedStaffId: draftStaffId || null }
                  : {}),
              }),
          status: draftStatus,
          /*
           * A bill with nothing owing on it is paid whatever was previously
           * stored - a record the screen has just marked completed while
           * still reading "unpaid" is a contradiction every downstream
           * consumer has to resolve.
           *
           * The server derives the same thing after a wallet draw; this is
           * the save half. Both read the same figure (`amountDue`), so a
           * discount that covered the bill in full, a prepaid booking and a
           * fully-drawn wallet all land on `paid` the same way.
           */
          paymentStatus:
            !paymentMethodChanged && amountDue <= 0 && draftItems.length > 0
              ? "paid"
              : draftPaymentStatus,
          // Only sent while the record is still open and actually linked
          // to a member - the server refuses a consent change on a
          // completed/cancelled bill or an unlinked record.
          ...(canSubmitMembershipConsent
            ? { applyMembership: membershipDiscountOn }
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

      toast.success("Record updated");
      return true;
    } catch (error) {
      console.error("Order update error:", error);
      toast.error(error.message || "Failed to update record");
      return false;
    } finally {
      setOrderSaving(false);
    }
  };

  /* ============================================================
     WALLET PAYMENT (staff-initiated)
  ============================================================ */

  /*
   * Re-read both pots for a customer. Shared with the post-draw refresh,
   * because a draw moves the balance this screen is showing: the figure it
   * predicted is the PRE-draw one, and membership credit in particular is
   * capped server-side, so the remainder has to come back from the source
   * rather than be arithmetic-ed here.
   *
   * Returns the payload instead of applying it, so a caller that races
   * another request can drop a stale answer - which is the whole point of
   * the effect's `cancelled` flag below, and impossible once the fetch
   * owns the setters.
   */
  const fetchCustomerBalances = useCallback(async (customerId) => {
    if (!customerId) return null;

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/customers/${customerId}/wallet`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) return null;

      return await res.json();
    } catch {
      // Balance is an aid, not a blocker - the server re-checks it.
      return null;
    }
  }, []);

  const applyCustomerBalances = useCallback((data) => {
    if (!data) return;

    setWalletEnabled(Boolean(data.walletEnabled));

    setMembershipFeatureActive(Boolean(data.membershipEnabled));

    setWalletBalance(data.wallet ? Number(data.wallet.balance || 0) : null);

    setMembershipAvailable(
      data.wallet ? Number(data.wallet.membershipAvailable || 0) : 0,
    );
  }, []);

  /*
   * Load the linked customer's spendable balance whenever the record's link
   * changes.
   *
   * Keyed on `paymentCustomerId` - the DRAFT link - not the stored one, so
   * choosing someone in the directory resolves their balance, credit and
   * feature state straight away instead of leaving the rail describing a
   * link the screen has already announced. Relinking to a different
   * customer, and clearing the link, both land here too.
   *
   * The endpoint always returns the stored figures and reports feature state
   * alongside them, so a lapsed wallet still shows what the customer is owed.
   * Resetting the flags on every change matters: they describe the tenant,
   * but they arrive attached to a customer, so a record with no linked
   * customer must not leave the previous customer's figures behind.
   */
  useEffect(() => {
    const customerId = paymentCustomerId;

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
      const data = await fetchCustomerBalances(customerId);

      if (cancelled) return;

      applyCustomerBalances(data);
    })();

    return () => {
      cancelled = true;
    };
  }, [paymentCustomerId, fetchCustomerBalances, applyCustomerBalances]);

  /*
   * One action for both directions, and for either pot.
   *
   * The server caps the amount at the outstanding bill and at the pot's own
   * balance, so what is confirmed here is a ceiling, not the final figure -
   * the response says what was actually moved and that is what gets shown.
   *
   * `walletPot` names the balance to move. Membership credit used to be
   * reachable only by completing the record; it is now a pot like any other,
   * so a bill can be settled from credit while it is still open.
   *
   * `paymentSource` and `applyMembership` are OPTIONAL companions, and both
   * are sent for exactly one case: settling from the general wallet on a
   * record whose saved method is still membership.
   *
   * They have to travel WITH the draw rather than in a preceding save. The
   * server's general-wallet cap reserves the membership draw off the SAVED
   * `paymentSource`, so a record sitting on membership reserves its whole bill
   * against itself and caps the take to zero - and no save afterwards repairs a
   * draw that was already refused. Sending both here is also the only way the
   * cap and the re-priced total agree: withdrawing the discount raises the
   * bill, and a draw capped against the discounted figure would take ₹47 of a
   * ₹79 bill and leave ₹32 owing on a record the owner was told it had settled.
   */
  const moveWallet = async ({
    type,
    amount,
    pot = "wallet",
    paymentSource,
    applyMembership,
  }) => {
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
          isDraw
            ? {
                walletDraw: value,
                walletPot: pot,
                ...(paymentSource ? { paymentSource } : {}),
                ...(typeof applyMembership === "boolean"
                  ? { applyMembership }
                  : {}),
              }
            : { walletReturn: value },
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

      /*
       * A membership draw comes out of the run, not the wallet, so no
       * balanceAfter comes back with it - re-read both pots. This also
       * covers the general wallet, whose authoritative remaining balance is
       * only known once the transaction committed.
       */
      if (paymentCustomerId) {
        applyCustomerBalances(await fetchCustomerBalances(paymentCustomerId));
      }

      const moved = Number(data.wallet?.moved || value);

      const potLabel = pot === "membership" ? "membership wallet" : "wallet";

      /*
       * The server now derives paymentStatus from what the draw settled, so
       * the settled state is stated here rather than left to be noticed -
       * a silent status flip read as the payment not registering.
       */
      const settledStatus = String(
        updatedOrder?.paymentStatus || draftPaymentStatus,
      ).toLowerCase();

      const settledNote =
        settledStatus === "paid" ? " · bill fully covered" : "";

      if (data.wallet?.clamped) {
        toast.warning(
          `Applied ${inr(moved)} - less than the ${inr(value)} requested${settledNote}`,
        );
      } else {
        toast.success(
          isDraw
            ? `Paid ${inr(moved)} from ${potLabel}${settledNote}`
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

  /*
   * CONFIRMATION FOR ANY MOVEMENT OF MONEY.
   *
   * Every draw and every return routes through here rather than
   * window.confirm, which is not what the rest of the app asks about
   * anything irreversible - a native modal drops the app's own chrome,
   * cannot be styled, and on some platforms sits outside the window that
   * owns the record being edited. ConfirmDialog is the shared component
   * every other destructive action in this codebase already uses, and a
   * counter taking a customer's money should not be the one screen where
   * the pattern changes.
   *
   * The pending movement is held in state rather than bound to the button
   * that opened it, so the dialog renders from one place and the amount it
   * names is the amount that gets sent - the figure cannot drift between
   * the prompt and the PATCH.
   */
  const [walletConfirm, setWalletConfirm] = useState(null);

  const askWalletMove = ({
    title,
    message,
    confirmText,
    type,
    amount,
    pot,
    paymentSource,
    applyMembership,
  }) => {
    setWalletConfirm({
      title,
      message,
      confirmText,
      type,
      amount,
      pot,
      paymentSource,
      applyMembership,
    });
  };

  const closeWalletConfirm = () => setWalletConfirm(null);

  const confirmWalletMove = () => {
    const pending = walletConfirm;

    /*
     * Closed first: the dialog must not survive the request it authorised,
     * and moveWallet already guards on walletBusy so a double confirm
     * cannot double-draw.
     */
    setWalletConfirm(null);

    if (!pending) return;

    moveWallet({
      type: pending.type,
      amount: pending.amount,
      pot: pending.pot,
      paymentSource: pending.paymentSource,
      applyMembership: pending.applyMembership,
    });
  };

  /* ============================================================
     HARD RESET - put a settled record back to pending
     ============================================================

     The one way back out of `completed` or `cancelled`, and the only
     action on this screen that reverses something irreversible: money
     returns to a wallet, a membership run is rewound, an issued invoice
     is voided, stock goes back on the shelf, loyalty points are taken
     back and lifetime spend is given back.

     That list is why it is behind a dialog that names every one of them
     rather than a generic "are you sure", and why the server re-checks
     the role and the target status rather than trusting this button. The
     dialog is the explanation; the server is the guarantee.

     Deliberately NOT reachable by picking a different status. That used to
     be enough, and it fired all of the above silently on an ordinary save.
  */

  const [recordResetting, setRecordResetting] = useState(false);

  const [recordResetOpen, setRecordResetOpen] = useState(false);

  const closeRecordReset = () => setRecordResetOpen(false);

  const confirmRecordReset = async () => {
    setRecordResetOpen(false);

    if (!selectedOrder || recordResetting) return;

    setRecordResetting(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/orders/${selectedOrder.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        /*
         * Nothing but the flag and the target. The drafts are deliberately
         * not forwarded: a reset returns the record to pending, it does not
         * save whatever happened to be in the edit form, and sending them
         * would re-price the record on the very request meant to un-price it.
         *
         * `paymentStatus` goes back to unpaid because the reversal takes the
         * money with it - leaving "paid" on a pending record is the one piece
         * of state the server cannot infer, since it has no figure to derive
         * it from.
         */
        body: JSON.stringify({
          hardReset: true,
          status: DEFAULT_ORDER_STATUS,
          paymentStatus: "unpaid",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to reset record");
      }

      const updatedOrder = data.order;

      setOrders((prev) =>
        prev.map((order) =>
          order.id === updatedOrder?.id ? updatedOrder : order,
        ),
      );

      setSelectedOrder(updatedOrder);

      /*
       * Release the in-flight guard. A completion request that is still open
       * when the reset lands would write `completed` over the `pending` this
       * reset just asked for - its response replacing the record a moment
       * later, as if the reset had never happened. Clearing the flag cannot
       * stop that request, but it lets the next completion be decided on its
       * own.
       */
      setAutoCompleting(false);

      toast.success("Record reset to pending");
    } catch (error) {
      console.error("Record reset error:", error);
      toast.error(error.message || "Failed to reset record");
    } finally {
      setRecordResetting(false);
    }
  };

  // ============================================================
  // LOAD ORDERS
  // ============================================================

  const loadOrders = useCallback(
    async (showLoader = true) => {
      const requestId = loadSequence.current + 1;
      loadSequence.current = requestId;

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

        if (requestId !== loadSequence.current) return;

        if (!res.ok) {
          throw new Error(data.error || "Unable to load records");
        }

        const sortedOrders = (data.orders || []).slice().sort((a, b) => {
          const ta = new Date(a.createdAt || a.scheduledAt || 0).getTime();
          const tb = new Date(b.createdAt || b.scheduledAt || 0).getTime();
          return tb - ta;
        });
        const nextScopeTotal =
          data.scopeTotal ??
          (data.stageCounts
            ? Object.values(data.stageCounts).reduce(
                (sum, count) => sum + Number(count || 0),
                0,
              )
            : data.total);

        setOrders(sortedOrders);
        setTotal(Number(data.total || 0));
        setTotalPages(Math.max(Number(data.totalPages) || 1, 1));
        setScopeTotal(Number(nextScopeTotal || 0));
        setTypeCounts({
          order: Number(data.typeCounts?.order || 0),
          booking: Number(data.typeCounts?.booking || 0),
        });
        setServerStages(data.stages || null);
        setTenantTemplate(data.tenant?.template || null);
        setTenantInfo(data.tenant || null);
        setTenantSlug(data.tenant?.slug || null);
        setServerAccess(data.access || null);

        if (typeof data.teamsEnabled === "boolean") {
          setTeamsEnabled(data.teamsEnabled);
        }
      } catch (error) {
        if (requestId === loadSequence.current) {
          console.error("Orders loading error:", error);
        }
      } finally {
        if (requestId === loadSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [listParams],
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  /*
   * Live auto-refresh: the tab line promises it, so the list delivers it -
   * a silent reload every 30 seconds. Silent means no full-screen loader,
   * no churn while the owner is inside a record's drafts (the detail view
   * reconciles on save), and no fetches while the tab is hidden. The
   * request-id guard inside loadOrders already drops stale responses, so
   * a slow poll can never race a filter change.
   */
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (selectedOrder || loading || refreshing) return;

      loadOrders(false);
    }, 10000);

    return () => window.clearInterval(timer);
  }, [loadOrders, selectedOrder, loading, refreshing]);

  /*
   * A filter change can leave the user on a page number that no longer
   * exists (e.g. was on page 9, now 2 pages of results). Nudge back to the
   * last real page rather than showing an empty list.
   */
  useEffect(() => {
    if (loading) return;

    if (page > totalPages) {
      applyFilters({ page: totalPages > 1 ? String(totalPages) : undefined });
    }
  }, [loading, page, totalPages, applyFilters]);

  // ============================================================
  // CLOSE DETAILS
  // ============================================================

  /*
   * Opening and closing a record must preserve the active filters - the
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
   * identically - a divergence would let the server grandfather a tenant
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
  // STAGE MAPPING
  // ============================================================

  /*
   * Counts for the stage cards. The API's `stages` array carries one count
   * per visible step for the active type, already scoped to the outlet,
   * search and (deliberately) not the drill-down date/payment filters. The
   * fallback in `stages` above covers the first render before that response.
   */
  const stageCounts = useMemo(
    () =>
      Object.fromEntries(
        stages.map((stage) => [stage.key, Number(stage.count || 0)]),
      ),
    [stages],
  );

  // The non-terminal steps that make up a record's progress rail. Completed,
  // cancelled and orphan are outcomes, not steps, so they are excluded.
  const workflowStages = useMemo(
    () => stages.filter((stage) => !stage.terminal && !stage.orphan),
    [stages],
  );

  const getStageActionHint = (status) => {
    const s = String(status || "").toLowerCase();
    if (s === "pending") return "Action needed: Confirm";
    if (s === "confirmed") return "Ready to prepare";
    if (s === "preparing") return "In progress";
    if (s === "ready") return "Ready for pickup/service";
    if (s === "in_transit") return "Out for delivery";
    if (s === "delivered") return "Awaiting completion";
    if (s === "completed") return "Delivered & checked out";
    if (s === "cancelled") return "Void or refunded";
    if (["on_hold", "hold"].includes(s)) return "On hold";
    if (["processing", "in_progress"].includes(s)) return "In progress";
    if (["out_for_delivery", "dispatched"].includes(s))
      return "Out for delivery";
    if (["awaiting", "review"].includes(s)) return "Needs review";
    return "Other status";
  };

  // ============================================================
  // COUNTS
  // ============================================================

  /*
   * Only the server knows the true per-type totals now that the list is
   * filtered and paginated - deriving them from the loaded page would report
   * "Orders 25" for a page of 25. The type buttons therefore use the API's
   * `typeCounts`, and the header uses `scopeTotal`; both cover every stage
   * and ignore the stage/date/payment drill-down.
   */
  const isSalon = isServiceTemplate(tenantTemplate);
  const recordCaps = getRecordCapabilities(tenantTemplate);

  /*
   * A resource booking only makes sense where the tenant supports
   * bookings at all. Services always book; other templates opt in via
   * `hasBookings`, which is the same gate the create dialog uses.
   */
  const canCreateResourceBookings =
    canCreateOrders && (recordCaps.isService || recordCaps.hasBookings);

  /*
   * What the page is allowed to show. The server already resolved this
   * (template capability + `bookings` activation + grandfather count), so
   * consume its verdict rather than re-deriving it from the loaded page,
   * which would call a grandfathered tenant "locked" whenever their
   * bookings fell outside the current filter.
   */
  const access = serverAccess ?? getRecordAccess({ template: tenantTemplate });

  const orderLabel = isSalon ? "Service Orders" : "Orders";

  /*
   * The record count and its one-line description used to sit in a card
   * on this page; now the shared header carries them as the subtitle
   * under "Orders". Publish on every change, clear on the way out so
   * other pages don't inherit a stale count.
   */
  useEffect(() => {
    const detail = {
      count: loading ? "…" : Number(scopeTotal || 0).toLocaleString("en-IN"),
    };

    window.__forkkitSubtitle = detail;

    window.dispatchEvent(new CustomEvent("forkkit:subtitle", { detail }));
  }, [loading, scopeTotal]);

  useEffect(
    () => () => {
      window.__forkkitSubtitle = null;

      window.dispatchEvent(
        new CustomEvent("forkkit:subtitle", { detail: null }),
      );
    },
    [],
  );

  /*
   * Land the owner on the segment that has content.
   *
   * A locked tenant defaults to Orders, never Bookings: their orders are
   * fully available and the booking segment would open on an upsell,
   * which reads as an error state on arrival. Appointment-only businesses
   * have no orders to fall back to, so they still default to bookings -
   * and for those the lock is the whole page, so the upsell is honest.
   */
  useEffect(() => {
    if (!tenantTemplate) return;

    /*
     * Only choose a default segment when the URL has not named one. An
     * explicit `type=all` must survive - otherwise clicking All is undone
     * on the next render, which also means "all orders + bookings" can
     * never be viewed at once.
     */
    if (searchParams.get("type") === typeFilter) return;

    if (!access.hasOrders && access.supportsBookings) {
      setTypeFilter("all");
    } else if (
      !access.supportsBookings ||
      !access.bookingAvailable ||
      access.hasOrders
    ) {
      setTypeFilter("order");
    }
  }, [
    searchParams,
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

  /*
   * Modes that produce a BOOKING record (reservation/appointment) rather
   * than an order. Shared by the create form's gating and the submit
   * validation so they can never disagree about what needs a schedule.
   */
  const bookingModes = ["booking", "appointment", "reservation"];

  /*
   * Modes that produce an ORDER record rather than a booking: the location
   * fields in the customer section (address + table / spot) are offered for
   * these, while bookings only get the table / spot picker.
   */
  const orderModes = ["pickup", "delivery", "dine-in"];

  const resourceNamesForIds = (ids) =>
    (Array.isArray(ids) ? ids : [])
      .map((id) => resourceList.find((resource) => resource.id === id)?.name)
      .filter(Boolean)
      .join(", ");

  const resourceLabelFor = (order) => {
    const ids =
      Array.isArray(order?.resourceIds) && order.resourceIds.length > 0
        ? order.resourceIds
        : order?.resourceId
          ? [order.resourceId]
          : [];
    const names = resourceNamesForIds(ids);

    return names || String(order?.customer?.tableNumber || "").trim();
  };

  const openCreateDialog = () => {
    setCreateForm({
      customer: { name: "", phone: "", address: "", tableNumber: "" },
      mode: recordCaps.isService ? "appointment" : "pickup",
      scheduledAt: "",
      notes: "",
      items: [],
    });

    setCreateCustomerId(null);
    setCreateCustomerMembership(null);
    setUseCreateMembership(false);
    setCreateStaffId("");
    setCreateResourceIds([]);
    setCreateAvailability(null);
    setCustomerQuery("");
    setCustomerResults([]);

    setCreateOpen(true);
  };

  /**
   * Open the create form already pointed at a resource. The form still
   * lets the owner pick the customer, time and optional service/items;
   * the booking is linked to the resource before it opens.
   */
  const openCreateBookingForResource = (resource) => {
    openCreateDialog();

    setCreateForm((prev) => ({
      ...prev,
      mode: recordCaps.isService ? "appointment" : "booking",
      customer: {
        ...prev.customer,
        tableNumber: resource?.name || "",
      },
    }));

    setCreateResourceIds(resource?.id ? [resource.id] : []);
  };

  /**
   * Handle a customer selected from the directory picker - either on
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
          ...prev.customer,
          name: customer.name || "",
          phone: customer.phone || "",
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
      /*
       * Address is deliberately NOT overwritten.
       *
       * Both branches used to blank it, because the directory search
       * projection doesn't return one - there is no address column on
       * `customers` at all. But the address on an order is the booking's
       * location (where the service happens, where the customer is going),
       * not the customer's home, so re-linking the customer had nothing to
       * do with it. "Change link" silently wiped a typed-in location, and
       * the wipe persisted on the next save.
       *
       * `...prev` keeps it, alongside tableNumber and googleMapsUrl, which
       * are order-scoped for the same reason.
       */
      setDraftCustomer((prev) => ({
        ...prev,
        name: customer.name || "",
        phone: customer.phone || "",
      }));
      setDraftCustomerId(customer.id);
      setDraftAvailability(null);
      /*
       * Nothing to reset here any more. The discount used to be consent that
       * had to be explicitly withdrawn on re-link, because it was state that
       * survived the customer changing underneath it - which is exactly how a
       * previous customer's discount ended up on this record. Deriving it from
       * the linked run makes that unrepresentable: the fetch keyed on the new
       * id replaces `draftCustomerMembership`, and the derivation follows.
       */
    }

    setCustomerPickerOpen(false);
    setCustomerQuery("");
    setCustomerResults([]);
  };

  const removeCreateItem = (index) => {
    setCreateForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const addCreateItemFromCatalog = (product, qty = 1, selection = null) => {
    const basePrice = Number(product.discountPrice ?? product.price) || 0;

    setCreateForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          name: product.name,
          unitPrice:
            selection?.unitPrice != null
              ? Number(selection.unitPrice)
              : basePrice,
          qty: Math.max(1, Math.trunc(Number(qty) || 1)),
          catalogId: product.id,
          ...(selection?.variantLabel
            ? { variantLabel: selection.variantLabel }
            : {}),
          ...(selection?.variantKey
            ? { variantKey: selection.variantKey }
            : {}),
          ...(Array.isArray(selection?.addons) && selection.addons.length > 0
            ? { addons: selection.addons }
            : {}),
          ...(selection?.cakeMessage
            ? { cakeMessage: selection.cakeMessage }
            : {}),
        },
      ],
    }));
  };

  const submitCreateOrder = async () => {
    if (creating) return;

    // Bookings and appointments require the Resources feature.
    if (bookingModes.includes(createForm.mode) && !resourcesEnabled) {
      toast.error(
        "The Resources feature must be enabled to create bookings or appointments",
      );
      setCreating(false);
      return;
    }

    const customerName = String(createForm.customer.name || "").trim();

    if (!customerName) {
      toast.error("Customer name is required");
      return;
    }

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
            tableNumber: String(createForm.customer.tableNumber || "").trim(),
          },
          ...(createCustomerId ? { customerId: createCustomerId } : {}),
          ...(createCustomerId ? { applyMembership: useCreateMembership } : {}),
          mode: createForm.mode || "pickup",
          // A booking may reserve several resources at once. The server
          // keeps the first as the legacy primary id and stores the full
          // list in booking_resources.
          ...(bookingModes.includes(createForm.mode) &&
          createResourceIds.length > 0
            ? {
                resourceId: createResourceIds[0],
                resourceIds: createResourceIds,
              }
            : {}),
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
      loadResources();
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
   * Date, stage, status, type, search and payment are applied by the API.
   * The record-type and payment splits are re-applied locally as a cheap
   * safety net, but they no longer decide how many rows the server sends.
   */
  const filteredOrders = useMemo(() => {
    let result = orders;

    if (typeFilter !== "all") {
      result = result.filter((order) => getRecordType(order) === typeFilter);
    }

    if (paymentFilter) {
      // Mirror the server's pay clause exactly, so a stale/in-flight page
      // can never show a row the selected payment filter excludes.
      result = result.filter((order) => {
        const status = String(order?.paymentStatus || "unpaid")
          .trim()
          .toLowerCase();

        return paymentFilter === "paid" ? status === "paid" : status !== "paid";
      });
    }

    return result;
  }, [orders, typeFilter, paymentFilter]);

  const activeStageDef = useMemo(
    () => stages.find((stage) => stage.key === activeStage) || null,
    [stages, activeStage],
  );

  const stageStatusMap = useMemo(() => buildStageStatusMap(stages), [stages]);

  /*
   * The active stage's rows. The server already filters to the stage, so
   * this is normally the whole page; the local pass keeps the empty state
   * and the table in step if an older response is still in flight.
   */
  const stageOrders = useMemo(() => {
    if (!activeStageDef) return filteredOrders;

    if (activeStageDef.orphan) {
      return filteredOrders.filter((order) => {
        const status = String(order?.status || "")
          .trim()
          .toLowerCase();

        return !stageStatusMap[status];
      });
    }

    const statuses = new Set(activeStageDef.statuses || []);

    return filteredOrders.filter((order) =>
      statuses.has(
        String(order?.status || "")
          .trim()
          .toLowerCase(),
      ),
    );
  }, [filteredOrders, activeStageDef, stageStatusMap]);

  // ============================================================
  // BILL ARITHMETIC - component scope, single source of truth
  // ============================================================

  /*
   * Deliberately lifted out of the detail view below, and deliberately named
   * exactly as it was there so nothing downstream had to be rewritten.
   *
   * These figures ARE what the owner reads on screen - "Final amount payable"
   * and "Amount to be paid" render straight from them. The completion hint
   * below has to ask the same question the bill asks ("is anything still
   * owed?"), and a second copy of this arithmetic would eventually answer
   * differently from the number printed beside it - offering to complete a
   * record against a total nobody can see.
   *
   * So there is one calculation, here, read by both.
   *
   * With no record open these are zero/empty rather than undefined, which keeps
   * every consumer below free of null checks it does not need.
   */

  /*
   * `draftsSeededFor` is what distinguishes "the drafts for this record have
   * not landed yet" from "the owner has emptied the draft".
   *
   * The fallback to the stored subtotal is only correct in the first case. It
   * used to hang off `draftItems.length`, which cannot tell the two apart -
   * so removing the last line left the bill quoting the backend's saved
   * subtotal, and "Amount to be paid" carried on showing money for an order
   * with nothing on it. The one-render gap between `selectedOrder` landing and
   * the seed effect publishing is the only window the fallback is for.
   */
  const draftsPending = Boolean(
    selectedOrder && draftsSeededFor !== String(selectedOrder.id),
  );

  const draftSubtotal = draftsPending
    ? Number(selectedOrder?.subtotal || 0)
    : draftItems.reduce(
        (sum, item) =>
          sum + (Number(item.unitPrice) || 0) * (Number(item.qty) || 1),
        0,
      );

  const showDeliveryFee = supportsDelivery(tenantTemplate);

  const draftTotal =
    draftSubtotal +
    (showDeliveryFee
      ? Number(
          draftDeliveryFee !== undefined
            ? draftDeliveryFee
            : selectedOrder?.deliveryFee || 0,
        )
      : 0);

  // Ignore a preview that belongs to a different record.
  const activePreview =
    selectedOrder && discountPreview?.orderId === selectedOrder.id
      ? discountPreview
      : null;

  /*
   * A discount is a reduction on eligible lines, so an empty draft cannot
   * carry one. Without this the stored discount stayed on screen after the
   * last line was removed and discounted "Final amount payable" below it -
   * both figures then describing an order that no longer exists.
   */
  const membershipDiscount =
    activePreview?.membershipDiscount ??
    (draftsPending || draftItems.length === 0
      ? 0
      : Number(selectedOrder?.membershipDiscount || 0));

  /*
   * The membership discount and the membership wallet are SEPARATE, and
   * neither is a reduction of the other:
   *
   *   membershipDiscount    benefit granted on the bill (a discount)
   *   membershipWalletPaid  credit drawn to PAY that bill (a payment)
   *
   * The credit covers the post-discount payable, not the discount - so on a
   * ₹1000 bill with a ₹200 discount the member's wallet is charged ₹800.
   *
   * walletApplied is the running total of BOTH pots, which is what the bill
   * reduces against. membershipWalletPaid is the membership slice of it, kept
   * so a refund can return the credit to the membership rather than to the
   * general wallet.
   */
  const membershipWalletPaid = Math.max(
    0,
    Number(selectedOrder?.membershipWalletPaid || 0),
  );

  const walletPaid = Math.max(0, Number(selectedOrder?.walletApplied || 0));

  const generalWalletPaid = Math.max(0, walletPaid - membershipWalletPaid);

  /*
   * Bill after the discount - the amount the member's credit is applied to.
   *
   *   subtotal         ₹1000
   *   membership       -₹200
   *   final payable      ₹800
   */
  const finalBill = Math.max(0, draftTotal - membershipDiscount);

  /*
   * Money declared as collected OUTSIDE the wallet pots - a cash / UPI /
   * card payment the counter records with "Mark as paid", or a prepaid
   * checkout. `paymentAmount` only counts when the record is ALREADY marked
   * `paid` and its source is `external`: for the membership / wallet pots
   * the money lives in `walletApplied`, and a bare amount on an unpaid
   * record is a declaration, not a receipt.
   *
   * Read from the STORED record, not the drafts. A figure the owner is still
   * typing must not settle the bill mid-keystroke; it lands here only once
   * the server has confirmed the payment.
   */
  /*
   * Older online-paid orders were created before paymentSource was set to
   * "external" and carry the legacy "membership" default. Treat a paid record
   * collected on the online rail as external too, so the counter never asks
   * the customer for money Cashfree already took.
   */
  const paidExternally =
    String(selectedOrder?.paymentStatus || "").toLowerCase() === "paid" &&
    (normalizePaymentSource(selectedOrder?.paymentSource) === "external" ||
      String(selectedOrder?.paymentType || "").toLowerCase() === "online");

  const externalCollected = paidExternally
    ? Math.max(0, Number(selectedOrder?.paymentAmount || 0))
    : 0;

  /*
   * "Amount to be paid" - and THE FIGURE THE COMPLETION HINT READS.
   *
   * Zero means the bill is settled: by a wallet draw, by a discount that
   * covered it in full, by an external payment the counter has marked paid,
   * or by the record having been created at zero. The
   * server's preview is deliberately NOT preferred here even though the
   * display above prefers it - the preview arrives up to 400ms after the
   * items change, and completing a record off a figure that is still in
   * flight would settle against a total the owner has not seen. A stale
   * preview delays the completion by a render, which is the harmless way to
   * be wrong.
   */
  const amountDue = Math.max(0, finalBill - walletPaid - externalCollected);

  /*
   * The bill with NO membership discount on it, net of what has already been
   * paid.
   *
   * Needed because `amountDue` is not a safe basis for a money-moving button.
   * It moves under the owner: the debounced preview is sent with
   * `applyMembership: membershipDiscountOn`, so the moment a non-membership pot
   * is picked the server answers `membershipDiscount: 0` and `amountDue` jumps
   * from the discounted figure to the full one 400ms later. A button labelled
   * with it would change its own amount while being looked at.
   *
   * This cannot move, because there is no discount to wait for. And it is
   * exactly what the server computes for a request that sends
   * `applyMembership: false` - `recomputedTotal = subtotal + deliveryFee - 0`.
   * So the amount a button quotes, the cap the draw is measured against and
   * the total the order UPDATE writes are all one figure.
   */
  const undiscountedDue = Math.max(0, draftTotal - walletPaid);

  /*
   * Nothing is owed on this record, and there is real work on it rather than
   * an empty draft.
   *
   * The gate on the automatic completion below, and on the locks in the
   * detail view. Kept as its own name because three separate consumers ask
   * slightly different questions of it, and folding them together has
   * already produced one bug: the note under the status control has to stay
   * true after the status has moved, so it cannot be the same flag as
   * "should the status move".
   *
   * `draftItems.length` matters as much as the figure does. An empty draft
   * totals zero, so without it an empty record reads as settled - would
   * auto-complete, lock its (empty) items and offer a reset.
   */
  const billSettled = Boolean(
    selectedOrder &&
    draftItems.length > 0 &&
    amountDue <= 0 &&
    normalizePaymentSource(draftPaymentSource) ===
      normalizePaymentSource(selectedOrder?.paymentSource),
  );

  // True when this bill actually carries a membership discount, as opposed to
  // merely being linked to a member. Gates the credit-draw note.
  const hasFinalDiscount = membershipDiscount > 0;

  /*
   * Only relevant when a stored wallet deduction exceeds the current bill -
   * e.g. an order completed against a larger bill, then edited. Positive
   * money is stranded on the record and the owner has to be told, because the
   * bill reading zero is otherwise indistinguishable from a clean settlement
   * (and, being zero, will now also auto-complete the record).
   */
  const walletOverpaid = Math.max(0, walletPaid - finalBill);

  /* ============================================================
     NOTHING OWING MEANS THE RECORD IS FIXED
     ============================================================

     Three independent reasons a record can stop being editable, and they
     have to agree, because between them they cover the whole of req 4/5:

       recordLocked   the stored status is completed or cancelled. The
                      record has already been through every irreversible
                      effect.

       viewOnlyRecord the signed-in user has orders:read but not orders:edit.

       billSettled    nothing is owed on it. This is the EARLIER of the
                      money-related states, and it is the one that matters:
                      a wallet draw commits the moment it is pressed, so for
                      the round trip between that draw and the completion
                      landing the record is holding the customer's money
                      while its status is still `pending`.

     Locking only on `recordLocked` left a window in which the money had
     gone but the items were still editable - adding a line would re-price
     a bill that was already collected. Locking on `billSettled` closes it,
     which is what "no more products can be added once payment is made"
     actually asks for.

     The cost of closing it is a dead end, so the reset is widened to match:
     see `canResetRecord` below. Locking without an exit would be worse than
     the gap it fixes.

     Two controls are deliberately OUTSIDE this lock: the order status and the
     delivery tracking note. Money decides the bill is done; it does not
     decide the order is. A prepaid delivery still has to be marked in
     transit and delivered, and the courier link is written while it travels -
     neither can be frozen the moment the money lands. Only `recordReadOnly`
     (completed / cancelled / no edit permission) takes those away.
  */

  const recordFixed = recordReadOnly || billSettled;

  /*
   * A record the current user may put back to pending.
   *
   * Every editable route into `recordFixed` has something to reverse - a
   * completed or cancelled status, money out of a wallet, or a discount that
   * covered the bill - so this no longer insists that money actually moved.
   * View-only access is excluded: there is nothing to reopen, the user simply
   * cannot write.
   *
   * It used to. That was correct while the only route out of a settled bill
   * was dragging the status dropdown back by hand. The reset is the escape
   * for everything the lock still closes - the items, the price, the
   * schedule - and for money that actually moved, which a status change
   * alone cannot undo. Leaving it gated on `walletPaid > 0` would strand a
   * discount-covered bill: fixed, and with no button that reverses the
   * completion. A bill the member's own credit paid in full is the MOST
   * fixed record on
   * the screen, so making it the one with no way out was exactly backwards.
   *
   * The role set matches staff assignment and the server's own check: the
   * same list, asked the same way.
   */
  const canResetRecord =
    recordFixed &&
    !viewOnlyRecord &&
    ["owner", "manager", "super_admin"].includes(me?.role);

  /*
   * Whether a reset has anything real to undo, which is not the same question
   * as whether one is allowed.
   *
   * A bill settled entirely by the member's own discount reaches the reset
   * button having moved no money and issued no invoice - the only thing that
   * happened is the status completing itself. Listing "the invoice is voided"
   * and "stock goes back on the shelf" there describes work that never
   * happened, which is how a confirmation ends up being read as boilerplate
   * right up until the one that matters.
   *
   * `invoiceId` is the whole test, on purpose. The invoice, the stock
   * deduction and the points award are issued together by completion, so its
   * presence means all three landed and its absence means none did. Anything
   * money-side is checked separately by the figures themselves.
   */
  const resetVoidsInvoice = Boolean(selectedOrder?.invoiceId);

  const resetReversesSomething =
    resetVoidsInvoice || generalWalletPaid > 0 || membershipWalletPaid > 0;

  // ============================================================
  // SUGGEST COMPLETION FOR A FULLY-PAID BILL
  // ============================================================

  /*
   * A settled, fully-paid bill is the natural moment to finish the record -
   * but this only OFFERS that; it never does it.
   *
   * Completing an order issues an invoice, deducts stock, awards loyalty
   * points, grows lifetime spend and can pay a coupon, and all of it is
   * irreversible. Firing that off the back of a payment would make the most
   * consequential things this screen does happen without being asked for.
   * So there is no automatic write at all: a settled bill raises a hint
   * (`completionSuggested`) and the owner presses "Mark completed" or moves
   * the status by hand. Money and status are independent, in both
   * directions - an order can be completed while it still owes money, and a
   * paid order can sit in `preparing` / `in_transit` while it travels.
   *
   * The gates, each for a reason:
   *
   *   items           an empty draft totals zero. Offering to complete it
   *                   would point at a record with no work in it, and
   *                   "nothing owing" is not the same claim as "finished".
   *   paid            the payment has to be RECORDED, not merely absent.
   *                   A bill reads zero either because money was taken - a
   *                   wallet draw, a discount that covered it, an external
   *                   payment marked paid, or the save path deriving `paid`
   *                   when nothing is owing - or because no price was ever
   *                   put on the record. The booking route used to store a
   *                   service with no `qty` and no `unitPrice`, so a ₹499
   *                   appointment opened as a ₹0 bill and completed itself -
   *                   invoice, stock and the loyalty award included - the
   *                   moment the owner looked at it, with nobody having taken
   *                   a penny. "Nothing owing" now means settled, not merely
   *                   empty.
   *   not cancelled   leaving a cancelled record is not a completion.
   *   not completed   the hint is pointless once it has been acted on.
   *
   * The `paid` gate is what makes "settled" the counter's own claim rather
   * than something inferred from a subtotal that happened to compute to
   * zero.
   */
  const draftStatusKey = String(draftStatus || "").toLowerCase();

  const draftPaymentStatusKey = String(draftPaymentStatus || "").toLowerCase();

  const completionEligible = Boolean(
    billSettled &&
    draftPaymentStatusKey === "paid" &&
    draftStatusKey !== "cancelled" &&
    draftStatusKey !== "completed",
  );

  /*
   * The hint that draws the header's "Mark completed" action. It is a
   * suggestion only: the write happens when the owner presses the button, or
   * moves the status by hand. A record that still owes money is not
   * `recordFixed` either, so its status dropdown stays live and it can be
   * completed while unpaid - the two states are independent in both
   * directions.
   */
  const completionSuggested =
    completionEligible &&
    Boolean(selectedOrder) &&
    draftsSeededFor === String(selectedOrder.id);

  /*
   * True while an explicit completion request is in flight, so the action can
   * show a spinner and a double-press cannot fire two writes.
   */
  const [autoCompleting, setAutoCompleting] = useState(false);

  const completeRecord = async () => {
    if (!selectedOrder || autoCompleting) return;

    const orderId = String(selectedOrder.id);

    setAutoCompleting(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/orders/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        /*
         * Status only. Completion and payment are independent, so the payment
         * status is left exactly as the owner recorded it - this action never
         * claims money changed hands.
         */
        body: JSON.stringify({ status: "completed" }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to complete the record");
      }

      /*
       * The response is the record as completed, so `recordLocked` goes true
       * with it and every control locks in the same render the invoice
       * appears. Reconciling to it - rather than to the local status - is
       * what makes the server's view the one on screen.
       */
      if (data.order) {
        setOrders((prev) =>
          prev.map((order) =>
            order.id === data.order.id ? data.order : order,
          ),
        );

        setSelectedOrder(data.order);
        setDraftStatus(data.order.status || "completed");
      }

      toast.success("Record marked completed");
    } catch (error) {
      toast.error(error.message || "Could not mark the record completed");
    } finally {
      setAutoCompleting(false);
    }
  };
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

  // ============================================================
  // OPEN RECORD
  // ============================================================

  const openOrder = (order, options = {}) => {
    const params = new URLSearchParams(searchParams.toString());

    params.delete("id");
    params.delete("orderId");
    params.set("view", "pos");

    if (options?.resourceId) {
      params.set("resource", String(options.resourceId));
    } else {
      params.delete("resource");
    }

    if (order?.id) {
      params.set("orderId", order.id);
    }

    router.push(`/business/orders?${params.toString()}`, { scroll: false });
  };

  /*
   * Invoices are issued by the completion transition, so completed records
   * are read-only in the editor but still need a way to reach the document.
   * Older completed records may not have one yet - ask for an idempotent
   * backfill before giving up. The public page is the same one the customer
   * account links to.
   */
  const openInvoice = async (order) => {
    let url = buildInvoiceShareUrl(
      tenantSlug,
      order?.invoiceId,
      order?.invoiceNumber,
    );

    if (!url && String(order?.status || "").toLowerCase() === "completed") {
      try {
        const res = await fetch(
          `/api/business/orders/${encodeURIComponent(order.id)}/invoice`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}`,
            },
          },
        );

        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          url =
            data.shareUrl ||
            buildInvoiceShareUrl(
              tenantSlug || data.tenant?.slug,
              data.invoice?.id,
              data.invoice?.number,
            );
        }
      } catch {
        // Toast below covers both a failed request and a missing invoice.
      }
    }

    if (!url) {
      toast.error("Invoice is not available for this record.");
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  };

  // ============================================================
  // RESOURCE BOOKINGS
  // ============================================================

  /**
   * Open one resource's complete booking history inline. The endpoint
   * already applies staff assignment scoping, so the panel shows exactly
   * the records the signed-in user is allowed to read.
   */
  const openResourceBookings = async (resource, { syncUrl = true } = {}) => {
    setSelectedResource(resource);
    setResourceBookingsOpen(true);
    setResourceBookings([]);
    setResourceBookingView("all");
    setResourceStageFilter(null);
    setResourceSearch("");
    setResourcePay("all");
    setResourceDateRange(null);
    setResourcePage(1);
    setResourceDetailTab("bookings");
    setResourceBookingsLoading(true);

    if (syncUrl && resource?.id) {
      const params = new URLSearchParams(searchParams.toString());

      params.delete("view");
      params.delete("orderId");
      params.delete("id");
      params.set("type", "resource");
      params.set("resource", String(resource.id));

      router.replace(`/business/orders?${params.toString()}`, {
        scroll: false,
      });
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(
        `/api/business/resources/${encodeURIComponent(resource.id)}/bookings`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Unable to load resource bookings");
      }

      setResourceBookings(Array.isArray(data.bookings) ? data.bookings : []);
      setSelectedResource((current) =>
        current?.id === resource.id
          ? { ...current, ...data.resource }
          : current,
      );
      /*
       * Per-stage counts are derived at render time inside the detail
       * panel from the tenant's bookings workflow - no fetch-time state
       * needed, so a stale response can never dress old counts up as new.
       */
    } catch (error) {
      toast.error(error.message || "Unable to load resource bookings");
    } finally {
      setResourceBookingsLoading(false);
    }
  };

  const closeResourceBookings = ({ clearUrl = true } = {}) => {
    setResourceBookingsOpen(false);
    setSelectedResource(null);
    setResourceBookings([]);
    setResourceBookingsLoading(false);
    setResourceStageFilter(null);

    if (clearUrl && returnResourceId) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("resource");

      const query = params.toString();

      router.replace(query ? `/business/orders?${query}` : "/business/orders", {
        scroll: false,
      });
    }
  };

  const openResourceBookingOrder = (booking) => {
    if (!booking?.orderId) return;

    const resourceId = selectedResource?.id;

    closeResourceBookings({ clearUrl: false });
    openOrder({ id: booking.orderId }, { resourceId });
  };

  /*
   * Reopen the URL-backed resource panel after a refresh or when the POS
   * sends the user back here. The resources list loads asynchronously, so
   * this waits until the matching resource is available.
   */
  useEffect(() => {
    if (!returnResourceId || typeFilter !== "resource") return;

    if (
      resourceBookingsOpen &&
      String(selectedResource?.id) === String(returnResourceId)
    ) {
      return;
    }

    const resource = resourceList.find(
      (item) => String(item.id) === String(returnResourceId),
    );

    if (resource) {
      openResourceBookings(resource, { syncUrl: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    returnResourceId,
    typeFilter,
    resourceList,
    resourceBookingsOpen,
    selectedResource?.id,
  ]);

  /*
   * Resource-panel filter handlers. The shape mirrors the main listing's
   * setters (same presets, same ISO instant pairs from lib order-window
   * helpers) so the two toolbars behave identically; only the target
   * state differs — these write component state, not the URL, because
   * the panel's dataset is fetched per resource, not by the list API.
   */
  const setResourceDatePreset = useCallback((key) => {
    const range = resolveDatePreset(key);

    if (!range) return;

    setResourceDateRange({
      from: range.from,
      to: range.to,
      key: !range.from && !range.to ? "all" : key,
    });
    setResourcePage(1);
  }, []);

  const setResourceCustomRange = useCallback((from, to) => {
    setResourceDateRange({ from, to, key: "custom" });
    setResourcePage(1);
  }, []);

  const setResourcePayFilter = useCallback((value) => {
    setResourcePay(value === "all" ? "all" : value);
    setResourcePage(1);
  }, []);

  const clearResourceFilters = useCallback(() => {
    setResourceSearch("");
    setResourcePay("all");
    setResourceDateRange(null);
    setResourceDateCustomMode(false);
    setResourceStageFilter(null);
    setResourcePage(1);
  }, []);

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div className="space-y-2">
        <div className="flex h-8 items-center gap-2">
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
  // LIST VIEW
  // ============================================================

  return (
    <div className="space-y-3">
      {/* TYPE FILTER TABS (Orders vs Appointments) - the record count and
          description live in the shared header's subtitle; the actions sit
          on the right end of this tab line. */}
      <nav className="flex flex-col gap-2 border-b border-border/80 pb-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="-mx-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:gap-2 sm:px-0">
          {[
            {
              key: "all",
              label: "All",
              count: scopeTotal,
              icon: null,
            },
            ...(access.hasOrders
              ? [
                  {
                    key: "order",
                    label: orderLabel,
                    count: typeCounts.order,
                    icon: null,
                  },
                ]
              : []),
            ...(access.supportsBookings || access.bookingAvailable
              ? [
                  {
                    key: "booking",
                    label: isSalon ? "Appointments" : "Bookings",
                    count: typeCounts.booking,
                    icon: CalendarDays,
                  },
                ]
              : []),
            ...(resourceList.length > 0
              ? [
                  {
                    key: "resource",
                    label: "Resources",
                    count: null,
                    icon: Armchair,
                  },
                ]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = typeFilter === tab.key;

            return (
              <button
                key={tab.key}
                onClick={() => setTypeFilter(tab.key)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-[13px] transition-all sm:px-3.5 sm:text-sm ${
                  isActive
                    ? tab.key === "booking"
                      ? "border-info font-bold text-info"
                      : tab.key === "order"
                        ? "border-info text-info-foreground"
                        : "border-border text-foreground"
                    : "border-transparent font-semibold text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                {Icon ? <Icon className="h-4 w-4 opacity-70" /> : null}
                {tab.label}
                {tab.count !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground" }`}
                  >
                    {loading ? "…" : tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 pb-1.5 sm:pb-0">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-success-surface0"></span>
            Live auto-refresh enabled
          </span>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => loadOrders(false)}
            disabled={refreshing}
            title="Refresh records"
            className="h-10 w-10 shrink-0 rounded-lg border-border bg-card text-muted-foreground hover:bg-muted"
          >
            <RefreshCw
              className={`h-4 w-4 text-muted-foreground ${refreshing ? "animate-spin" : ""}`}
            />
          </Button>

          {canUsePos && (
            <Button
              asChild
              className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-primary text-primary-foreground px-4 text-sm font-semibold shadow-none shadow-none transition hover:shadow-none hover:shadow-none hover:brightness-105 sm:w-auto sm:flex-none hover:bg-primary/90"
            >
              <Link href={posHref}>
                <MonitorSmartphone className="mr-1.5 h-4 w-4 text-primary-foreground" />
                <span className="truncate">POS New Order / Appointment</span>
              </Link>
            </Button>
          )}
        </div>
      </nav>

      {typeFilter !== "resource" && (
        <>
          {/* WORKFLOW STEPPER TABS */}
          <section className="bg-card rounded-xl border border-border p-2 sm:p-2.5 shadow-none">
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-3 md:overflow-visible md:pb-0 xl:grid-cols-5">
              {stages
                .filter(
                  (stage) => !stage.orphan || (stageCounts[stage.key] || 0) > 0,
                )
                .map((stage, index) => {
                  const theme = STAGE_THEMES[stage.key] || DEFAULT_STAGE_THEME;
                  const isActive = activeStage === stage.key;
                  const count = stageCounts[stage.key] || 0;
                  const isOrphan = Boolean(stage.orphan);
                  const isCancelled = Boolean(stage.cancelled);
                  const kicker = isOrphan
                    ? "Other"
                    : isCancelled
                      ? "Inactive"
                      : stage.terminal
                        ? "Final"
                        : `Step ${index + 1}`;
                  const hint = STAGE_HINTS[stage.key] || "Workflow step";

                  return (
                    <button
                      key={stage.key}
                      onClick={() => setActiveStage(stage.key)}
                      className={`relative flex min-w-[138px] shrink-0 flex-col rounded-lg p-2.5 text-left transition focus:outline-none group sm:min-w-[150px] md:min-w-0 md:p-3 ${ isActive ?`${theme.activeBg} border-2 ${theme.activeBorder}`
                          : `bg-card border border-border ${theme.hover}`
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={`flex items-center text-[10px] font-semibold uppercase tracking-wider sm:text-xs ${ isActive ? theme.text : "text-muted-foreground" }`}
                        >
                          {kicker}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${ isActive ? theme.badgeActive : theme.badge }`}
                        >
                          {count}
                        </span>
                      </div>
                      <span className="mt-1 break-words text-[13px] font-medium leading-snug text-foreground sm:text-sm">
                        {stage.label}
                      </span>
                      <span
                        className={`mt-0.5 text-[10px] font-medium sm:text-[11px] ${isActive ? theme.text : "text-muted-foreground"}`}
                      >
                        {hint}
                      </span>
                      {isActive && (
                        <div
                          className={`absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 md:block ${theme.arrow}`}
                        >
                          <svg
                            className="h-4 w-4"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                          >
                            <path
                              clipRule="evenodd"
                              d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                              fillRule="evenodd"
                            />
                          </svg>
                        </div>
                      )}
                    </button>
                  );
                })}
            </div>
          </section>

          {/* FILTER TOOLBAR - one search field and one filter sheet, so
              mobile never stacks a separate box per filter. */}
          <section className="rounded-xl border border-border bg-card p-2.5 shadow-none sm:p-3">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
                <Input
                  value={searchTerm}
                  onChange={(e) =>
                    applyFilters({
                      search: e.target.value || undefined,
                      page: undefined,
                    })
                  }
                  placeholder="Search name, phone, order ID, or service..."
                  aria-label="Search by customer name, phone or order ID"
                  className="h-10 w-full rounded-lg border border-border bg-muted/50 pl-10 pr-4 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-info focus:border-info"
                />
              </div>

              <Popover
                open={filtersOpen}
                onOpenChange={(open) => {
                  setFiltersOpen(open);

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
                    variant={hasActiveFilters ? "default" : "outline"}
                    className={`h-10 shrink-0 rounded-lg px-3 text-sm font-semibold ${hasActiveFilters ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
                  >
                    <svg
                      className="mr-1.5 h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      ></path>
                    </svg>
                    Filters
                    {hasActiveFilters && (
                      <span className="ml-1.5 rounded-full bg-card/20 px-1.5 py-0.5 text-[10px] font-bold">
                        {[dateFrom || dateTo, paymentFilter, searchTerm].filter(
                          Boolean,
                        ).length}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>

                <PopoverContent
                  align="end"
                  className="max-h-[80vh] w-[min(320px,calc(100vw-2rem))] space-y-3 overflow-y-auto p-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Date range
                    </div>

                    <Select
                      value={dateCustomMode ? "custom" : activePreset}
                      onValueChange={(value) => {
                        if (value === "custom") {
                          setDateCustomMode(true);
                          setRangeDraft({
                            from: dateFrom ? new Date(dateFrom) : undefined,
                            to: dateTo ? new Date(dateTo) : undefined,
                          });
                        } else {
                          setDateCustomMode(false);
                          setDatePreset(value);
                        }
                      }}
                    >
                      <SelectTrigger
                        className="h-10 w-full rounded-lg border-border bg-card text-sm"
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

                    <p className="text-[11px] text-muted-foreground">
                      {describeDateRange(dateFrom, dateTo)}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Payment
                    </div>

                    <Select
                      value={paymentFilter || "all"}
                      onValueChange={(value) =>
                        setPaymentFilter(value === "all" ? null : value)
                      }
                    >
                      <SelectTrigger
                        className="h-10 w-full rounded-lg border-border bg-card text-sm"
                        aria-label="Payment Status"
                      >
                        <SelectValue placeholder="All Payments" />
                      </SelectTrigger>

                      <SelectContent>
                        <SelectItem value="all">All Payments</SelectItem>
                        <SelectItem value="paid">Paid</SelectItem>
                        <SelectItem value="unpaid">Unpaid</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {(dateCustomMode || activePreset === "custom") && (
                    <div className="space-y-1.5 border-t pt-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Choose custom dates
                      </div>

                      <div className="overflow-auto">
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
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 border-t pt-3">
                    <span className="text-[11px] text-muted-foreground">
                      Rows per page
                    </span>

                    <Select value={String(pageSize)} onValueChange={setPageSize}>
                      <SelectTrigger className="h-8 w-[100px] text-[11px]">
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

                  {hasActiveFilters && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={clearFilters}
                      className="h-9 w-full rounded-lg text-sm border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      Clear all filters
                    </Button>
                  )}
                </PopoverContent>
              </Popover>
            </div>

            {hasActiveFilters && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                {searchTerm && (
                  <span className="max-w-full truncate rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                    Search: {searchTerm}
                  </span>
                )}
                {(dateFrom || dateTo) && (
                  <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                    {DATE_PRESETS.find((p) => p.key === activePreset)?.label ||
                      "Custom range"}
                  </span>
                )}
                {paymentFilter && (
                  <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium capitalize text-muted-foreground">
                    {paymentFilter}
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-auto rounded-md border border-input bg-secondary px-2 py-1 text-[11px] font-semibold text-secondary-foreground hover:bg-secondary/80"
                >
                  Clear
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {/* RESOURCE DIRECTORY — clicking a card swaps this directory for that
          resource's bookings in the same spot. */}
      {typeFilter === "resource" && !resourceBookingsOpen && (
        <section className="bg-card rounded-xl border border-border shadow-none overflow-hidden">
          <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Armchair className="h-4 w-4 text-muted-foreground" />
                Resources
              </h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
                <span className="sm:hidden">Tap a resource to see bookings.</span>
                <span className="hidden sm:inline">
                  Live availability. Click a resource to see every booking,
                  appointment price and linked order. Bookings without a
                  resource sit under Other / Unmapped.
                </span>
              </p>
            </div>
          </div>

          {(() => {
            const directoryResources =
              Number(unmappedResource?.bookingsTotal || 0) > 0
                ? [...resourceList, unmappedResource]
                : resourceList;
            const resourcesWithLiveState = directoryResources.map(
              (resource) => ({
                resource,
                live: resource.isUnmapped
                  ? {
                      key: "unmapped",
                      label: "Unmapped",
                      detail: "Bookings not linked to a resource",
                      badge: "border-warning/30 bg-warning-surface text-warning-foreground",
                      dot: "bg-warning-surface0",
                    }
                  : getResourceLiveState(resource, resourceNow),
              }),
            );
            const activeResources = resourcesWithLiveState.filter(
              ({ resource, live }) =>
                !resource.isUnmapped && live.key !== "inactive",
            );
            const availableCount = activeResources.filter(
              ({ live }) => live.key === "open",
            ).length;
            const inUseResources = activeResources.filter(
              ({ live }) => live.key === "reserved" || live.key === "partial",
            );
            const vacatedResources = activeResources.filter(
              ({ live }) => live.key === "vacated",
            );
            const inactiveResources = resourcesWithLiveState.filter(
              ({ resource, live }) =>
                !resource.isUnmapped && live.key === "inactive",
            );
            const occupiedPercent = activeResources.length
              ? Math.round(
                  (inUseResources.length / activeResources.length) * 100,
                )
              : 0;
            const dailyPotential = activeResources.reduce(
              (total, { resource }) =>
                total +
                Math.max(0, Number(resource.price) || 0) *
                  Math.max(1, Number(resource.stockQty) || 1),
              0,
            );
            const floors = [
              ...new Set(
                resourceList
                  .map((resource) => String(resource.zone || "").trim())
                  .filter(Boolean),
              ),
            ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
            const resourceTypes = [
              ...new Set(
                resourceList.map((resource) => resource.type).filter(Boolean),
              ),
            ].sort();
            const query = resourceQuery.trim().toLowerCase();
            const visibleResources = resourcesWithLiveState
              .filter(({ resource, live }) => {
                const matchesQuery =
                  !query ||
                  [resource.name, resource.type, resource.zone]
                    .filter(Boolean)
                    .some((value) =>
                      String(value).toLowerCase().includes(query),
                    );
                const matchesFloor =
                  resourceFloorFilter === "all" ||
                  String(resource.zone || "").trim() === resourceFloorFilter;
                const matchesType =
                  resourceTypeFilter === "all" ||
                  resource.type === resourceTypeFilter;
                const matchesStatus =
                  resourceStatusFilter === "all" ||
                  (resourceStatusFilter === "available" &&
                    live.key === "open") ||
                  (resourceStatusFilter === "in-use" &&
                    (live.key === "reserved" || live.key === "partial")) ||
                  (resourceStatusFilter === "vacated" &&
                    live.key === "vacated") ||
                  (resourceStatusFilter === "inactive" &&
                    live.key === "inactive");

                return (
                  matchesQuery && matchesFloor && matchesType && matchesStatus
                );
              })
              .sort((a, b) =>
                resourceSort === "price"
                  ? Number(b.resource.price || 0) -
                    Number(a.resource.price || 0)
                  : String(a.resource.name || "").localeCompare(
                      String(b.resource.name || ""),
                      undefined,
                      { numeric: true, sensitivity: "base" },
                    ),
              );

            const vacatedSummary = vacatedResources[0];
            const vacatedTime = vacatedSummary?.live.detail?.replace(
              /^Vacated\s+/,
              "",
            );
            const statusCounts = {
              available: availableCount,
              "in-use": inUseResources.length,
              vacated: vacatedResources.length,
              inactive: inactiveResources.length,
            };

            return (
              <>
                <div className="flex snap-x gap-2 overflow-x-auto border-b border-border bg-muted/50 p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>div]:w-[136px] [&>div]:min-w-[136px] [&>div]:shrink-0 [&>div]:snap-start [&>div]:p-2.5 [&>div>div>span]:hidden md:grid md:grid-cols-2 md:gap-2.5 md:overflow-visible md:p-3 md:[&>div]:w-auto md:[&>div]:min-w-0 md:[&>div]:p-3 md:[&>div>div>span]:flex xl:grid-cols-5">
                  <div className="rounded-xl border border-border bg-card p-3 shadow-none">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Total resources
                        </p>
                        <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                          {resourceList.length}
                        </p>
                        <p className="mt-1 hidden text-[10px] text-muted-foreground md:block">
                          {floors.length
                            ? floors.length === 1
                              ? `Across ${floors[0]}`
                              : `Across ${floors.length} floors`
                            : "All locations"}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Armchair className="h-4 w-4" />
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-success/30 bg-success-surface/60 p-3 shadow-none">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-success">
                          Available now
                        </p>
                        <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                          {availableCount}
                        </p>
                        <p className="mt-1 hidden text-[10px] text-success md:block">
                          Ready to book
                        </p>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-success-surface text-success">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-info/30 bg-info-surface/70 p-3 shadow-none">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-info">
                          In use
                        </p>
                        <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                          {inUseResources.length}
                        </p>
                        <p className="mt-1 hidden text-[10px] text-info md:block">
                          Currently occupied
                        </p>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-info-surface text-info">
                        <Clock className="h-4 w-4" />
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-primary/20 bg-primary/5/70 p-3 shadow-none">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                          Vacated
                        </p>
                        <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                          {vacatedResources.length}
                        </p>
                        <p className="mt-1 hidden truncate text-[10px] text-warning-foreground md:block">
                          {vacatedSummary
                            ? `${vacatedSummary.resource.name} · ${vacatedTime}`
                            : "None recently"}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Clock className="h-4 w-4" />
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted p-3 shadow-none">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Inactive
                        </p>
                        <p className="mt-1 text-lg font-bold leading-none text-foreground md:text-xl">
                          {inactiveResources.length}
                        </p>
                        <p className="mt-1 hidden text-[10px] text-muted-foreground md:block">
                          Not taking bookings
                        </p>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Armchair className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-b border-border bg-muted/30 p-2.5 sm:gap-2.5 sm:p-3">
                  <div className="rounded-lg border border-info/30 bg-info-surface/50 p-2.5 sm:p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-full min-w-0">
                        <p className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-info-foreground sm:text-[10px]">
                          Today&apos;s occupancy
                        </p>
                        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                          <span className="text-base font-bold leading-none text-foreground sm:text-lg">
                            {occupiedPercent}%
                          </span>
                          <span className="text-[9px] font-medium text-muted-foreground sm:text-[10px]">
                            {inUseResources.length}/{activeResources.length} in use
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-info-surface">
                          <div
                            className="h-full rounded-full bg-info-surface0 transition-all"
                            style={{ width: `${occupiedPercent}%` }}
                          />
                        </div>
                      </div>
                      <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-info-surface text-info-foreground sm:flex">
                        <CalendarDays className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-danger/30 bg-danger-surface/50 p-2.5 sm:p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-danger sm:text-[10px]">
                          Est. revenue
                        </p>
                        <p className="mt-1 truncate text-base font-bold leading-none text-foreground sm:text-lg">
                          {inr(dailyPotential)}
                        </p>
                        <p className="mt-1 text-[9px] text-muted-foreground sm:text-[10px]">
                          Daily potential
                        </p>
                      </div>
                      <span className="hidden h-7 w-7 items-center justify-center rounded-lg bg-danger-surface text-danger sm:flex">
                        <span className="text-base font-semibold">₹</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-b border-border p-3">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <Input
                      value={resourceQuery}
                      onChange={(event) => setResourceQuery(event.target.value)}
                      placeholder="Search resources"
                      aria-label="Search resources"
                      className="h-9 w-full rounded-lg border-border bg-muted pl-8 text-xs"
                    />
                  </div>

                  <Popover
                    open={resourceFiltersOpen}
                    onOpenChange={setResourceFiltersOpen}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          resourceFloorFilter !== "all" ||
                          resourceTypeFilter !== "all" ||
                          resourceStatusFilter !== "all" ||
                          resourceSort !== "name"
                            ? "default"
                            : "outline"
                        }
                        className={`h-9 shrink-0 rounded-lg px-3 text-xs font-semibold ${resourceFloorFilter !== "all" || resourceTypeFilter !== "all" || resourceStatusFilter !== "all" || resourceSort !== "name" ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
                      >
                        <svg
                          className="mr-1.5 h-3.5 w-3.5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                          ></path>
                        </svg>
                        Filters
                        {[
                          resourceFloorFilter !== "all",
                          resourceTypeFilter !== "all",
                          resourceStatusFilter !== "all",
                          resourceSort !== "name",
                        ].filter(Boolean).length > 0 && (
                          <span className="ml-1.5 rounded-full bg-card/20 px-1.5 py-0.5 text-[10px] font-bold">
                            {
                              [
                                resourceFloorFilter !== "all",
                                resourceTypeFilter !== "all",
                                resourceStatusFilter !== "all",
                                resourceSort !== "name",
                              ].filter(Boolean).length
                            }
                          </span>
                        )}
                      </Button>
                    </PopoverTrigger>

                    <PopoverContent
                      align="end"
                      className="w-[min(300px,calc(100vw-2rem))] space-y-3 p-3"
                    >
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Floor
                        </div>
                        <Select
                          value={resourceFloorFilter}
                          onValueChange={setResourceFloorFilter}
                        >
                          <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
                            <SelectValue placeholder="All floors" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All floors</SelectItem>
                            {floors.map((floor) => (
                              <SelectItem key={floor} value={floor}>
                                {floor}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Type
                        </div>
                        <Select
                          value={resourceTypeFilter}
                          onValueChange={setResourceTypeFilter}
                        >
                          <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
                            <SelectValue placeholder="All types" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All resources</SelectItem>
                            {resourceTypes.map((type) => (
                              <SelectItem key={type} value={type}>
                                {RESOURCE_TYPE_META[type]?.label || type}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Status
                        </div>
                        <Select
                          value={resourceStatusFilter}
                          onValueChange={setResourceStatusFilter}
                        >
                          <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
                            <SelectValue placeholder="All statuses" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">
                              All ({resourceList.length})
                            </SelectItem>
                            <SelectItem value="available">
                              Available ({statusCounts.available})
                            </SelectItem>
                            <SelectItem value="in-use">
                              In use ({statusCounts["in-use"]})
                            </SelectItem>
                            <SelectItem value="vacated">
                              Vacated ({statusCounts.vacated})
                            </SelectItem>
                            <SelectItem value="inactive">
                              Inactive ({statusCounts.inactive})
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Sort
                        </div>
                        <Select value={resourceSort} onValueChange={setResourceSort}>
                          <SelectTrigger className="h-9 w-full rounded-lg border-border bg-card text-xs">
                            <SelectValue placeholder="Sort resources" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="name">Resource name</SelectItem>
                            <SelectItem value="price">Price (high to low)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setResourceFloorFilter("all");
                          setResourceTypeFilter("all");
                          setResourceStatusFilter("all");
                          setResourceSort("name");
                        }}
                        className="h-9 w-full rounded-lg border-border text-xs text-muted-foreground"
                      >
                        Reset filters
                      </Button>
                    </PopoverContent>
                  </Popover>

                  {canEditResources && (
                    <Button
                      asChild
                      variant="outline"
                      className="h-9 shrink-0 rounded-lg px-2.5 text-xs sm:px-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      <Link href="/business/resources">
                        <Plus className="h-3.5 w-3.5 sm:mr-1.5" />
                        <span className="hidden sm:inline">Add resource</span>
                      </Link>
                    </Button>
                  )}
                </div>

                {visibleResources.length === 0 && (
                  <div className="px-6 py-12 text-center">
                    <Armchair className="mx-auto h-8 w-8 text-muted-foreground/60" />
                    <p className="mt-2 text-sm font-semibold text-foreground">
                      No resources found
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {directoryResources.length === 0
                        ? "Add tables, rooms, beds or seats in Resources first."
                        : "Nothing matches these filters."}
                    </p>
                  </div>
                )}
                {visibleResources.length > 0 && (
                  <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
                    {visibleResources.map(({ resource, live }) => {
                      const isUnmapped = Boolean(resource.isUnmapped);
                      const meta = isUnmapped
                        ? { label: "Unmapped bookings", icon: AlertTriangle }
                        : RESOURCE_TYPE_META[resource.type] ||
                          RESOURCE_TYPE_META.other;
                      const Icon = meta.icon;
                      const isVacated = live.key === "vacated";
                      const isInUse =
                        live.key === "reserved" || live.key === "partial";
                      const hasVacateTime =
                        isVacated || live.detail?.startsWith("Vacates ");
                      const vacateTimeLabel =
                        live.key === "vacated" ? "Vacated at" : "Vacates at";
                      const vacateTime = live.detail?.replace(
                        /^Vacates?\s+/,
                        "",
                      );
                      const todayCount = Number(resource.bookingsToday || 0);
                      const resourceAmenities = Array.isArray(
                        resource.amenities,
                      )
                        ? resource.amenities.filter(
                            (amenity) =>
                              typeof amenity === "string" && amenity.trim(),
                          )
                        : typeof resource.amenities === "string" &&
                            resource.amenities.trim()
                          ? [resource.amenities.trim()]
                          : [];

                      const isSelected =
                        resourceBookingsOpen &&
                        selectedResource?.id === resource.id;

                      return (
                        <div
                          key={resource.id}
                          className={`group flex min-h-[164px] flex-col overflow-hidden rounded-xl border border-t-2 transition duration-200 hover:-translate-y-0.5 hover:shadow-none ${
                            isUnmapped
                              ? "border-l-4 border-warning border-t-warning bg-warning-surface"
                              : isVacated
                                ? "border-primary border-t-warning bg-primary/10"
                                : isInUse
                                  ? "border-info border-t-info bg-info-surface"
                                  : "border-t-border bg-card"
                          } ${
                            isSelected
                              ? "border-border ring-2 ring-border/10"
                              : isUnmapped
                                ? "hover:border-warning"
                                : isVacated
                                  ? "hover:border-warning"
                                  : isInUse
                                    ? "hover:border-info"
                                    : "border-[#dce7f8] hover:border-[#c8d8ef] hover:border-t-border"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openResourceBookings(resource)}
                            aria-expanded={isSelected}
                            className="flex flex-1 flex-col px-3 pt-2 text-left"
                          >
                            <div
                              className={`-mx-3 -mt-2 flex items-center gap-2 border-b px-3 py-2 ${
                                isUnmapped
                                  ? "border-warning/30 bg-warning-surface"
                                  : isVacated
                                    ? "border-primary/20 bg-warning"
                                    : isInUse
                                      ? "border-info/30 bg-info-surface"
                                      : "border-border bg-muted/70"
                              }`}
                            >
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                  isUnmapped
                                    ? "bg-warning text-primary-foreground"
                                    : isVacated
                                      ? "bg-primary text-primary-foreground"
                                      : isInUse
                                        ? "bg-info text-primary-foreground"
                                        : resource.isActive === false
                                          ? "bg-muted text-muted-foreground/60"
                                          : "bg-muted text-foreground"
                                }`}
                              >
                                <Icon className="h-4 w-4" />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`truncate text-[13px] font-semibold ${
                                      isUnmapped
                                        ? "text-warning-foreground"
                                        : isVacated
                                          ? "text-warning-foreground"
                                          : isInUse
                                            ? "text-info-foreground"
                                            : "text-foreground"
                                    }`}
                                  >
                                    {resource.name}
                                  </span>

                                  {resource.isActive === false && (
                                    <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                                      Inactive
                                    </span>
                                  )}
                                </div>

                                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10px] text-muted-foreground">
                                  <span className="truncate">
                                    {meta.label}
                                    {resource.zone ? ` · ${resource.zone}` : ""}
                                    {Number(resource.capacity) > 0
                                      ? ` · ${resource.capacity} seat${
                                          Number(resource.capacity) === 1
                                            ? ""
                                            : "s"
                                        }`
                                      : ""}
                                    {Number(resource.stockQty) > 1
                                      ? ` · ${resource.stockQty} units`
                                      : ""}
                                  </span>
                                </div>
                              </div>

                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  isUnmapped
                                    ? "bg-warning text-warning-foreground"
                                    : isVacated
                                      ? "bg-warning text-warning-foreground"
                                      : isInUse
                                        ? "bg-info text-info-foreground"
                                        : "bg-card text-foreground"
                                }`}
                                title={`${todayCount} booking${
                                  todayCount === 1 ? "" : "s"
                                } today`}
                              >
                                <CalendarDays className="h-3 w-3" />
                                {todayCount}
                              </span>

                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
                            </div>

                            {resourceAmenities.length > 0 && (
                              <div className="mt-1.5 flex min-w-0 items-center gap-1 overflow-hidden">
                                {resourceAmenities
                                  .slice(0, 2)
                                  .map((amenity) => (
                                    <span
                                      key={amenity}
                                      className="max-w-[42%] truncate rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium text-foreground"
                                    >
                                      {amenity}
                                    </span>
                                  ))}
                                {resourceAmenities.length > 2 && (
                                  <span className="shrink-0 text-[9px] font-medium text-muted-foreground">
                                    +{resourceAmenities.length - 2}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-1.5 flex min-w-0 items-center gap-2 border-b border-[#e6eefb] pb-1.5">
                              <span
                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                  isUnmapped
                                    ? "border-warning bg-warning-surface text-warning-foreground"
                                    : isVacated
                                      ? "border-primary/30 bg-primary/10 text-warning-foreground"
                                      : live.badge
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                    isUnmapped
                                      ? "bg-warning-surface0"
                                      : isVacated
                                        ? "bg-primary/50"
                                        : live.dot
                                  }`}
                                />
                                {live.label}
                              </span>

                              {live.detail &&
                                (hasVacateTime ? (
                                  <span
                                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-primary-foreground shadow-none ${
                                      isUnmapped
                                        ? "border-warning bg-warning-surface text-warning-foreground"
                                        : isVacated
                                          ? "border-primary/30 bg-primary"
                                          : "border-info bg-info"
                                    }`}
                                  >
                                    <Clock className="h-3.5 w-3.5" />
                                    <span className="text-[9px] font-bold uppercase tracking-wide">
                                      {vacateTimeLabel}
                                    </span>
                                    <span className="rounded bg-card/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                                      {vacateTime}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="truncate text-[10px] font-medium text-muted-foreground">
                                    {live.detail}
                                  </span>
                                ))}
                              {live.upcoming && (
                                <span className="truncate text-[10px] font-medium text-muted-foreground">
                                  {live.upcoming}
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 flex min-h-5 items-center justify-between gap-2">
                              <div className="flex min-w-0 items-baseline gap-1">
                                {Number(resource.price || 0) > 0 ? (
                                  <>
                                    <span className="text-sm font-bold text-foreground">
                                      ₹
                                      {Number(resource.price).toLocaleString(
                                        "en-IN",
                                      )}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                      / night
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-xs font-semibold text-muted-foreground">
                                    No rate set
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mb-2 mt-1 flex flex-wrap items-center gap-1">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  isUnmapped
                                    ? "border border-warning/30 bg-warning-surface/70 text-warning-foreground"
                                    : isVacated
                                      ? "bg-primary/10 text-warning-foreground"
                                      : isInUse
                                        ? "bg-info-surface text-info-foreground"
                                        : "bg-muted text-foreground"
                                }`}
                              >
                                {resource.bookingsTotal || 0} booking
                                {Number(resource.bookingsTotal) === 1
                                  ? ""
                                  : "s"}
                              </span>
                            </div>
                          </button>

                          <div
                            className={`flex items-center gap-2 border-t px-3 py-1.5 ${
                              isVacated
                                ? "border-primary/20 bg-primary/5"
                                : isInUse
                                  ? "border-info/30 bg-info-surface/70"
                                  : "border-[#e6eefb]"
                            }`}
                          >
                            {canCreateResourceBookings && !isUnmapped ? (
                              <Button
                                type="button"
                                size="sm"
                                disabled={resource.isActive === false}
                                onClick={() =>
                                  openCreateBookingForResource(resource)
                                }
                                className="h-7 flex-1 rounded-full border-0 bg-[#f8e9e6] px-2 text-[10px] font-semibold text-[#b93824] shadow-none hover:bg-[#f4ddd9] hover:text-[#a32e1d]"
                              >
                                <Plus className="mr-1 h-3 w-3" />
                                New booking
                              </Button>
                            ) : (
                              <span className="text-[10px] text-muted-foreground/60">
                                View bookings
                              </span>
                            )}

                            {canEditResources && !isUnmapped && (
                              <Link
                                href={`/business/resources?edit=${encodeURIComponent(
                                  resource.id,
                                )}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium transition border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                              >
                                <Pencil className="h-3 w-3 text-foreground" />
                                Edit
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </section>
      )}

      {/* LIST */}
      {typeFilter !== "resource" &&
        (stageOrders.length === 0 ? (
          <Card className="p-8 text-center border-border shadow-none">
            <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-muted text-muted-foreground/60 mb-3">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              No records in this stage
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {activeStageDef && (stageCounts[activeStageDef.key] || 0) > 0
                ? `${stageCounts[activeStageDef.key]} in ${activeStageDef.label}, but none match the selected date/payment filters.`
                : "Nothing matches the current filters."}
            </p>
          </Card>
        ) : (
          <main className="bg-card rounded-xl border border-border shadow-none overflow-hidden">
            <div className="flex flex-col gap-1 px-5 py-3.5 bg-muted/70 border-b border-border sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Current Stage:
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded">
                  {activeStageDef && (
                    <span
                      className={`px-2 py-0.5 rounded border ${ ( STAGE_THEMES[activeStageDef.key] || DEFAULT_STAGE_THEME ).badgeActive }`}
                    >
                      {activeStageDef.label} (
                      {stageCounts[activeStageDef.key] || 0})
                    </span>
                  )}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                Showing{" "}
                <span className="font-semibold text-foreground">
                  {stageOrders.length}
                </span>{" "}
                of <span className="font-semibold text-foreground">{total}</span>{" "}
                matching items
                {activeStageDef &&
                  total !== (stageCounts[activeStageDef.key] || 0) && (
                    <span className="text-muted-foreground/60">
                      {" "}
                      · {stageCounts[activeStageDef.key] || 0} total in this
                      stage
                    </span>
                  )}
              </div>
            </div>
            {/* Mobile Card View */}
            <div className="divide-y divide-border lg:hidden">
              {stageOrders.map((o) => {
                const type = getRecordType(o);
                const customer = o.customer || {};
                const itemCount = Array.isArray(o.items)
                  ? o.items.reduce(
                      (sum, item) => sum + Number(item?.qty || 1),
                      0,
                    )
                  : 0;
                const rowTime = o.scheduledAt || o.createdAt;
                const rowStageKey = stageKeyForStatus(stages, o.status);
                const rowTheme =
                  STAGE_THEMES[rowStageKey] || DEFAULT_STAGE_THEME;
                const statusLabel =
                  getStatusLabel(
                    resolvedStatusConfig,
                    getRecordKind(o) === "booking" ? "bookings" : "orders",
                    o.status,
                  ) || getOrderStatusLabel(o.status);
                const resourceLabel = resourceLabelFor(o);
                const payment = getPaymentState(o);
                const upiPayment = getUpiPaymentForOrder(tenantInfo, o);
                const paymentLabel =
                  payment.key === "paid"
                    ? "Paid"
                    : payment.key === "refunded"
                      ? payment.label
                      : payment.key === "nothing"
                        ? "Nothing to pay"
                        : payment.key === "partial"
                          ? "Partial"
                          : payment.key === "cod"
                            ? "COD"
                            : payment.key === "wallet" ||
                                payment.key === "membership"
                              ? payment.label
                              : "Unpaid";

                return (
                  <div
                    key={o.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openOrder(o)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openOrder(o);
                      }
                    }}
                    className="w-full p-4 text-left transition hover:bg-muted"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-none">
                        {type === "booking" ? (
                          <CalendarDays className="h-5 w-5" />
                        ) : (
                          <ShoppingCart className="h-5 w-5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-foreground">
                            {customer.name || "Unknown customer"}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${ type === "booking" ? "border-info/30 bg-info-surface text-primary" : "border-info/30 bg-info-surface text-info-foreground" }`}
                          >
                            {type === "booking"
                              ? isSalon
                                ? "Appointment"
                                : "Booking"
                              : isSalon
                                ? "Service Order"
                                : "Order"}
                          </span>
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="font-mono font-semibold text-muted-foreground">
                            #{String(o.id).slice(0, 8).toUpperCase()}
                          </span>
                          <span>•</span>
                          <span>{customer.phone || "No phone"}</span>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rowTheme.badge}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                          Schedule
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-foreground">
                          {rowTime ? formatRowTime(rowTime) : "-"}
                          {rowTime ? ` · ${formatRowDate(rowTime)}` : ""}
                        </p>
                        {o.scheduledAt && (
                          <p className="text-[10px] text-muted-foreground">
                            {getDurationMinutes(o)}m
                          </p>
                        )}
                      </div>

                      <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                          {type === "booking"
                            ? isSalon
                              ? "Resource / Table"
                              : "Resource"
                            : "Table / Resource"}
                        </p>
                        <p
                          className={`mt-0.5 flex items-center gap-1 truncate text-xs font-semibold ${ resourceLabel ? "text-foreground" : "text-muted-foreground/60" }`}
                        >
                          <Armchair className="h-3 w-3 shrink-0" />
                          {resourceLabel ||
                            (type === "booking" ? "Not assigned" : "—")}
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                          Items / Payment
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-card px-1 text-[10px] text-foreground ring-1 ring-border">
                            {itemCount > 0 ? itemCount : 0}
                          </span>
                          <span className="truncate">{paymentLabel}</span>
                          {o.paymentScreenshot ? (
                            <a
                              href={o.paymentScreenshot}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 hover:underline"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={o.paymentScreenshot}
                                alt=""
                                className="h-3.5 w-3.5 rounded object-cover"
                              />
                              Proof
                            </a>
                          ) : null}
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2 text-right">
                        <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                          Total
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-foreground">
                          {inr(o.total)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center text-[11px] font-medium ${rowTheme.text}`}
                      >
                        {getStageActionHint(o.status)}
                      </span>
                      <div className="inline-flex items-center gap-2">
                        {upiPayment && (
                          <UpiPayButton
                            payment={upiPayment}
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                          />
                        )}
                        {(rowStageKey === "completed" ||
                          (o.invoiceId && o.invoiceStatus === "issued")) && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openInvoice(o);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-semibold text-muted-foreground transition hover:border-primary hover:text-primary"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Invoice
                          </button>
                        )}
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-muted-foreground">
                          View details
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Desktop Table View */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="min-w-full divide-y divide-border">
                <thead className="bg-card text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-5 text-left w-72" scope="col">
                      Order / Customer Details
                    </th>
                    <th className="py-3 px-4 text-left w-56" scope="col">
                      Lifecycle Progression
                    </th>
                    <th className="py-3 px-4 text-left" scope="col">
                      Schedule &amp; Duration
                    </th>
                    <th className="py-3 px-3 text-center" scope="col">
                      Items
                    </th>
                    <th className="py-3 px-3 text-center" scope="col">
                      Payment
                    </th>
                    <th className="py-3 px-4 text-left" scope="col">
                      Status Badge
                    </th>
                    <th className="py-3 px-5 text-right" scope="col">
                      Total Amount
                    </th>
                    <th className="py-3 px-3 text-right" scope="col">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {stageOrders.map((o) => {
                    const type = getRecordType(o);
                    const customer = o.customer || {};

                    const itemCount = Array.isArray(o.items)
                      ? o.items.reduce(
                          (sum, item) => sum + Number(item?.qty || 1),
                          0,
                        )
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
                    const resourceLabel = resourceLabelFor(o);
                    const upiPayment = getUpiPaymentForOrder(tenantInfo, o);

                    const rowStageKey = stageKeyForStatus(stages, o.status);
                    const rowTheme =
                      STAGE_THEMES[rowStageKey] || DEFAULT_STAGE_THEME;
                    const rowStageIndex = workflowStages.findIndex(
                      (step) => step.key === rowStageKey,
                    );
                    const rowIsCompleted = rowStageKey === "completed";
                    const rowIsCancelled = rowStageKey === "cancelled";
                    const rowIsOrphan = rowStageKey === "orphan";
                    const actionHint = getStageActionHint(o.status);
                    const statusLabel =
                      getStatusLabel(
                        resolvedStatusConfig,
                        getRecordKind(o) === "booking" ? "bookings" : "orders",
                        o.status,
                      ) || getOrderStatusLabel(o.status);
                    return (
                      <tr
                        key={o.id}
                        onClick={() => openOrder(o)}
                        className="hover:bg-muted/80 transition-colors group cursor-pointer"
                      >
                        <td className="py-4 px-5">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-none">
                              {type === "booking" ? (
                                <CalendarDays className="w-5 h-5" />
                              ) : (
                                <ShoppingCart className="w-5 h-5" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-foreground">
                                  {customer.name || "Unknown customer"}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-medium border ${type === "booking" ? "bg-info-surface text-primary border-info/30" : "bg-info-surface text-info-foreground border-info/30"}`}
                                >
                                  {type === "booking"
                                    ? isSalon
                                      ? "Appointment"
                                      : "Booking"
                                    : isSalon
                                      ? "Service Order"
                                      : "Order"}
                                </span>
                              </div>
                              <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                <span className="font-mono text-muted-foreground font-semibold">
                                  #{String(o.id).slice(0, 8).toUpperCase()}
                                </span>
                                <span>•</span>
                                <span>{customer.phone || "No phone"}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <div className="w-48">
                            {workflowStages.length > 0 ? (
                              <div
                                className="grid gap-1 mb-1"
                                style={{
                                  gridTemplateColumns: `repeat(${workflowStages.length}, minmax(0, 1fr))`,
                                }}
                              >
                                {workflowStages.map((step, index) => {
                                  const stepTheme =
                                    STAGE_THEMES[step.key] ||
                                    DEFAULT_STAGE_THEME;
                                  const filled =
                                    rowIsCompleted ||
                                    (!rowIsCancelled &&
                                      !rowIsOrphan &&
                                      rowStageIndex >= 0 &&
                                      index <= rowStageIndex);

                                  return (
                                    <div
                                      key={step.key}
                                                          className={`h-1.5 rounded-full ${filled ? stepTheme.dot : rowIsCancelled ? "bg-danger-surface" : "bg-muted"}`}
                                      title={step.label}
                                    />
                                  );
                                })}
                              </div>
                            ) : (
                              <div
                                                  className={`h-1.5 rounded-full mb-1 ${rowIsCompleted ? "bg-success-surface0" : rowIsCancelled ? "bg-danger" : "bg-muted"}`}
                              />
                            )}
                            <span
                              className={`text-[11px] font-medium flex items-center ${rowTheme.text}`}
                            >
                              {actionHint}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 px-4">
                          <div className="text-foreground font-semibold text-xs md:text-sm">
                            {rowTime ? formatRowTime(rowTime) : "-"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {rowTime ? formatRowDate(rowTime) : "No date"}
                            {o.scheduledAt
                              ? ` · ${getDurationMinutes(o)}m`
                              : ""}
                          </div>
                          {resourceLabel && (
                            <div className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              <Armchair className="h-3 w-3 shrink-0" />
                              <span className="truncate">{resourceLabel}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-3 text-center">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-muted text-xs font-semibold text-foreground">
                            {itemCount > 0 ? itemCount : 0}
                          </span>
                        </td>
                        <td className="py-4 px-3 text-center">
                          {(() => {
                            const ps = getPaymentState(o);
                            if (ps.key === "paid")
                              return (
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-surface text-success border border-success/30">
                                  Paid
                                </span>
                              );
                            if (ps.key === "refunded")
                              return (
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-surface text-info border border-info/30">
                                  {ps.label}
                                </span>
                              );
                            if (ps.key === "nothing")
                              return (
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
                                  Nothing to pay
                                </span>
                              );
                            if (ps.key === "partial")
                              return (
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-surface text-warning-foreground border border-warning/30">
                                  Partial
                                </span>
                              );
                            if (ps.key === "cod")
                              return (
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-foreground border border-border">
                                  COD
                                </span>
                              );
                            if (ps.key === "wallet" || ps.key === "membership")
                              return (
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-surface text-info-foreground border border-info/30">
                                  {ps.label}
                                </span>
                              );
                            return (
                              <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-surface text-danger border border-danger/30">
                                Unpaid
                              </span>
                            );
                          })()}
                          {o.paymentScreenshot ? (
                            <a
                              href={o.paymentScreenshot}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 hover:underline"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={o.paymentScreenshot}
                                alt=""
                                className="h-3.5 w-3.5 rounded object-cover"
                              />
                              Proof
                            </a>
                          ) : null}
                        </td>
                        <td className="py-4 px-4">
                          <div className="inline-flex flex-col items-start">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${rowTheme.badge}`}
                            >
                              {statusLabel}
                            </span>
                            <span className="text-[11px] text-muted-foreground/60 mt-0.5 ml-1">
                              {type === "booking"
                                ? isSalon
                                  ? "Appointments"
                                  : "Bookings"
                                : isSalon
                                  ? "Service Orders"
                                  : "Orders"}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-5 text-right">
                          <span className="text-base font-bold text-foreground">
                            {inr(o.total)}
                          </span>
                        </td>
                        <td className="py-4 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            {upiPayment && (
                              <UpiPayButton
                                payment={upiPayment}
                                size="sm"
                                variant="outline"
                                className="h-8 px-2 text-[11px]"
                              />
                            )}
                            {(rowIsCompleted ||
                              (o.invoiceId && o.invoiceStatus === "issued")) && (
                              <button
                                type="button"
                                title="View invoice"
                                aria-label="View invoice"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openInvoice(o);
                                }}
                                className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary hover:text-primary"
                              >
                                <Receipt className="w-4 h-4" />
                              </button>
                            )}
                            <button className="p-1 rounded-lg transition bg-primary text-primary-foreground hover:bg-primary/90">
                              <svg
                                className="w-5 h-5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  d="M9 5l7 7-7 7"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="2"
                                ></path>
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <footer className="px-5 py-3.5 bg-muted/50 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
              <div>
                Showing page{" "}
                <span className="font-semibold text-foreground">{page}</span> of{" "}
                <span className="font-semibold text-foreground">
                  {totalPages}
                </span>
              </div>
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1 || loading}
                  className="px-3 py-1.5 border border-border rounded-md font-medium text-muted-foreground/60 bg-card disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button className="px-3 py-1.5 border-primary rounded-md font-bold text-primary-foreground bg-primary">
                  {page}
                </button>
                <button
                  onClick={() => setPage(page + 1)}
                  disabled={page >= totalPages || loading}
                  className="px-3 py-1.5 border border-border rounded-md font-medium text-foreground bg-card hover:bg-muted"
                >
                  Next
                </button>
              </div>
            </footer>
          </main>
        ))}

      {/* PAGINATION */}
      {typeFilter !== "resource" && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 shadow-none">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <Select value={String(pageSize)} onValueChange={setPageSize}>
              <SelectTrigger className="h-8 w-[100px] rounded-lg text-sm">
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
              className="h-8 rounded-lg px-3 text-sm border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Prev
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-lg px-3 text-sm border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(page + 1)}
            >
              Next
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* RESOURCE BOOKINGS — replaces the resource directory in place, so
          the detail opens exactly where the cards were instead of below them. */}
      {typeFilter === "resource" && resourceBookingsOpen && (
        <section
          ref={resourceDetailRef}
          className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-card shadow-none"
        >
          {(() => {
            const isUnmapped = Boolean(selectedResource?.isUnmapped);
            const meta = isUnmapped
              ? { label: "Unmapped", icon: AlertTriangle }
              : RESOURCE_TYPE_META[selectedResource?.type] ||
                RESOURCE_TYPE_META.other;
            const ResourceIcon = meta.icon;
            const live = selectedResource
              ? isUnmapped
                ? {
                    badge: "border-warning/30 bg-warning-surface text-warning-foreground",
                    dot: "bg-warning-surface0",
                    label: "Needs assignment",
                    detail: "No resource linked",
                  }
                : getResourceLiveState(selectedResource, resourceNow)
              : null;
            const nowMs = resourceNow.getTime();
            const withMoment = resourceBookings.map((booking) => ({
              booking,
              start: parseBookingMoment(
                booking.scheduledAt || booking.createdAt,
              ),
              end: getBookingEndMoment(booking),
            }));
            const isPast = ({ booking, start, end }) => {
              const status = String(
                booking.bookingStatus || booking.orderStatus || "",
              )
                .trim()
                .toLowerCase();

              if (status === "completed" || status === "cancelled") {
                return true;
              }

              const moment = end || start;

              return moment ? moment.getTime() < nowMs : false;
            };
            const overallUpcoming = withMoment.filter(
              (item) => !isPast(item),
            ).length;
            const overallPast = withMoment.length - overallUpcoming;
            /*
             * Workflow steps for THIS panel, built from the tenant's
             * "bookings" workflow (Settings → Status workflow) rather than
             * the tab-scoped stages the top list uses - the Resources tab
             * runs the "all" union. Plain local derivation (no memo), the
             * same approach the calendar data below takes, keeps the panel
             * render self-contained: labels, step order and the completed/
             * cancelled/orphan buckets therefore always speak bookings.
             */
            const bookingStages = withOrphanStage(
              buildStages(resolvedStatusConfig, "bookings"),
            );
            const bookingSteps = bookingStages.filter(
              (stage) => !stage.terminal && !stage.orphan,
            );
            const stageKeyFor = (booking) =>
              stageKeyForStatus(
                bookingStages,
                booking.bookingStatus || booking.orderStatus || booking.status,
              );
            /*
             * The main listing applies date/pay/status filters server-side;
             * this panel runs the same gates over the bookings already
             * loaded FOR THE OPEN RESOURCE ONLY, so a tenant can never see
             * another resource's bookings here.
             */
            const search = resourceSearch.trim().toLowerCase();
            const resourceFromMs = resourceDateRange?.from
              ? new Date(resourceDateRange.from).getTime()
              : null;
            const resourceToMs = resourceDateRange?.to
              ? new Date(resourceDateRange.to).getTime()
              : null;

            const recordSearchText = (booking) => {
              const recordId =
                booking.bookingId || booking.orderId || booking.id || "";
              const name = booking.customer?.name || "";
              const phone = booking.customer?.phone || "";

              return {
                id: String(recordId).toLowerCase(),
                text: `${name}\n${phone}`.toLowerCase(),
              };
            };

            const scopeFiltered = withMoment.filter((item) => {
              const booking = item.booking;
              const startMs = item.start?.getTime();

              /*
               * Half-open window against the booking's fulfillment moment,
               * the same From >= start / < end shape the main list uses.
               */
              if (
                resourceFromMs !== null &&
                (!startMs || startMs < resourceFromMs)
              ) {
                return false;
              }

              if (resourceToMs !== null && startMs && startMs >= resourceToMs) {
                return false;
              }

              const payStatus = String(booking.paymentStatus || "unpaid")
                .trim()
                .toLowerCase();

              if (resourcePay === "paid" && payStatus !== "paid") {
                return false;
              }

              if (resourcePay === "unpaid" && payStatus === "paid") {
                return false;
              }

              if (search) {
                const needle = recordSearchText(booking);

                if (
                  !needle.id.includes(search) &&
                  !needle.text.includes(search)
                ) {
                  return false;
                }
              }

              return true;
            });

            /*
             * The step cards count the filtered dataset (date + payment +
             * search applied, stage not yet picked), matching the way the
             * main listing's cards describe what the list below can show.
             */
            const stageCountsLocal = {};
            for (const item of scopeFiltered) {
              const key = stageKeyFor(item.booking);

              stageCountsLocal[key] = (stageCountsLocal[key] || 0) + 1;
            }

            /*
             * The step card filter narrows before the All/Upcoming/Past
             * pick, so the view pills count exactly what the list can
             * show instead of driftting behind the active step.
             */
            const stageFiltered = resourceStageFilter
              ? scopeFiltered.filter(
                  (item) => stageKeyFor(item.booking) === resourceStageFilter,
                )
              : scopeFiltered;

            const upcoming = stageFiltered.filter(
              (item) => !isPast(item),
            ).length;
            const past = stageFiltered.filter(isPast).length;
            const views = [
              { value: "all", label: "All", count: stageFiltered.length },
              { value: "upcoming", label: "Upcoming", count: upcoming },
              { value: "past", label: "Past", count: past },
            ];
            const visible = stageFiltered.filter((item) => {
              if (resourceBookingView === "all") return true;

              return resourceBookingView === "upcoming"
                ? !isPast(item)
                : isPast(item);
            });

            /*
             * Client-side pagination over the filtered set, with the same
             * page sizes as the main listing's pager.
             */
            const resourceTotalPages = Math.max(
              Math.ceil(visible.length / resourcePageSize),
              1,
            );
            const resourceSafePage = Math.min(
              Math.max(resourcePage, 1),
              resourceTotalPages,
            );
            const paged = visible.slice(
              (resourceSafePage - 1) * resourcePageSize,
              resourceSafePage * resourcePageSize,
            );

            const resourceActiveStage = resourceStageFilter
              ? bookingStages.find((stage) => stage.key === resourceStageFilter)
              : null;
            const resourceHasActiveFilters =
              Boolean(
                resourceSearch.trim() ||
                resourceDateRange?.from ||
                resourceDateRange?.to,
              ) ||
              resourcePay !== "all" ||
              Boolean(resourceStageFilter);
            const groups = [];

            for (const item of visible) {
              const key = item.start ? getDateKey(item.start) : "unscheduled";
              let group = groups.find((candidate) => candidate.key === key);

              if (!group) {
                group = { key, date: item.start, bookings: [] };
                groups.push(group);
              }

              group.bookings.push(item.booking);
            }

            const dateHeading = (date) => {
              if (!date) return "Unscheduled";
              if (sameDay(date, resourceNow)) return "Today";
              if (sameDay(date, addDays(resourceNow, 1))) return "Tomorrow";
              if (sameDay(date, addDays(resourceNow, -1))) return "Yesterday";

              return date.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "short",
                year: "numeric",
              });
            };

            /*
             * Per-resource calendar data - the same month grid the old
             * site-wide "Calendar View" tab rendered, but built from this
             * resource's booking history only. Plain objects (no memo) keep
             * the derivation local to the panel render.
             */
            const resourceCalendarBookings = {};

            for (const item of withMoment) {
              const dayKey = item.start ? getDateKey(item.start) : null;

              if (!dayKey) continue;

              if (!resourceCalendarBookings[dayKey]) {
                resourceCalendarBookings[dayKey] = [];
              }

              resourceCalendarBookings[dayKey].push(item.booking);
            }

            const resourceGridDays = [];
            const resourceMonthOffset = getFirstDayOfMonth(
              resourceCalendarMonth,
            );
            const resourceMonthLength = getDaysInMonth(resourceCalendarMonth);

            for (let i = 0; i < resourceMonthOffset; i++) {
              resourceGridDays.push(null);
            }

            for (let day = 1; day <= resourceMonthLength; day++) {
              resourceGridDays.push(
                new Date(
                  resourceCalendarMonth.getFullYear(),
                  resourceCalendarMonth.getMonth(),
                  day,
                ),
              );
            }

            const goResourceMonth = (delta) =>
              setResourceCalendarMonth(
                (current) =>
                  new Date(
                    current.getFullYear(),
                    current.getMonth() + delta,
                    1,
                  ),
              );

            const goResourceToday = () => {
              const today = new Date();

              setResourceCalendarMonth(
                new Date(today.getFullYear(), today.getMonth(), 1),
              );
              setResourceCalendarDate(getDateKey(today));
            };

            const resourceDayBookings =
              resourceCalendarBookings[resourceCalendarDate] || [];

            const resourceSelectedDate = resourceCalendarDate
              ? new Date(`${resourceCalendarDate}T12:00:00`)
              : new Date();

            return (
              <>
                <div className="relative overflow-hidden border-b border-border bg-gradient-to-br from-slate-50 via-white to-orange-50/60 px-5 pb-5 pt-4 sm:px-6">
                  <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-500 via-rose-500 to-orange-400" />

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {/* BACK - return to the all-resources directory */}
                      <button
                        type="button"
                        onClick={closeResourceBookings}
                        title="Back to all resources"
                        aria-label="Back to all resources"
                        className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-none transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>

                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-none shadow-none">
                        <ResourceIcon className="h-5 w-5" />
                      </span>

                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <h2 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                          {selectedResource?.name || "Resource"}
                        </h2>

                        {live && (
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${live.badge}`}
                          >
                            {live.label}
                          </span>
                        )}

                        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] font-medium text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          <span className="capitalize">{meta.label}</span>

                          {selectedResource?.zone && (
                            <>
                              <span className="text-muted-foreground/60">·</span>
                              <span>{selectedResource.zone}</span>
                            </>
                          )}

                          {Number(selectedResource?.capacity) > 0 && (
                            <>
                              <span className="text-muted-foreground/60">·</span>
                              <span>
                                {selectedResource.capacity} seat
                                {Number(selectedResource.capacity) === 1
                                  ? ""
                                  : "s"}
                              </span>
                            </>
                          )}

                          {Number(selectedResource?.stockQty) > 1 && (
                            <>
                              <span className="text-muted-foreground/60">·</span>
                              <span>{selectedResource.stockQty} units</span>
                            </>
                          )}

                          {Number(selectedResource?.price || 0) > 0 && (
                            <>
                              <span className="text-muted-foreground/60">·</span>
                              <span className="font-semibold text-primary">
                                ₹
                                {Number(selectedResource.price).toLocaleString(
                                  "en-IN",
                                )}{" "}
                                / night
                              </span>
                            </>
                          )}

                          {live?.detail && (
                            <>
                              <span className="text-muted-foreground/60">·</span>
                              <span className="text-muted-foreground/60">
                                {live.detail}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canCreateResourceBookings && selectedResource && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={selectedResource.isActive === false}
                          onClick={() =>
                            openCreateBookingForResource(selectedResource)
                          }
                          className="h-9 rounded-xl bg-primary text-primary-foreground px-3 text-xs text-primary-foreground shadow-none hover:bg-primary/90"
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          New booking
                        </Button>
                      )}

                      {canEditResources && selectedResource && (
                        <Link
                          href={`/business/resources?edit=${encodeURIComponent(
                            selectedResource.id,
                          )}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold shadow-none transition bg-secondary text-secondary-foreground hover:bg-secondary/80 border-input"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit resource
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl border border-border/80 bg-card/80 px-2 py-2 shadow-none backdrop-blur md:px-3">
                        <div className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground/60 md:text-[10px]">
                          Total bookings
                        </div>
                        <div className="text-base font-bold text-foreground md:text-lg">
                          {resourceBookings.length}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/80 bg-card/80 px-2 py-2 shadow-none backdrop-blur md:px-3">
                        <div className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground/60 md:text-[10px]">
                          Upcoming
                        </div>
                        <div className="text-base font-bold text-success md:text-lg">
                          {overallUpcoming}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/80 bg-card/80 px-2 py-2 shadow-none backdrop-blur md:px-3">
                        <div className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground/60 md:text-[10px]">
                          Past
                        </div>
                        <div className="text-base font-bold text-muted-foreground md:text-lg">
                          {overallPast}
                        </div>
                      </div>
                    </div>

                    {/* DETAIL TABS - bookings list vs. calendar grid,
                        the two views the resource owns */}
                    <div className="inline-flex w-full items-center gap-1 rounded-xl border border-border bg-card p-1 shadow-none lg:w-auto">
                      <button
                        type="button"
                        onClick={() => setResourceDetailTab("bookings")}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${ resourceDetailTab === "bookings" ? "bg-primary text-primary-foreground shadow-none" : "text-muted-foreground hover:bg-muted hover:text-foreground" }`}
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        Bookings
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${ resourceDetailTab === "bookings" ? "bg-card/15 text-primary-foreground" : "bg-muted text-muted-foreground" }`}
                        >
                          {resourceBookings.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setResourceDetailTab("calendar")}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${ resourceDetailTab === "calendar" ? "bg-primary text-primary-foreground shadow-none" : "text-muted-foreground hover:bg-muted hover:text-foreground" }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        Calendar View
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${ resourceDetailTab === "calendar" ? "bg-card/15 text-primary-foreground" : "bg-muted text-muted-foreground" }`}
                        >
                          {resourceBookings.length}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 p-3 sm:p-5">
                  {/*
                    Workflow step cards for THIS resource's bookings - the
                    same step-wise stepper the top All / Orders tabs render,
                    scoped to one resource. The tenant's "bookings"
                    workflow defines the steps; clicking a card narrows the
                    list, clicking it again clears it.
                  */}
                  {selectedResource &&
                    resourceDetailTab === "bookings" &&
                    !resourceBookingsLoading &&
                    resourceBookings.length > 0 && (
                      <section className="rounded-xl border border-border bg-card p-3 shadow-none">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 px-0.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Booking pipeline
                          </span>
                          <span className="text-[11px] text-muted-foreground/60">
                            Click a stage to filter
                          </span>
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-3 md:overflow-visible md:pb-0 xl:grid-cols-5">
                          {bookingStages
                            .filter(
                              (stage) =>
                                !stage.orphan ||
                                (stageCountsLocal[stage.key] || 0) > 0,
                            )
                            .map((stage, index) => {
                              const theme =
                                STAGE_THEMES[stage.key] || DEFAULT_STAGE_THEME;
                              const isActive =
                                resourceStageFilter === stage.key;
                              const count = stageCountsLocal[stage.key] || 0;
                              const isOrphan = Boolean(stage.orphan);
                              const isCancelled = Boolean(stage.cancelled);
                              const kicker = isOrphan
                                ? "Other"
                                : isCancelled
                                  ? "Inactive"
                                  : stage.terminal
                                    ? "Final"
                                    : `Step ${index + 1}`;
                              const hint =
                                STAGE_HINTS[stage.key] || "Workflow step";

                              return (
                                <button
                                  key={stage.key}
                                  type="button"
                                  onClick={() =>
                                    setResourceStageFilter(
                                      isActive ? null : stage.key,
                                    )
                                  }
                                  aria-pressed={isActive}
                                  className={`relative flex min-w-[138px] shrink-0 flex-col overflow-hidden rounded-xl p-2.5 text-left transition duration-200 group hover:-translate-y-0.5 hover:shadow-none focus:outline-none sm:min-w-[150px] md:min-w-0 md:p-3 ${ isActive ?`${theme.activeBg} border-2 ${theme.activeBorder} shadow-none`
                                      : `bg-card border border-border ${theme.hover} shadow-none`
                                  }`}
                                >
                                  <div className="flex w-full items-center justify-between gap-2">
                                    <span
                                      className={`flex items-center text-[10px] font-semibold uppercase tracking-wider ${ isActive ? theme.text : "text-muted-foreground/60" }`}
                                    >
                                      {kicker}
                                    </span>
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${ isActive ? theme.badgeActive : theme.badge }`}
                                    >
                                      {count}
                                    </span>
                                  </div>
                                  <span className="mt-1.5 break-words text-sm font-semibold text-foreground">
                                    {stage.label}
                                  </span>
                                  <span
                                    className={`mt-0.5 line-clamp-1 text-[11px] font-medium ${ isActive ? theme.text : "text-muted-foreground" }`}
                                  >
                                    {hint}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </section>
                    )}

                  {/*
                    FILTER TOOLBAR - the same toolbar the main Bookings
                    listing renders (search, date presets, All Payments,
                    More filters with a custom-range calendar and rows per
                    page, Clear). Applied client-side to the bookings
                    loaded for this resource only.
                  */}
                  {resourceDetailTab === "bookings" &&
                    !resourceBookingsLoading &&
                    resourceBookings.length > 0 && (
                      <section className="rounded-xl border border-border bg-card p-2.5 shadow-none sm:p-3">
                        <div className="flex items-center gap-2">
                          <div className="relative min-w-0 flex-1">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
                            <Input
                              value={resourceSearch}
                              onChange={(e) => {
                                setResourceSearch(e.target.value);
                                setResourcePage(1);
                              }}
                              placeholder="Search name, phone, or booking ID..."
                              aria-label="Search bookings for this resource"
                              className="h-10 w-full rounded-lg border border-border bg-card pl-10 pr-4 text-sm placeholder:text-muted-foreground/60 focus:border-primary/30 focus:outline-none focus:ring-2 focus:ring-warning/40"
                            />
                          </div>

                          <Popover
                            open={resourceBookingFiltersOpen}
                            onOpenChange={setResourceBookingFiltersOpen}
                          >
                            <PopoverTrigger asChild>
                              <Button
                                type="button"
                                size="sm"
                                variant={
                                  resourceHasActiveFilters
                                    ? "default"
                                    : "outline"
                                }
                                className={`h-10 shrink-0 rounded-lg px-3 text-sm font-semibold ${resourceHasActiveFilters ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
                              >
                                <svg
                                  className="mr-1.5 h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                  ></path>
                                </svg>
                                Filters
                              </Button>
                            </PopoverTrigger>

                            <PopoverContent
                              align="end"
                              className="max-h-[80vh] w-[min(300px,calc(100vw-2rem))] space-y-3 overflow-y-auto p-3"
                            >
                              <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  Date range
                                </div>

                                <Select
                                  value={
                                    resourceDateCustomMode
                                      ? "custom"
                                      : resourceDateRange?.key || "all"
                                  }
                                  onValueChange={(value) => {
                                    if (value === "custom") {
                                      setResourceDateCustomMode(true);
                                      setResourceRangeDraft({
                                        from: resourceDateRange?.from
                                          ? new Date(resourceDateRange.from)
                                          : undefined,
                                        to: resourceDateRange?.to
                                          ? new Date(resourceDateRange.to)
                                          : undefined,
                                      });
                                    } else {
                                      setResourceDateCustomMode(false);
                                      setResourceDatePreset(value);
                                    }
                                  }}
                                >
                                  <SelectTrigger
                                    className="h-9 w-full rounded-lg border-border bg-card text-xs"
                                    aria-label="Date range"
                                  >
                                    <SelectValue placeholder="All time" />
                                  </SelectTrigger>

                                  <SelectContent>
                                    {DATE_PRESETS.map((preset) => (
                                      <SelectItem
                                        key={preset.key}
                                        value={preset.key}
                                      >
                                        {preset.label}
                                      </SelectItem>
                                    ))}
                                    <SelectItem value="custom">
                                      Custom range
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  Payment
                                </div>

                                <Select
                                  value={resourcePay}
                                  onValueChange={setResourcePayFilter}
                                >
                                  <SelectTrigger
                                    className="h-9 w-full rounded-lg border-border bg-card text-xs"
                                    aria-label="Payment filter"
                                  >
                                    <SelectValue placeholder="All Payments" />
                                  </SelectTrigger>

                                  <SelectContent>
                                    <SelectItem value="all">
                                      All Payments
                                    </SelectItem>
                                    <SelectItem value="paid">Paid</SelectItem>
                                    <SelectItem value="unpaid">Unpaid</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              {(resourceDateCustomMode ||
                                resourceDateRange?.key === "custom") && (
                                <div className="space-y-1.5 border-t pt-3">
                                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Choose custom dates
                                  </div>

                                  <div className="overflow-auto">
                                    <Calendar
                                      mode="range"
                                      numberOfMonths={1}
                                      selected={resourceRangeDraft}
                                      onSelect={(range) => {
                                        setResourceRangeDraft(range || {});

                                        if (range?.from && range?.to) {
                                          setResourceCustomRange(
                                            dayStartIso(range.from),
                                            dayAfterEndIso(range.to),
                                          );
                                        }
                                      }}
                                    />
                                  </div>
                                </div>
                              )}

                              <div className="flex items-center justify-between gap-2 border-t pt-3">
                                <span className="text-[11px] text-muted-foreground">
                                  Rows per page
                                </span>

                                <Select
                                  value={String(resourcePageSize)}
                                  onValueChange={(value) => {
                                    setResourcePageSize(Number(value));
                                    setResourcePage(1);
                                  }}
                                >
                                  <SelectTrigger className="h-8 w-[100px] text-[11px]">
                                    <SelectValue />
                                  </SelectTrigger>

                                  <SelectContent>
                                    {[10, 25, 50, 100].map((size) => (
                                      <SelectItem
                                        key={size}
                                        value={String(size)}
                                      >
                                        {size} / page
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>

                              {resourceHasActiveFilters && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={clearResourceFilters}
                                  className="h-9 w-full rounded-lg text-sm border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                                >
                                  Clear all filters
                                </Button>
                              )}
                            </PopoverContent>
                          </Popover>
                        </div>

                        {resourceHasActiveFilters && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                            {resourceSearch && (
                              <span className="max-w-full truncate rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                                Search: {resourceSearch}
                              </span>
                            )}
                            {resourceDateRange?.key &&
                              resourceDateRange.key !== "all" && (
                                <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                                  {DATE_PRESETS.find(
                                    (p) => p.key === resourceDateRange.key,
                                  )?.label || "Custom range"}
                                </span>
                              )}
                            {resourcePay !== "all" && (
                              <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium capitalize text-muted-foreground">
                                {resourcePay}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={clearResourceFilters}
                              className="ml-auto rounded-md border border-input bg-secondary px-2 py-1 text-[11px] font-semibold text-secondary-foreground hover:bg-secondary/80"
                            >
                              Clear
                            </button>
                          </div>
                        )}
                      </section>
                    )}

                  {resourceDetailTab === "bookings" ? (
                    <>
                      {resourceBookingsLoading ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading bookings…
                        </div>
                      ) : resourceBookings.length === 0 ? (
                        <div className="py-10 text-center">
                          <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/60" />
                          <p className="mt-2 text-sm font-semibold">
                            {isUnmapped
                              ? "No unlinked bookings"
                              : "No bookings yet"}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {isUnmapped
                              ? "Every booking has a resource linked to it."
                              : "This resource has not been booked yet."}
                          </p>
                        </div>
                      ) : visible.length === 0 ? (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                          {resourceHasActiveFilters
                            ? "No bookings match the selected stage, date or payment filters."
                            : `No ${resourceBookingView} bookings for this resource.`}
                        </div>
                      ) : (
                        <>
                          <main className="bg-card rounded-xl border border-border shadow-none overflow-hidden">
                          <div className="flex flex-col justify-between gap-2 border-b border-border bg-gradient-to-r from-white to-orange-50/40 px-5 py-3.5 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground shrink-0">
                                Current Stage:
                              </span>
                              <span className="text-xs font-semibold px-2 py-0.5 rounded">
                                <span
                                  className={`px-2 py-0.5 rounded border ${ ( STAGE_THEMES[ resourceActiveStage?.key ] || DEFAULT_STAGE_THEME ).badgeActive }`}
                                >
                                  {resourceActiveStage
                                    ? `${resourceActiveStage.label} (${
                                        stageCountsLocal[
                                          resourceActiveStage.key
                                        ] || 0
                                      })`
                                    : `All stages (${stageFiltered.length})`}
                                </span>
                              </span>
                              <span className="text-[11px] text-muted-foreground/60 truncate">
                                Bookings for{" "}
                                {selectedResource?.name || "Resource"}
                              </span>
                            </div>
                            <div className="text-xs text-muted-foreground shrink-0 flex items-center gap-1">
                              <Briefcase className="h-3.5 w-3.5" />
                              Showing{" "}
                              <span className="font-semibold text-foreground">
                                {visible.length}
                              </span>{" "}
                              of{" "}
                              <span className="font-semibold text-foreground">
                                {stageFiltered.length}
                              </span>{" "}
                              matching items
                            </div>
                          </div>
                          <div className="divide-y divide-border lg:hidden">
                            {paged.map(({ booking: o }, index) => {
                              const customer = o.customer || {};
                              const recordId =
                                o.bookingId || o.orderId || o.id || "";
                              const itemCount = Array.isArray(o.items)
                                ? o.items.reduce(
                                    (sum, item) =>
                                      sum + Number(item?.qty || 1),
                                    0,
                                  )
                                : 0;
                              const rowTime =
                                o.scheduledAt || o.createdAt;
                              const statusValue =
                                o.bookingStatus ||
                                o.orderStatus ||
                                o.status ||
                                "";
                              const rowStageKey = stageKeyForStatus(
                                stages,
                                statusValue,
                              );
                              const rowTheme =
                                STAGE_THEMES[rowStageKey] ||
                                DEFAULT_STAGE_THEME;
                              const statusLabel =
                                getStatusLabel(
                                  resolvedStatusConfig,
                                  "bookings",
                                  statusValue,
                                ) ||
                                getOrderStatusLabel(statusValue);
                              const rowTotal = Number(
                                o.total ||
                                  o.orderTotal ||
                                  o.bookingPrice ||
                                  0,
                              );
                              const payment = getPaymentState(o);
                              const paymentLabel =
                                payment.key === "paid"
                                  ? "Paid"
                                  : payment.key === "refunded"
                                    ? payment.label
                                    : payment.key === "nothing"
                                      ? "Nothing to pay"
                                      : payment.key === "partial"
                                        ? "Partial"
                                        : payment.key === "cod"
                                          ? "COD"
                                          : payment.key === "wallet" ||
                                              payment.key === "membership"
                                            ? payment.label
                                            : "Unpaid";

                              return (
                                <button
                                  key={recordId || index}
                                  type="button"
                                  onClick={() =>
                                    o.orderId || o.id
                                      ? openResourceBookingOrder({
                                          orderId: o.orderId || o.id,
                                        })
                                      : undefined
                                  }
                                  className="w-full p-4 text-left transition hover:bg-primary/5/40"
                                >
                                  <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-none">
                                      <CalendarDays className="h-5 w-5" />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="truncate text-sm font-bold text-foreground">
                                          {customer.name ||
                                            "Unknown customer"}
                                        </span>
                                        <span className="rounded border border-info/30 bg-info-surface px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                          {isSalon
                                            ? "Appointment"
                                            : "Booking"}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                                        <span className="font-mono font-semibold text-muted-foreground">
                                          #
                                          {String(recordId)
                                            .slice(0, 8)
                                            .toUpperCase()}
                                        </span>
                                        <span>•</span>
                                        <span>
                                          {customer.phone || "No phone"}
                                        </span>
                                      </div>
                                    </div>

                                    <span
                                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rowTheme.badge}`}
                                    >
                                      {statusLabel}
                                    </span>
                                  </div>

                                  <div className="mt-3 grid grid-cols-2 gap-2">
                                    <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                                        Schedule
                                      </p>
                                      <p className="mt-0.5 text-xs font-semibold text-foreground">
                                        {rowTime
                                          ? formatRowTime(rowTime)
                                          : "-"}
                                        {rowTime
                                          ? ` · ${formatRowDate(rowTime)}`
                                          : ""}
                                      </p>
                                      <p className="text-[10px] text-muted-foreground">
                                        {o.scheduledAt
                                          ? `${getDurationMinutes(o)}m`
                                          : ""}
                                        {o.checkOut
                                          ? ` → ${formatCalendarDate(o.checkOut)}`
                                          : ""}
                                        {Number(o.nights) > 0
                                          ? ` · ${o.nights} night${
                                              Number(o.nights) === 1
                                                ? ""
                                                : "s"
                                            }`
                                          : ""}
                                      </p>
                                    </div>

                                    <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                                        Items / Payment
                                      </p>
                                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-card px-1 text-[10px] text-foreground ring-1 ring-border">
                                          {itemCount > 0 ? itemCount : 0}
                                        </span>
                                        <span className="truncate">
                                          {paymentLabel}
                                        </span>
                                        {o.paymentScreenshot ? (
                                          <a
                                            href={o.paymentScreenshot}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(event) =>
                                              event.stopPropagation()
                                            }
                                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 hover:underline"
                                          >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                              src={o.paymentScreenshot}
                                              alt=""
                                              className="h-3.5 w-3.5 rounded object-cover"
                                            />
                                            Proof
                                          </a>
                                        ) : null}
                                      </p>
                                    </div>

                                    <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2">
                                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                                        Stage
                                      </p>
                                      <p
                                        className={`mt-0.5 flex items-center text-xs font-semibold ${rowTheme.text}`}
                                      >
                                        {getStageActionHint(statusValue)}
                                      </p>
                                    </div>

                                    <div className="rounded-lg border border-border bg-muted/70 px-2.5 py-2 text-right">
                                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                                        Total
                                      </p>
                                      <p className="mt-0.5 text-sm font-bold text-foreground">
                                        {inr(rowTotal)}
                                      </p>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="hidden overflow-x-auto lg:block">
                            <table className="min-w-full divide-y divide-border">
                              <thead className="bg-muted/80 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                <tr>
                                  <th
                                    className="py-3 px-5 text-left w-72"
                                    scope="col"
                                  >
                                    Order / Customer Details
                                  </th>
                                  <th
                                    className="py-3 px-4 text-left w-56"
                                    scope="col"
                                  >
                                    Lifecycle Progression
                                  </th>
                                  <th
                                    className="py-3 px-4 text-left"
                                    scope="col"
                                  >
                                    Schedule &amp; Duration
                                  </th>
                                  <th
                                    className="py-3 px-3 text-center"
                                    scope="col"
                                  >
                                    Items
                                  </th>
                                  <th
                                    className="py-3 px-3 text-center"
                                    scope="col"
                                  >
                                    Payment
                                  </th>
                                  <th
                                    className="py-3 px-4 text-left"
                                    scope="col"
                                  >
                                    Status Badge
                                  </th>
                                  <th
                                    className="py-3 px-5 text-right"
                                    scope="col"
                                  >
                                    Total Amount
                                  </th>
                                  <th
                                    className="py-3 px-3 text-right"
                                    scope="col"
                                  >
                                    Actions
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border text-sm">
                                {paged.map(
                                  ({ booking, start, end }, index) => {
                                    const o = booking;
                                    const customer = o.customer || {};

                                      // Same columns/placeholders as the main
                                      // Orders / Bookings roster, populated from
                                      // this resource's booking rows.
                                      const recordId =
                                        o.bookingId || o.orderId || o.id || "";
                                      const itemCount = Array.isArray(o.items)
                                        ? o.items.reduce(
                                            (sum, item) =>
                                              sum + Number(item?.qty || 1),
                                            0,
                                          )
                                        : 0;
                                      const staffName =
                                        o.assignedStaffId &&
                                        staffNameById(o.assignedStaffId)
                                          ? staffNameById(o.assignedStaffId)
                                          : null;
                                      const hasOverlap =
                                        Boolean(o.scheduledAt) &&
                                        getOverlapCount(
                                          o,
                                          resourceBookings.filter((record) =>
                                            sameDay(
                                              record.scheduledAt,
                                              o.scheduledAt,
                                            ),
                                          ),
                                        ) > 0;

                                      const rowTime =
                                        o.scheduledAt || o.createdAt;
                                      const rowStageKey = stageKeyForStatus(
                                        stages,
                                        o.bookingStatus ||
                                          o.orderStatus ||
                                          o.status,
                                      );
                                      const rowTheme =
                                        STAGE_THEMES[rowStageKey] ||
                                        DEFAULT_STAGE_THEME;
                                      const rowStageIndex =
                                        bookingSteps.findIndex(
                                          (step) => step.key === rowStageKey,
                                        );
                                      const rowIsCompleted =
                                        rowStageKey === "completed";
                                      const rowIsCancelled =
                                        rowStageKey === "cancelled";
                                      const rowIsOrphan =
                                        rowStageKey === "orphan";
                                      const actionHint = getStageActionHint(
                                        o.bookingStatus ||
                                          o.orderStatus ||
                                          o.status,
                                      );
                                      const statusValue =
                                        o.bookingStatus ||
                                        o.orderStatus ||
                                        o.status ||
                                        "";
                                      const statusLabel =
                                        getStatusLabel(
                                          resolvedStatusConfig,
                                          "bookings",
                                          statusValue,
                                        ) || getOrderStatusLabel(statusValue);
                                      const rowTotal = Number(
                                        o.total ||
                                          o.orderTotal ||
                                          o.bookingPrice ||
                                          0,
                                      );

                                      return (
                                        <tr
                                          key={recordId || index}
                                          onClick={() =>
                                            o.orderId || o.id
                                              ? openResourceBookingOrder({
                                                  orderId: o.orderId || o.id,
                                                })
                                              : undefined
                                          }
                                          className="group cursor-pointer transition-colors even:bg-muted/40 hover:bg-primary/5/40"
                                        >
                                          <td className="py-4 px-5">
                                            <div className="flex items-center space-x-3">
                                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-none">
                                                <CalendarDays className="w-5 h-5" />
                                              </div>
                                              <div>
                                                <div className="flex items-center gap-1.5">
                                                  <span className="font-bold text-foreground">
                                                    {customer.name ||
                                                      "Unknown customer"}
                                                  </span>
                                                  <span
                                                    className={`px-1.5 py-0.2 rounded text-[10px] font-medium border bg-info-surface text-primary border-info/30`}
                                                  >
                                                    {isSalon
                                                      ? "Appointment"
                                                      : "Booking"}
                                                  </span>
                                                </div>
                                                <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                                  <span className="font-mono text-muted-foreground font-semibold">
                                                    #
                                                    {String(recordId)
                                                      .slice(0, 8)
                                                      .toUpperCase()}
                                                  </span>
                                                  <span>•</span>
                                                  <span>
                                                    {customer.phone ||
                                                      "No phone"}
                                                  </span>
                                                </div>
                                              </div>
                                            </div>
                                          </td>

                                          <td className="py-4 px-4">
                                            <div className="w-48">
                                              {bookingSteps.length > 0 ? (
                                                <div
                                                  className="grid gap-1 mb-1"
                                                  style={{
                                                    gridTemplateColumns: `repeat(${bookingSteps.length}, minmax(0, 1fr))`,
                                                  }}
                                                >
                                                  {bookingSteps.map(
                                                    (step, stepIndex) => {
                                                      const stepTheme =
                                                        STAGE_THEMES[
                                                          step.key
                                                        ] ||
                                                        DEFAULT_STAGE_THEME;
                                                      const filled =
                                                        rowIsCompleted ||
                                                        (!rowIsCancelled &&
                                                          !rowIsOrphan &&
                                                          rowStageIndex >= 0 &&
                                                          stepIndex <=
                                                            rowStageIndex);

                                                      return (
                                                        <div
                                                          key={step.key}
                                      className={`h-1.5 rounded-full ${filled ? stepTheme.dot : rowIsCancelled ? "bg-danger-surface" : "bg-muted"}`}
                                                          title={step.label}
                                                        />
                                                      );
                                                    },
                                                  )}
                                                </div>
                                              ) : (
                                                <div
                                className={`h-1.5 rounded-full mb-1 ${rowIsCompleted ? "bg-success-surface0" : rowIsCancelled ? "bg-danger" : "bg-muted"}`}
                                                />
                                              )}
                                              <span
                                                className={`text-[11px] font-medium flex items-center ${rowTheme.text}`}
                                              >
                                                {actionHint}
                                              </span>
                                            </div>
                                          </td>

                                          <td className="py-4 px-4">
                                            <div className="text-foreground font-semibold text-xs md:text-sm">
                                              {rowTime
                                                ? formatRowTime(rowTime)
                                                : "-"}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              {rowTime
                                                ? formatRowDate(rowTime)
                                                : "No date"}
                                              {o.scheduledAt
                                                ? ` · ${getDurationMinutes(o)}m`
                                                : ""}
                                              {o.checkOut
                                                ? ` → ${formatCalendarDate(o.checkOut)}`
                                                : ""}
                                              {Number(o.nights) > 0
                                                ? ` · ${o.nights} night${
                                                    Number(o.nights) === 1
                                                      ? ""
                                                      : "s"
                                                  }`
                                                : ""}
                                            </div>
                                          </td>
                                          <td className="py-4 px-3 text-center">
                                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-muted text-xs font-semibold text-foreground">
                                              {itemCount > 0 ? itemCount : 0}
                                            </span>
                                          </td>
                                          <td className="py-4 px-3 text-center">
                                            {(() => {
                                              const ps = getPaymentState(o);
                                              if (ps.key === "paid")
                                                return (
                                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-surface text-success border border-success/30">
                                                    Paid
                                                  </span>
                                                );
                                              if (ps.key === "refunded")
                                                return (
                                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-surface text-info border border-info/30">
                                                    {ps.label}
                                                  </span>
                                                );
                                              if (ps.key === "nothing")
                                                return (
                                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
                                                    Nothing to pay
                                                  </span>
                                                );
                                              if (ps.key === "partial")
                                                return (
                                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-surface text-warning-foreground border border-warning/30">
                                                    Partial
                                                  </span>
                                                );
                                              if (ps.key === "cod")
                                                return (
                                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-muted text-foreground border border-border">
                                                    COD
                                                  </span>
                                                );
                                              if (
                                                ps.key === "wallet" ||
                                                ps.key === "membership"
                                              )
                                                return (
                                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-surface text-info-foreground border border-info/30">
                                                    {ps.label}
                                                  </span>
                                                );
                                              return (
                                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-surface text-danger border border-danger/30">
                                                  Unpaid
                                                </span>
                                              );
                                            })()}
                                          </td>
                                          <td className="py-4 px-4">
                                            <div className="inline-flex flex-col items-start">
                                              <span
                                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${rowTheme.badge}`}
                                              >
                                                {statusLabel}
                                              </span>
                                              <span className="text-[11px] text-muted-foreground/60 mt-0.5 ml-1">
                                                {isSalon
                                                  ? "Appointments"
                                                  : "Bookings"}
                                              </span>
                                            </div>
                                          </td>
                                          <td className="py-4 px-5 text-right">
                                            <span className="text-base font-bold text-foreground">
                                              {inr(rowTotal)}
                                            </span>
                                          </td>
                                          <td className="py-4 px-3 text-right">
                                            <div className="inline-flex items-center justify-end gap-1">
                                              {(rowIsCompleted ||
                                                (o.invoiceId &&
                                                  o.invoiceStatus === "issued")) && (
                                                <button
                                                  type="button"
                                                  tabIndex={-1}
                                                  title="View invoice"
                                                  aria-label="View invoice"
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    openInvoice(o);
                                                  }}
                                                  className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary hover:text-primary"
                                                >
                                                  <Receipt className="w-4 h-4" />
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                tabIndex={-1}
                                                className="p-1 rounded-lg transition bg-primary text-primary-foreground hover:bg-primary/90"
                                              >
                                                <ChevronRight className="w-5 h-5" />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    },
                                  )}
                                </tbody>
                              </table>
                            </div>
                            <footer className="flex flex-col items-center justify-between gap-3 border-t border-border bg-muted/50 px-5 py-3.5 text-xs text-muted-foreground sm:flex-row">
                              <div>
                                Showing{" "}
                                <span className="font-semibold text-foreground">
                                  {visible.length > 0
                                    ? (resourceSafePage - 1) *
                                        resourcePageSize +
                                      1
                                    : 0}
                                  –
                                  {Math.min(
                                    resourceSafePage * resourcePageSize,
                                    visible.length,
                                  )}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-foreground">
                                  {visible.length}
                                </span>{" "}
                                bookings
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() =>
                                    setResourcePage(resourceSafePage - 1)
                                  }
                                  disabled={resourceSafePage <= 1}
                                  className="rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:text-muted-foreground/60"
                                >
                                  Previous
                                </button>
                                <button className="rounded-md bg-primary px-3 py-1.5 font-bold text-primary-foreground hover:bg-primary/90">
                                  {resourceSafePage}
                                </button>
                                <button
                                  onClick={() =>
                                    setResourcePage(resourceSafePage + 1)
                                  }
                                  disabled={
                                    resourceSafePage >= resourceTotalPages
                                  }
                                  className="rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:text-muted-foreground/60"
                                >
                                  Next
                                </button>
                              </div>
                            </footer>
                          </main>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      {/* COMPACT MONTH NAV */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2 shadow-none">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={goResourceToday}
                          className="h-8 rounded-lg px-3 text-xs font-semibold border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                        >
                          Today
                        </Button>

                        <div className="flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label="Previous month"
                            onClick={() => goResourceMonth(-1)}
                            className="h-8 w-8 rounded-lg"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </Button>

                          <div className="min-w-[112px] text-center text-sm font-bold text-foreground">
                            {formatMonthYear(resourceCalendarMonth)}
                          </div>

                          <Button
                            variant="outline"
                            size="icon"
                            aria-label="Next month"
                            onClick={() => goResourceMonth(1)}
                            className="h-8 w-8 rounded-lg"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* MONTH GRID */}
                      <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
                        <div className="grid grid-cols-7 border-b border-border bg-muted/80">
                          {[
                            "Mon",
                            "Tue",
                            "Wed",
                            "Thu",
                            "Fri",
                            "Sat",
                            "Sun",
                          ].map((day) => (
                            <div
                              key={day}
                              className="border-r border-border px-1 py-1.5 text-center text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/60 last:border-r-0 sm:text-[10px]"
                            >
                              {day}
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-7">
                          {resourceGridDays.map((date, index) => {
                            if (!date) {
                              return (
                                <div
                                  key={`empty-${index}`}
                                  className="min-h-[44px] border-b border-r border-border bg-muted/40 sm:min-h-[62px]"
                                />
                              );
                            }

                            const dayKey = getDateKey(date);
                            const dayList =
                              resourceCalendarBookings[dayKey] || [];
                            const dayHasOverlap = dayList.some(
                              (record) => getOverlapCount(record, dayList) > 0,
                            );
                            const dayIsSelected =
                              resourceCalendarDate === dayKey;
                            const dayIsToday = sameDay(date, new Date());

                            return (
                              <button
                                key={dayKey}
                                type="button"
                                onClick={() => setResourceCalendarDate(dayKey)}
                                className={[
                                  "min-h-[44px] border-b border-r border-border p-0.5 text-left transition sm:min-h-[62px] sm:p-1",
                                  "hover:bg-primary/5/60",
                                  dayIsSelected
                                    ? "bg-primary/5 ring-2 ring-inset ring-warning"
                                    : "",
                                ].join(" ")}
                              >
                                <div className="flex items-center justify-between gap-0.5">
                                  <span
                                    className={[
                                      "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                                      dayIsToday
                                        ? "bg-primary text-primary-foreground text-primary-foreground shadow-none"
                                        : "text-foreground",
                                    ].join(" ")}
                                  >
                                    {date.getDate()}
                                  </span>

                                  {dayHasOverlap && (
                                    <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-primary" />
                                  )}
                                </div>

                                {dayList.length > 0 && (
                                  <div className="mt-0.5 space-y-0.5">
                                    {dayList.slice(0, 2).map((record, row) => {
                                      const overlap =
                                        getOverlapCount(record, dayList) > 0;

                                      return (
                                        <div
                                          key={
                                            record.bookingId ||
                                            record.orderId ||
                                            row
                                          }
                                          className={[
                                            "truncate rounded px-1 py-0.5 text-[9px] font-medium leading-tight",
                                            overlap
                                              ? "bg-primary/10 text-warning-foreground dark:bg-warning-surface/60 dark:text-primary/70"
                                              : "border border-primary/10 bg-primary/5 text-primary",
                                          ].join(" ")}
                                        >
                                          {formatTime(record.scheduledAt)}
                                          {record.customer?.name
                                            ? ` · ${record.customer.name}`
                                            : ""}
                                        </div>
                                      );
                                    })}

                                    {dayList.length > 2 && (
                                      <div className="px-1 text-[9px] text-muted-foreground">
                                        +{dayList.length - 2} more
                                      </div>
                                    )}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </Card>

                      {/* SELECTED DAY DETAIL - additional details for the
                          bookings that fall on the clicked day */}
                      <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-gradient-to-r from-white to-orange-50/50 px-3 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <CalendarDays className="h-3.5 w-3.5" />
                            </span>

                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-foreground">
                                {formatCalendarDate(resourceSelectedDate)}
                              </div>

                              <div className="text-[10px] text-muted-foreground">
                                {formatDayName(resourceSelectedDate)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className="px-1.5 py-0 text-[10px]"
                            >
                              {resourceDayBookings.length} booking
                              {resourceDayBookings.length === 1 ? "" : "s"}
                            </Badge>

                            {(() => {
                              const overlapCount = resourceDayBookings.filter(
                                (record) =>
                                  getOverlapCount(record, resourceDayBookings) >
                                  0,
                              ).length;

                              if (overlapCount === 0) return null;

                              return (
                                <Badge className="bg-primary/10 px-1.5 py-0 text-[10px] text-warning-foreground hover:bg-primary/10 dark:bg-warning-surface dark:text-primary/70">
                                  <AlertTriangle className="mr-1 h-3 w-3" />
                                  {overlapCount} overlap
                                </Badge>
                              );
                            })()}
                          </div>
                        </div>

                        {resourceDayBookings.length === 0 ? (
                          <div className="px-4 py-6 text-center">
                            <CalendarDays className="mx-auto mb-1.5 h-6 w-6 text-muted-foreground/60" />

                            <p className="text-xs font-semibold text-foreground">
                              No bookings
                            </p>

                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Nothing scheduled for this day.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y">
                            {resourceDayBookings.map((record, rowIndex) => {
                              const customer = record.customer || {};
                              const end = getScheduledEnd(record);
                              const hasOverlap =
                                getOverlapCount(record, resourceDayBookings) >
                                0;
                              const recordStatus =
                                record.bookingStatus ||
                                record.orderStatus ||
                                "";

                              return (
                                <button
                                  key={
                                    record.bookingId ||
                                    record.orderId ||
                                    `${resourceCalendarDate}-${rowIndex}`
                                  }
                                  type="button"
                                  onClick={() =>
                                    record.orderId
                                      ? openResourceBookingOrder(record)
                                      : undefined
                                  }
                                  className="group w-full px-3 py-2 text-left transition hover:bg-primary/5/50"
                                >
                                  <div
                                    className={[
                                      "grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[76px_minmax(0,1fr)_auto]",
                                      hasOverlap
                                        ? "border-l-2 border-l-warning bg-primary/5/30 dark:bg-warning-surface/10"
                                        : "border-l-2 border-l-transparent",
                                    ].join(" ")}
                                  >
                                    <div>
                                      <div className="text-xs font-bold tabular-nums">
                                        {formatTime(record.scheduledAt)}
                                      </div>

                                      <div className="text-[10px] text-muted-foreground">
                                        {record.checkOut
                                          ? `→ ${formatCalendarDate(record.checkOut)}`
                                          : end
                                            ? `to ${formatTime(end)}`
                                            : "—"}
                                      </div>
                                    </div>

                                    <div className="min-w-0">
                                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                        <span className="truncate text-xs font-semibold">
                                          {customer.name || "Unknown customer"}
                                        </span>

                                        <OrderStatusBadge
                                          status={recordStatus}
                                          mode={record.mode}
                                          config={statusConfig}
                                          className="px-1.5 py-0 text-[10px]"
                                        />

                                        {hasOverlap && (
                                          <Badge className="bg-primary/10 px-1.5 py-0 text-[9px] text-warning-foreground hover:bg-primary/10 dark:bg-warning-surface dark:text-primary/70">
                                            Overlap
                                          </Badge>
                                        )}
                                      </div>

                                      <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[10px] text-muted-foreground">
                                        <span className="truncate">
                                          {customer.phone || "No phone"}
                                        </span>

                                        {record.assignedStaffId &&
                                          staffNameById(
                                            record.assignedStaffId,
                                          ) && (
                                            <span className="inline-flex items-center gap-0.5">
                                              <UserCheck className="h-2.5 w-2.5" />
                                              {staffNameById(
                                                record.assignedStaffId,
                                              )}
                                            </span>
                                          )}

                                        {Number(record.orderCount) > 0 && (
                                          <span>
                                            {record.orderCount} linked order
                                            {record.orderCount === 1 ? "" : "s"}
                                          </span>
                                        )}

                                        {Number(record.nights) > 0 ? (
                                          <span>
                                            {record.nights} night
                                            {record.nights === 1 ? "" : "s"}
                                          </span>
                                        ) : (
                                          <span>
                                            {getDurationMinutes(record)} min
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1 text-right">
                                      <div className="text-sm font-medium tabular-nums">
                                        {inr(record.total ?? record.orderTotal)}
                                      </div>

                                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </Card>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </section>
      )}

      {/* CREATE ORDER / APPOINTMENT DIALOG */}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto rounded-2xl">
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
                    className="text-muted-foreground hover:text-destructive border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
                <div className="mb-2 rounded-md border bg-muted px-2.5 py-2">
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={useCreateMembership}
                        onChange={(e) =>
                          setUseCreateMembership(e.target.checked)
                        }
                        className="h-3.5 w-3.5 accent-success"
                      />
                      Apply membership discount
                    </span>

                    <span className="font-bold text-success">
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

                  <PhoneInput
                    value={createForm.customer.phone}
                    onChange={(phone) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        customer: { ...prev.customer, phone },
                      }))
                    }
                  />
                </div>
              </div>

              {/*
                Order-scoped location, exactly like the edit view: it belongs
                to this record, not to the customer, so it is typed here and
                never copied from the directory. Offered for order modes
                (pickup / delivery / dine-in); bookings and appointments only
                get the table / spot picker below.
              */}
              {orderModes.includes(createForm.mode) && (
                <div className="mt-3">
                  <div className="mb-1 text-xs text-muted-foreground">
                    Booking address / location (optional)
                  </div>

                  <Input
                    value={createForm.customer.address || ""}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        customer: {
                          ...prev.customer,
                          address: e.target.value,
                        },
                      }))
                    }
                    placeholder={
                      createForm.mode === "delivery"
                        ? "Where should this order be delivered?"
                        : "Where does this order happen?"
                    }
                  />
                </div>
              )}

              {bookingModes.includes(createForm.mode) && (
                <div className="mt-3">
                  <div className="mb-1 text-xs text-muted-foreground">
                    Table / spot (optional)
                  </div>

                  {/*
                    One booking may reserve several resources. The checkbox
                    list writes the full selection; the free-text input is
                    kept for tenants without resources.
                  */}
                  {resourceList.length > 0 ? (
                    <div className="space-y-1.5">
                      <ResourceMultiPicker
                        resources={resourceList}
                        selectedIds={createResourceIds}
                        onChange={(nextIds) => {
                          setCreateResourceIds(nextIds);

                          setCreateForm((prev) => ({
                            ...prev,
                            customer: {
                              ...prev.customer,
                              tableNumber: resourceNamesForIds(nextIds),
                            },
                          }));
                        }}
                      />

                      <p className="text-[10px] text-muted-foreground">
                        {createResourceIds.length === 0
                          ? "No table / spot selected"
                          : `${createResourceIds.length} selected · ${resourceNamesForIds(
                              createResourceIds,
                            )}`}
                      </p>
                    </div>
                  ) : (
                    <Input
                      value={createForm.customer.tableNumber || ""}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          customer: {
                            ...prev.customer,
                            tableNumber: e.target.value,
                          },
                        }))
                      }
                      placeholder="Optional"
                    />
                  )}
                </div>
              )}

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

            {/* STAFF ASSIGNMENT (all record types) */}

            {canAssignStaff && (
              <div className="rounded-lg border bg-muted/10 p-3">
                <div className="mb-2 text-xs font-medium text-muted-foreground">
                  Assigned staff
                </div>

                {staffList.length > 0 ? (
                  <>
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
                  </>
                ) : (
                  /*
                   * Said rather than left out. The record is assigned to
                   * the owner on save (see lib/assign-staff.js), so an
                   * empty panel would read as "nobody gets this booking"
                   * - and the tenant has no staff to put there anyway.
                   */
                  <p className="text-xs text-muted-foreground">
                    No active staff members on this team yet - the record is
                    assigned to the business owner.
                  </p>
                )}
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

                {createForm.items.map((item, index) => {
                  const lineTotal =
                    (Number(item.unitPrice) || 0) * (Number(item.qty) || 1);

                  /*
                   * The same qualifiers as the stored order - variant, add-ons,
                   * message and note - folded under the name so the item stays
                   * one row while still saying exactly what was chosen.
                   */
                  const itemMeta = formatOrderItemOptions(item, {
                    messageLabel: resolveProductMessage(tenantInfo || {}).label,
                    includePrices: true,
                    includeNotes: false,
                  }).join(" · ");

                  return (
                    <div
                      key={index}
                      className="flex items-center gap-1.5 rounded-md border px-1.5 py-1"
                    >
                      {createForm.items.length > 1 && (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        {/*
                            Read-only, same as the order lines. The picker is
                            the only way an item gets here, so the name is the
                            catalogue's - the same name the price beside it was
                            read from. Retyping it would let the order
                            disagree with the product it was sold as, and the
                            error would only surface from the customer.
                        */}
                        <div
                          className="truncate text-xs font-semibold"
                          title={String(item.name || "")}
                        >
                          {String(item.name || "").trim() || "Untitled item"}
                        </div>

                        {itemMeta && (
                          <div
                            className="truncate text-[10px] text-muted-foreground"
                            title={itemMeta}
                          >
                            {itemMeta}
                          </div>
                        )}
                      </div>

                      {/*
                          Read-only, same as the order lines. The unit price is
                          the catalogue's and the quantity was set in the
                          picker - so this row reports what was added rather
                          than offering a second, conflicting way to change
                          it.
                      */}
                      <div className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                        <span className="w-14 text-right">
                          {inr(item.unitPrice ?? 0)}
                        </span>

                        <span className="text-[10px]">×</span>

                        <span className="w-8 text-center">{item.qty || 1}</span>

                        <span className="text-[10px]">=</span>

                        <span className="w-16 text-right text-sm font-semibold text-foreground">
                          {inr(lineTotal)}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeCreateItem(index)}
                        aria-label={`Remove ${String(item.name || "item")}`}
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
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
              className="bg-primary text-primary-foreground"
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
        messageLabel={resolveProductMessage(tenantInfo || {}).label}
        onSelect={addCreateItemFromCatalog}
      />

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

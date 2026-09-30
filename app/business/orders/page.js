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
// COMPONENT
// ============================================================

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
  const [subscription, setSubscription] = useState(null);
  const [tenantTemplate, setTenantTemplate] = useState(null);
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
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [walletBalance, setWalletBalance] = useState(null);
  const [membershipAvailable, setMembershipAvailable] = useState(0);
  const [walletAmount, setWalletAmount] = useState("");
  const [walletBusy, setWalletBusy] = useState(false);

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
  }, [draftItems, useDraftMembership, selectedOrder]);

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
          // Only sent while the record is still open — the server
          // refuses a consent change on a completed/cancelled bill.
          ...(canEditMembership(selectedOrder)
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
   * changes. `enabled` comes back false on plans without the wallet module,
   * which is what hides the whole control rather than showing a dead button.
   */
  useEffect(() => {
    const customerId = selectedOrder?.customerId || null;

    setWalletBalance(null);
    setWalletAmount("");
    setMembershipAvailable(0);

    if (!customerId) {
      setWalletEnabled(false);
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

        setWalletEnabled(Boolean(data.enabled));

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
        setSubscription(data.subscription || null);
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
   * The `mode` field is authoritative:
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
  const getRecordType = (order) => {
    const recordMode = String(order?.mode || "").toLowerCase();

    if (
      recordMode === "booking" ||
      recordMode === "appointment" ||
      recordMode === "reservation"
    ) {
      return "booking";
    }

    if (
      recordMode === "pickup" ||
      recordMode === "delivery" ||
      recordMode === "dine-in"
    ) {
      return "order";
    }

    if (order?.scheduledAt) {
      return "booking";
    }

    return "order";
  };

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

  const orderLabel = isSalon ? "Service Orders" : "Orders";
  const bookingLabel = isSalon ? "Appointments" : "Bookings";

  // Default the visible filter to the record type this business supports.
  useEffect(() => {
    if (!tenantTemplate) return;

    if (typeFilter !== "all") return;

    if (!recordCaps.hasOrders && recordCaps.hasBookings) {
      setTypeFilter("booking");
    } else if (!recordCaps.hasBookings && recordCaps.hasOrders) {
      setTypeFilter("order");
    }
  }, [
    tenantTemplate,
    typeFilter,
    recordCaps.hasOrders,
    recordCaps.hasBookings,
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
      <div>
        <h1 className="mb-6 text-3xl font-bold">
          {isSalon ? "Appointments" : "Orders"}
        </h1>

        <Card className="p-8 text-center text-muted-foreground">
          Loading...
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
       pick being edited and only differs while the selector is
       open; locking snaps back to the stored value, which is what
       makes a rejected save visible instead of silently wrong.
    -------------------------------------------------------- */

    const paymentSource = normalizePaymentSource(o.paymentSource);

    const sourceLocked = !sourceUnlocked;

    const chosenSource = sourceLocked
      ? paymentSource
      : normalizePaymentSource(draftPaymentSource);

    /*
     * The membership pot only exists when the record actually carries a
     * membership discount — that is the exact condition under which the
     * completion draw runs, so this cannot offer a pot that would draw
     * nothing.
     */
    const canUseMembership = hasFinalDiscount;

    const canUseWallet = Boolean(selectedOrder.customerId) && walletEnabled;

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

    const sourceOptions = [
      {
        value: "membership",
        label: "Membership wallet",
        available: canUseMembership,
        blockedReason: canUseMembership ? null : "Not a member on this record",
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
            ? "Wallet is not enabled for your plan"
            : "Link a customer to this record first",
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
      <div className="space-y-6">
        {/* HEADER */}

        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={closeOrderDetails}>
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <div className="min-w-0">
            <h1 className="text-2xl font-bold">
              {type === "booking"
                ? isSalon
                  ? "Appointment details"
                  : "Booking details"
                : "Order details"}
            </h1>

            <p className="text-sm text-muted-foreground">
              #{String(o.id).slice(0, 8).toUpperCase()}
            </p>
          </div>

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
              className="ml-auto"
              onClick={() => window.open(invoiceShareUrl, "_blank")}
            >
              <Receipt className="mr-2 h-4 w-4" />
              {o.invoiceStatus === "cancelled"
                ? "View cancelled invoice"
                : "View invoice"}
              {o.invoiceNumber ? ` · ${o.invoiceNumber}` : ""}
            </Button>
          )}
        </div>

        {/* CUSTOMER */}

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <User className="h-4 w-4" />
              Customer
            </h2>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCustomerPickerFor("edit");
                  setCustomerPickerOpen(true);
                }}
              >
                <User className="mr-1.5 h-3.5 w-3.5" />
                {draftCustomerId ? "Change link" : "Link existing"}
              </Button>

              <Badge>
                {type === "booking"
                  ? isSalon
                    ? "Appointment"
                    : "Booking"
                  : "Order"}
              </Badge>
            </div>
          </div>

          {draftCustomerId && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />

              <span className="min-w-0 flex-1">
                Linked to a customer directory record
                {draftCustomer.name ? (
                  <>
                    {" "}
                    — <span className="font-medium">{draftCustomer.name}</span>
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
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* MEMBERSHIP CONSENT — same opt-in control as the counter */}

          {membershipEditable && (
            <div className="mb-4 rounded-md border bg-neutral-50 px-2.5 py-2">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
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

              <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
                👑 {draftCustomerMembership.planName || "Membership"} ·{" "}
                {inr(draftCustomerMembership.remaining)} balance left · the
                discount is deducted when the record is completed.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-xs text-muted-foreground">Name</div>

              <Input
                value={draftCustomer.name || ""}
                onChange={(e) =>
                  setDraftCustomer((prev) => ({
                    ...prev,
                    name: e.target.value,
                  }))
                }
                placeholder="Customer name"
              />
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">Phone</div>

              <Input
                value={draftCustomer.phone || ""}
                onChange={(e) =>
                  setDraftCustomer((prev) => ({
                    ...prev,
                    phone: e.target.value,
                  }))
                }
                placeholder="Mobile number"
              />
            </div>

            {draftCustomer.address && (
              <div className="sm:col-span-2">
                <div className="text-xs text-muted-foreground">Address</div>

                <div className="flex items-start gap-2 font-medium">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />

                  <span className="whitespace-pre-line">
                    {draftCustomer.address}
                  </span>
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* INFORMATION */}

        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            {type === "booking" ? (
              <CalendarDays className="h-4 w-4" />
            ) : (
              <ShoppingBag className="h-4 w-4" />
            )}

            {type === "booking"
              ? isSalon
                ? "Appointment information"
                : "Booking information"
              : "Order information"}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs text-muted-foreground">
                {type === "booking" ? "Booking ID" : "Order ID"}
              </div>

              <div className="break-all font-medium">
                {String(o.id).toUpperCase()}
              </div>
            </div>

            <div>
              <div className="text-xs text-muted-foreground">Status</div>

              <select
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value)}
                className="mt-1 rounded-md border bg-background px-2 py-1 text-sm capitalize outline-none focus:ring-2 focus:ring-ring"
              >
                {ALLOWED_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="text-xs text-muted-foreground">Type</div>

              <div className="font-medium">{getTypeLabel(o)}</div>
            </div>

            {o.mode && (
              <div>
                <div className="text-xs text-muted-foreground">Mode</div>

                <div className="font-medium capitalize">
                  {o.mode.replace(/_/g, " ")}
                </div>
              </div>
            )}

            <div>
              <div className="text-xs text-muted-foreground">Created</div>

              <div className="font-medium">
                {o.createdAt ? formatDateTime(o.createdAt) : "Not available"}
              </div>
            </div>

            {o.scheduledAt && (
              <div>
                <div className="text-xs text-muted-foreground">Scheduled</div>

                <input
                  type="datetime-local"
                  value={draftScheduledAt}
                  onChange={(e) => setDraftScheduledAt(e.target.value)}
                  className="mt-1 rounded-md border bg-background px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            )}

            {o.scheduledAt && (
              <div>
                <div className="text-xs text-muted-foreground">Duration</div>

                <div className="font-medium">
                  {getDurationMinutes(o)} minutes
                </div>
              </div>
            )}

            {o.scheduledAt && (
              <div>
                <div className="text-xs text-muted-foreground">Ends</div>

                <div className="font-medium">
                  {formatTime(getScheduledEnd(o))}
                </div>
              </div>
            )}

            {o.occasion && (
              <div>
                <div className="text-xs text-muted-foreground">Occasion</div>

                <div className="font-medium">{o.occasion}</div>
              </div>
            )}
          </div>
        </Card>

        {/* ASSIGNED STAFF (bookings / appointments) */}

        {type === "booking" && (
          <Card className="p-5">
            <h2 className="mb-4 flex items-center gap-2 font-semibold">
              <UserCheck className="h-4 w-4" />
              Assigned staff
            </h2>

            {canAssignStaff ? (
              <>
                {staffList.length > 0 ? (
                  <>
                    <select
                      value={draftStaffId}
                      onChange={(e) => setDraftStaffId(e.target.value)}
                      className="w-full rounded-md border bg-background px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="">Unassigned</option>

                      {staffList.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No active staff members on this team yet.
                  </p>
                )}

                <div className="mt-2">
                  <AvailabilityWarning
                    availability={draftAvailability}
                    checking={availabilityChecking}
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1 text-sm">
                <div className="font-medium">
                  {draftStaffId && staffNameById(draftStaffId)
                    ? staffNameById(draftStaffId)
                    : "Unassigned"}
                </div>

                {draftStaffId && (
                  <div className="text-xs text-muted-foreground">
                    Only the owner or a manager can change staff assignment.
                  </div>
                )}
              </div>
            )}
          </Card>
        )}

        {/* OVERLAP WARNING */}

        {type === "booking" &&
          o.scheduledAt &&
          getOverlapCount(
            o,
            bookingRecords.filter((record) =>
              sameDay(record.scheduledAt, o.scheduledAt),
            ),
          ) > 0 && (
            <Card className="border-orange-300 bg-orange-50 p-5 dark:border-orange-900 dark:bg-orange-950/30">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />

                <div>
                  <div className="font-semibold text-orange-900 dark:text-orange-200">
                    Overlapping {isSalon ? "appointments" : "bookings"}
                  </div>

                  <p className="mt-1 text-sm text-orange-800 dark:text-orange-300">
                    This {isSalon ? "appointment" : "booking"} overlaps with
                    another scheduled record on the same date.
                  </p>
                </div>
              </div>
            </Card>
          )}

        {/* ITEMS */}

        <Card className="p-5">
          <h2 className="mb-4 font-semibold">
            {type === "booking"
              ? isSalon
                ? "Services"
                : "Items"
              : "Order items"}
          </h2>

          <div className="space-y-4">
            {draftItems.length > 0 ? (
              draftItems.map((item, index) => (
                <div key={index} className="rounded-lg border p-4">
                  <div className="grid gap-3 sm:grid-cols-[1fr_70px_110px_auto_36px] sm:items-center">
                    <div className="min-w-0">
                      <Input
                        value={item.name || ""}
                        onChange={(e) =>
                          updateDraftItem(index, "name", e.target.value)
                        }
                        placeholder="Item / service name"
                        className="font-medium"
                      />

                      {item.variantLabel && (
                        <div className="mt-1 text-sm text-muted-foreground">
                          {item.variantLabel}
                        </div>
                      )}

                      {item.eggChoice && (
                        <div className="mt-1 text-sm text-muted-foreground">
                          Egg choice: {item.eggChoice}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1 text-xs text-muted-foreground">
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
                      />
                    </div>

                    <div>
                      <div className="mb-1 text-xs text-muted-foreground">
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
                      />
                    </div>

                    <div className="whitespace-nowrap font-semibold">
                      {inr(
                        (Number(item.unitPrice) || 0) * (Number(item.qty) || 1),
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeDraftItem(index)}
                      aria-label="Remove item"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {Array.isArray(item.addons) && item.addons.length > 0 && (
                    <div className="mt-3 border-t pt-3">
                      <div className="mb-2 text-xs font-medium text-muted-foreground">
                        Add-ons
                      </div>

                      <div className="space-y-1">
                        {item.addons.map((addon, addonIndex) => (
                          <div
                            key={addonIndex}
                            className="flex justify-between text-sm"
                          >
                            <span>{addon.name}</span>
                            <span>{inr(addon.price)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="text-sm text-muted-foreground">
                No items found.
              </div>
            )}
          </div>

          <div className="mt-4 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPickerTarget("edit");
                setPickerOpen(true);
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add {isSalon ? "service" : "product"}
            </Button>
          </div>
        </Card>

        {/* CAKE MESSAGE */}

        {o.cakeMessage && (
          <Card className="p-5">
            <h2 className="mb-2 font-semibold">Cake message</h2>

            <div className="rounded-lg bg-muted p-3 text-sm">
              {o.cakeMessage}
            </div>
          </Card>
        )}

        {/* NOTES */}

        {o.notes && (
          <Card className="p-5">
            <h2 className="mb-2 font-semibold">Notes</h2>

            <div className="whitespace-pre-line rounded-lg bg-muted p-3 text-sm">
              {o.notes}
            </div>
          </Card>
        )}

        {/* PRICE */}

        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Payment summary</h2>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{inr(draftSubtotal)}</span>
            </div>

            {showDeliveryFee && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Delivery fee</span>
                <span>{inr(o.deliveryFee)}</span>
              </div>
            )}

            {membershipDiscount > 0 && (
              <div className="flex justify-between text-green-700">
                <span>
                  Membership discount
                  {membershipItems.length > 0 && (
                    <span className="block pt-0.5 text-xs font-normal text-muted-foreground">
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

                <span>−{inr(membershipDiscount)}</span>
              </div>
            )}

            {/*
              Credit drawn from the membership allowance to pay the bill.
              This is the amount actually deducted — NOT the discount.
            */}
            {membershipWalletPaid > 0 && (
              <div className="flex justify-between text-blue-700">
                <span>Paid from membership wallet</span>
                <span>−{inr(membershipWalletPaid)}</span>
              </div>
            )}

            {/* General wallet, for orders paid at checkout */}
            {generalWalletPaid > 0 && (
              <div className="flex justify-between text-blue-700">
                <span>Paid from wallet</span>
                <span>−{inr(generalWalletPaid)}</span>
              </div>
            )}

            {/* Bill after discounts but before wallet payment */}
            {walletPaid > 0 && (
              <div className="flex justify-between border-t pt-3">
                <span className="text-muted-foreground">
                  Bill after membership discount
                </span>
                <span>{inr(finalBill)}</span>
              </div>
            )}

            <div className="flex justify-between border-t pt-3 text-lg font-bold">
              <span>Amount to be paid</span>
              <span>{inr(amountDue)}</span>
            </div>

            {activePreview && (
              <p className="text-xs text-muted-foreground">
                Discount recalculated — save to apply.
              </p>
            )}
          </div>
        </Card>

        {/* PAYMENT DETAILS (editable) */}

        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <CreditCard className="h-4 w-4" />
            Payment details
          </h2>

          {(membershipDiscount > 0 ||
            walletPaid > 0 ||
            pointsDiscount > 0 ||
            o.membershipApplied === false) && (
            <div className="mb-4 space-y-1.5 rounded-lg bg-muted p-3 text-sm">
              {membershipDiscount > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Membership discount
                  </span>

                  <span className="font-semibold text-green-700">
                    −{inr(membershipDiscount)}
                  </span>
                </div>
              )}

              {o.membershipApplied === false && membershipDiscount <= 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Membership not applied
                  </span>

                  <span className="font-semibold">—</span>
                </div>
              )}

              {membershipWalletPaid > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Paid from membership wallet
                  </span>

                  <span className="font-semibold text-blue-700">
                    {inr(membershipWalletPaid)}
                  </span>
                </div>
              )}

              {generalWalletPaid > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Paid from wallet
                  </span>

                  <span className="font-semibold text-blue-700">
                    {inr(generalWalletPaid)}
                  </span>
                </div>
              )}

              {pointsDiscount > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Paid via points</span>

                  <span className="font-semibold">{inr(pointsDiscount)}</span>
                </div>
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
                  <p className="pt-1 text-xs text-muted-foreground">
                    Membership credit is applied when this order is completed —
                    up to {inr(finalBill)}, or whatever the member has left.
                  </p>
                )}

              {walletOverpaid > 0 && (
                <p className="pt-1 text-xs text-amber-700">
                  {inr(walletPaid)} was deducted from the wallet against a bill
                  of {inr(finalBill)}. The excess {inr(walletOverpaid)} has not
                  been returned.
                </p>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                Payment type
              </div>

              <select
                value={draftPaymentType}
                onChange={(e) => setDraftPaymentType(e.target.value)}
                className="w-full rounded-md border bg-background px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">Not set</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                Amount paid (₹)
              </div>

              <Input
                type="number"
                min={0}
                value={draftPaymentAmount}
                onChange={(e) =>
                  setDraftPaymentAmount(Number(e.target.value) || 0)
                }
              />
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                Payment status
              </div>

              <select
                value={draftPaymentStatus}
                onChange={(e) => setDraftPaymentStatus(e.target.value)}
                className="w-full rounded-md border bg-background px-2 py-2 text-sm capitalize outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="unpaid">Unpaid</option>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>

          {/*
            One pot settles this record. Options outside the current
            selection stay disabled until "Change payment method" is
            pressed, and unavailable ones say why rather than just
            greying out.

            Saving the source is part of the normal record save — it moves
            no money. Taking or returning wallet balance is a separate
            action because it commits its own transaction, so a failed
            save cannot leave a customer debited against an unsaved bill.
          */}
          <div className="mt-5 rounded-lg border border-dashed p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold">Paid using</div>

              {sourceLocked ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setSourceUnlocked(true)}
                >
                  Change payment method
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setSourceUnlocked(false)}
                >
                  Done
                </Button>
              )}
            </div>

            <div className="space-y-2">
              {sourceOptions.map((option) => {
                const isActive = chosenSource === option.value;

                /*
                 * The current selection is never disabled, even when it
                 * has become unavailable — greying out a checked option
                 * reads as a broken control and leaves no way back. It is
                 * simply not re-selectable, which is what the others are.
                 */
                const isDisabled =
                  !isActive && (sourceLocked || !option.available);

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
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm ${
                      isDisabled
                        ? "cursor-not-allowed border-muted/40 bg-muted/20 opacity-60"
                        : isActive
                          ? "border-primary bg-primary/5"
                          : "hover:border-primary/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentSource"
                      value={option.value}
                      checked={isActive}
                      disabled={isDisabled}
                      onChange={() => setDraftPaymentSource(option.value)}
                      className="mt-0.5"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{option.label}</div>

                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {isActive
                          ? activeDetail
                          : (option.blockedReason ?? option.detail)}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {!sourceLocked && (
              <p className="mt-3 text-xs text-muted-foreground">
                {chosenSource === paymentSource
                  ? "Pick a method, then save the record. Changing the method does not move money."
                  : `Save the record to switch to ${sourceOptions.find((o) => o.value === chosenSource)?.label}. Changing the method does not move money.`}
              </p>
            )}
          </div>

          {walletEnabled &&
            selectedOrder.customerId &&
            o.status !== "cancelled" && (
              <div className="mt-4 rounded-lg border border-dashed p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <Wallet className="h-4 w-4" />
                    Customer wallet balance
                  </div>

                  <div className="text-sm text-muted-foreground">
                    Balance{" "}
                    <span className="font-semibold text-foreground">
                      {inr(walletBalance ?? 0)}
                    </span>
                  </div>
                </div>

                {/*
                  Only offered when the wallet is the selected source, or
                  when there is already a general draw to hand back —
                  returning money does not require the source to stay put.
                */}
                {paymentSource === "wallet" || generalWalletPaid > 0 ? (
                  <>
                    {paymentSource !== "wallet" && (
                      <p className="mb-3 text-xs text-amber-700">
                        {inr(generalWalletPaid)} is currently taken from this
                        wallet. Return it before recording a different payment
                        method.
                      </p>
                    )}

                    {paymentSource === "wallet" && walletSpendable <= 0 && (
                      <p className="mb-3 text-xs text-muted-foreground">
                        {reservedForMembership > 0
                          ? `Nothing is left for the wallet — ${inr(reservedForMembership)} of this bill is reserved for membership credit, which is applied first.`
                          : "Nothing further is payable from the wallet on this record."}
                      </p>
                    )}

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="w-40">
                        <div className="mb-1 text-xs text-muted-foreground">
                          Amount (₹)
                        </div>

                        <Input
                          type="number"
                          min={0}
                          step="1"
                          placeholder={
                            paymentSource === "wallet" && walletSpendable > 0
                              ? String(Math.round(walletSpendable))
                              : String(Math.round(generalWalletPaid))
                          }
                          value={walletAmount}
                          onChange={(e) => setWalletAmount(e.target.value)}
                          disabled={walletBusy}
                        />
                      </div>

                      {paymentSource === "wallet" && walletSpendable > 0 && (
                        <Button
                          type="button"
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
                        >
                          {walletBusy ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <Wallet className="mr-2 h-4 w-4" />
                          )}
                          Take from wallet
                        </Button>
                      )}

                      {generalWalletPaid > 0 && (
                        <Button
                          type="button"
                          variant="outline"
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
                        >
                          Return to wallet
                        </Button>
                      )}
                    </div>

                    <p className="mt-3 text-xs text-muted-foreground">
                      Saved separately from the record fields above — changing
                      the status or items and saving will not move wallet
                      balance.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Select “Customer wallet” above to take payment from this
                    balance.
                  </p>
                )}
              </div>
            )}
        </Card>

        {/* CLOSE */}

        <div className="flex flex-wrap justify-center gap-2 pb-6">
          <Button variant="outline" onClick={closeOrderDetails}>
            <X className="mr-2 h-4 w-4" />
            Back to {isSalon ? "appointments" : "orders"}
          </Button>

          <Button
            onClick={saveOrderChanges}
            disabled={orderSaving}
            className="bg-gradient-to-r from-orange-500 to-rose-500"
          >
            {orderSaving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-2 h-4 w-4" />
            )}

            {orderSaving ? "Saving..." : "Save changes"}
          </Button>
        </div>

        {/* HISTORY / ACTIVITY TIMELINE */}

        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <History className="h-4 w-4" />
            Activity history
          </h2>

          {historyLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading history…
            </div>
          ) : historyEvents.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No activity recorded for this record yet.
            </p>
          ) : (
            <ol className="relative ml-2 space-y-5 border-l border-border pl-5">
              {historyEvents.map((event) => (
                <li key={event.id} className="relative">
                  <span
                    className={[
                      "absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-background",
                      event.eventType === "created"
                        ? "bg-primary"
                        : event.eventType === "status_changed"
                          ? "bg-emerald-500"
                          : event.eventType === "payment_changed"
                            ? "bg-amber-400"
                            : "bg-muted-foreground/50",
                    ].join(" ")}
                  />

                  <div className="text-sm font-medium">{event.summary}</div>

                  <div className="text-xs text-muted-foreground">
                    {event.changedByName || "System"}
                    {event.changedByName ? " · " : " · "}
                    {event.createdAt ? formatDateTime(event.createdAt) : ""}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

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
  // CALENDAR VIEW
  // ============================================================

  if (typeFilter === "calendar") {
    const selectedDateObject = selectedCalendarDate
      ? new Date(`${selectedCalendarDate}T12:00:00`)
      : new Date();

    return (
      <div>
        {/* HEADER */}

        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setTypeFilter("all")}
              aria-label="Back to orders"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>

            <div>
              <h1 className="text-3xl font-bold">
                {isSalon ? "Appointments Calendar" : "Bookings Calendar"}
              </h1>

              <p className="mt-1 text-sm text-muted-foreground">
                View scheduled {isSalon ? "appointments" : "bookings"} and
                identify overlapping time slots.
              </p>
            </div>
          </div>

          <Button variant="outline" onClick={goToToday}>
            Today
          </Button>
        </div>

        {/* MONTH CALENDAR */}

        <Card className="overflow-hidden">
          {/* MONTH HEADER */}

          <div className="flex items-center justify-between border-b p-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={goToPreviousMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>

            <div className="text-lg font-bold">
              {formatMonthYear(calendarMonth)}
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={goToNextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>

          {/* WEEK DAYS */}

          <div className="grid grid-cols-7 border-b bg-muted/30">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div
                key={day}
                className="px-1 py-3 text-center text-xs font-semibold text-muted-foreground sm:text-sm"
              >
                {day}
              </div>
            ))}
          </div>

          {/* DAYS */}

          <div className="grid grid-cols-7">
            {calendarDays.map((date, index) => {
              if (!date) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="min-h-[76px] border-b border-r bg-muted/10 sm:min-h-[105px]"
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
                    "relative min-h-[76px] border-b border-r p-1.5 text-left transition sm:min-h-[105px] sm:p-2",
                    "hover:bg-muted/50",
                    isSelected
                      ? "bg-primary/5 ring-2 ring-inset ring-primary"
                      : "",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={[
                        "flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium",
                        isToday ? "bg-primary text-primary-foreground" : "",
                      ].join(" ")}
                    >
                      {date.getDate()}
                    </span>

                    {hasOverlap && (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-950"
                        title="Overlapping bookings"
                      >
                        <AlertTriangle className="h-3 w-3" />
                      </span>
                    )}
                  </div>

                  {records.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {records.slice(0, 3).map((record) => {
                        const overlap = getOverlapCount(record, records) > 0;

                        return (
                          <div
                            key={record.id}
                            className={[
                              "truncate rounded px-1.5 py-1 text-[10px] font-medium sm:text-xs",
                              overlap
                                ? "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300"
                                : "bg-primary/10 text-primary",
                            ].join(" ")}
                          >
                            {formatTime(record.scheduledAt)}
                          </div>
                        );
                      })}

                      {records.length > 3 && (
                        <div className="px-1 text-[10px] text-muted-foreground sm:text-xs">
                          +{records.length - 3} more
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* LEGEND */}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
            Scheduled
          </div>

          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
            Overlapping
          </div>
        </div>

        {/* SELECTED DATE */}

        <Card className="mt-6 overflow-hidden">
          <div className="border-b bg-muted/20 p-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold">
                  {formatCalendarDate(selectedDateObject)}
                </h2>

                <p className="text-sm text-muted-foreground">
                  {formatDayName(selectedDateObject)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {selectedDayRecords.length}{" "}
                  {selectedDayRecords.length === 1
                    ? isSalon
                      ? "appointment"
                      : "booking"
                    : isSalon
                      ? "appointments"
                      : "bookings"}
                </Badge>

                {selectedDayOverlapRecords.length > 0 && (
                  <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-300">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    {selectedDayOverlapRecords.length} overlapping
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {selectedDayRecords.length === 0 ? (
            <div className="p-10 text-center">
              <CalendarDays className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50" />

              <p className="font-medium">
                No {isSalon ? "appointments" : "bookings"} scheduled
              </p>

              <p className="mt-1 text-sm text-muted-foreground">
                There are no scheduled records for this date.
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
                    className="group w-full text-left"
                  >
                    <div
                      className={[
                        "relative p-4 transition hover:bg-muted/40 sm:p-5",
                        hasOverlap
                          ? "border-l-4 border-l-orange-500 bg-orange-50/40 dark:bg-orange-950/10"
                          : "border-l-4 border-l-transparent",
                      ].join(" ")}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        {/* TIME */}

                        <div className="flex shrink-0 items-start gap-3 sm:w-32">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Clock className="h-5 w-5" />
                          </div>

                          <div>
                            <div className="font-bold">
                              {formatTime(record.scheduledAt)}
                            </div>

                            <div className="text-xs text-muted-foreground">
                              to {formatTime(end)}
                            </div>
                          </div>
                        </div>

                        {/* DETAILS */}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">
                              {customer.name || "Unknown customer"}
                            </span>

                            <Badge variant="outline">
                              {getTypeLabel(record)}
                            </Badge>

                            <OrderStatusBadge status={record.status} />

                            {record.invoiceId && (
                              <Badge
                                variant="outline"
                                className="gap-1 text-muted-foreground"
                                title="Invoice available in order details"
                              >
                                <Receipt className="h-3 w-3" />
                                {record.invoiceNumber || "Invoice"}
                              </Badge>
                            )}

                            {hasOverlap && (
                              <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-300">
                                <AlertTriangle className="mr-1 h-3 w-3" />
                                Overlapping
                              </Badge>
                            )}
                          </div>

                          <div className="mt-1 text-sm text-muted-foreground">
                            {customer.phone || "No phone number"}
                          </div>

                          {record.assignedStaffId &&
                            staffNameById(record.assignedStaffId) && (
                              <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                <UserCheck className="h-3 w-3" />
                                {staffNameById(record.assignedStaffId)}
                              </div>
                            )}

                          {Array.isArray(record.items) &&
                            record.items.length > 0 && (
                              <div className="mt-3 space-y-1">
                                {record.items.slice(0, 2).map((item, index) => (
                                  <div key={index} className="text-sm">
                                    {item.qty || 1} × {item.name}
                                  </div>
                                ))}

                                {record.items.length > 2 && (
                                  <div className="text-xs text-muted-foreground">
                                    +{record.items.length - 2} more
                                  </div>
                                )}
                              </div>
                            )}

                          {hasOverlap && (
                            <div className="mt-3 rounded-lg border border-orange-200 bg-orange-100/70 px-3 py-2 text-xs text-orange-800 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300">
                              <div className="font-semibold">
                                Conflicts with{" "}
                                {overlaps.length === 1
                                  ? "another"
                                  : `${overlaps.length} other`}{" "}
                                {isSalon ? "appointment" : "booking"}
                                {overlaps.length > 1 ? "s" : ""}
                              </div>

                              <div className="mt-1">
                                {overlaps
                                  .sort(
                                    (a, b) =>
                                      new Date(a.scheduledAt) -
                                      new Date(b.scheduledAt),
                                  )
                                  .map(
                                    (overlap) =>
                                      `${formatTime(overlap.scheduledAt)} · ${
                                        overlap.customer?.name ||
                                        "Unknown customer"
                                      }`,
                                  )
                                  .join("  •  ")}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* TOTAL */}

                        <div className="flex shrink-0 items-center justify-between gap-4 sm:block sm:text-right">
                          <div className="text-xs text-muted-foreground">
                            {getDurationMinutes(record)} min
                          </div>

                          <div className="mt-1 text-lg font-bold">
                            {inr(record.total)}
                          </div>

                          <ChevronRight className="ml-auto mt-1 hidden h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1 sm:block" />
                        </div>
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
    <div>
      {/* HEADER */}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">
            {recordCaps.hasOrders && recordCaps.hasBookings
              ? "Orders & Appointments"
              : recordCaps.isService
                ? "Appointments"
                : "Orders"}
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage all customer orders and appointments
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => loadOrders(false)}
            disabled={refreshing}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </Button>

          <Button
            type="button"
            onClick={openCreateDialog}
            className="bg-gradient-to-r from-orange-500 to-rose-500"
          >
            <Plus className="mr-2 h-4 w-4" />
            {recordCaps.isService ? "New appointment" : "New order"}
          </Button>
        </div>
      </div>

      {/* RECORD TYPE — the primary switch between the record sets, so it
          sits on its own row above everything else. */}

      <div className="mb-4 flex flex-wrap gap-2">
        {recordCaps.hasOrders && recordCaps.hasBookings && (
          <Button
            type="button"
            size="sm"
            variant={typeFilter === "all" ? "default" : "outline"}
            onClick={() => setTypeFilter("all")}
          >
            All
          </Button>
        )}

        {recordCaps.hasOrders && (
          <Button
            type="button"
            size="sm"
            variant={typeFilter === "order" ? "default" : "outline"}
            onClick={() => setTypeFilter("order")}
          >
            <ShoppingBag className="mr-2 h-4 w-4" />
            {orderLabel}
          </Button>
        )}

        {recordCaps.hasBookings && (
          <Button
            type="button"
            size="sm"
            variant={typeFilter === "booking" ? "default" : "outline"}
            onClick={() => setTypeFilter("booking")}
          >
            <CalendarDays className="mr-2 h-4 w-4" />
            {bookingLabel}
          </Button>
        )}

        {recordCaps.hasBookings && (
          <Button
            type="button"
            size="sm"
            variant={typeFilter === "calendar" ? "default" : "outline"}
            onClick={() => setTypeFilter("calendar")}
          >
            <CalendarDays className="mr-2 h-4 w-4" />
            Calendar
          </Button>
        )}
      </div>

      {/* FILTERS — one line: date window, then status.
          Date + status are applied by the API, so the list stays small no
          matter how many orders the tenant has accumulated. */}

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {/* DATE PRESETS */}

        {DATE_PRESETS.map((preset) => (
          <Button
            key={preset.key}
            type="button"
            size="sm"
            className="h-9"
            variant={activePreset === preset.key ? "default" : "outline"}
            onClick={() => setDatePreset(preset.key)}
          >
            {preset.label}
          </Button>
        ))}

        {/* CUSTOM DATE RANGE — always visible, otherwise there would be no
            way to *create* a custom range in the first place. */}

        <Popover
          open={rangeOpen}
          onOpenChange={(open) => {
            setRangeOpen(open);

            // Seed the draft from the live range each time it opens.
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
              className="h-9"
              variant={activePreset === "custom" ? "default" : "outline"}
            >
              <CalendarDays className="mr-2 h-4 w-4" />
              {activePreset === "custom"
                ? describeDateRange(dateFrom, dateTo)
                : "Custom"}
            </Button>
          </PopoverTrigger>

          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="range"
              numberOfMonths={2}
              selected={rangeDraft}
              onSelect={(range) => {
                // react-day-picker reports `to` as the start of the
                // selected day; the API wants the exclusive next
                // midnight, so normalise on commit.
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
          </PopoverContent>
        </Popover>

        {/* STATUS */}

        <Select
          value={statusFilter || "all"}
          onValueChange={(value) =>
            setStatusFilter(value === "all" ? null : value)
          }
        >
          <SelectTrigger className="h-9 w-[140px]">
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

        {hasActiveFilters && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-9"
            onClick={clearFilters}
          >
            Clear
          </Button>
        )}

        <span className="ml-auto whitespace-nowrap text-sm text-muted-foreground">
          {loading
            ? "Loading…"
            : `${total} ${total === 1 ? "record" : "records"}`}
        </span>
      </div>

      {/* EMPTY */}

      {filteredOrders.length === 0 ? (
        subscription?.isFreePlan && total === 0 && !hasActiveFilters ? (
          <Card className="p-8 text-center">
            <Crown className="mx-auto mb-3 h-6 w-6 text-primary" />

            <p className="font-medium text-foreground">
              Upgrade your plan to get bookings from customers.
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              Online bookings will then appear right here, in your Orders &
              Appointments page.
            </p>

            <Link href="/business/subscription">
              <Button className="mt-5 bg-gradient-to-r from-orange-500 to-rose-500">
                <Crown className="mr-2 h-4 w-4" />
                Upgrade your plan
              </Button>
            </Link>
          </Card>
        ) : (
          /* An empty *result* is not the same as an empty account — the
             filters are simply excluding everything right now. */
          <Card className="p-8 text-center">
            <p className="font-medium text-foreground">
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

            <p className="mt-1 text-sm text-muted-foreground">
              Nothing matches{" "}
              {describeDateRange(dateFrom, dateTo).toLowerCase()}
              {statusFilter ? ` with status ${statusFilter}` : ""}.
            </p>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                className="mt-5"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            )}
          </Card>
        )
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((o) => {
            const type = getRecordType(o);
            const customer = o.customer || {};

            return (
              <button
                key={o.id}
                type="button"
                onClick={() => openOrder(o)}
                className="w-full text-left"
              >
                <Card className="cursor-pointer p-5 transition hover:border-primary/40 hover:shadow-md">
                  {/* TOP */}

                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-bold">
                        #{String(o.id).slice(0, 8).toUpperCase()}
                      </div>

                      <div className="mt-1 text-sm">
                        {customer.name || "Unknown customer"}
                      </div>

                      <div className="text-xs text-muted-foreground">
                        {customer.phone || "No phone number"}
                      </div>

                      {o.assignedStaffId &&
                        staffNameById(o.assignedStaffId) && (
                          <div className="mt-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
                            <UserCheck className="h-3 w-3" />
                            {staffNameById(o.assignedStaffId)}
                          </div>
                        )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {/* Non-interactive: the whole card is already a
                          button, so the link itself lives in the detail
                          view. This just flags that an invoice exists. */}
                      {o.invoiceId && (
                        <Badge
                          variant="outline"
                          className="gap-1 text-muted-foreground"
                          title="Invoice available in order details"
                        >
                          <Receipt className="h-3 w-3" />
                          {o.invoiceNumber || "Invoice"}
                        </Badge>
                      )}

                      <Badge variant="outline">{getTypeLabel(o)}</Badge>

                      <OrderStatusBadge status={o.status} />

                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </div>

                  {/* DATE */}

                  <div className="mt-3 text-xs text-muted-foreground">
                    {o.createdAt
                      ? formatDateTime(o.createdAt)
                      : "Date unavailable"}
                  </div>

                  {/* BOOKING */}

                  {o.scheduledAt && (
                    <div className="mt-3 flex items-center gap-2 text-sm">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />

                      <span>{formatDateTime(o.scheduledAt)}</span>

                      <span className="text-muted-foreground">
                        · {getDurationMinutes(o)} min
                      </span>

                      {getOverlapCount(
                        o,
                        bookingRecords.filter((record) =>
                          sameDay(record.scheduledAt, o.scheduledAt),
                        ),
                      ) > 0 && (
                        <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 dark:bg-orange-950 dark:text-orange-300">
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          Overlap
                        </Badge>
                      )}
                    </div>
                  )}

                  {/* ITEMS */}

                  <div className="mt-3 border-t pt-3">
                    {Array.isArray(o.items) &&
                      o.items.slice(0, 3).map((item, index) => (
                        <div
                          key={index}
                          className="flex justify-between py-1 text-sm"
                        >
                          <span className="truncate pr-4">
                            {item.qty || 1} × {item.name}
                          </span>

                          <span className="whitespace-nowrap font-medium">
                            {inr(getItemTotal(item))}
                          </span>
                        </div>
                      ))}

                    {Array.isArray(o.items) && o.items.length > 3 && (
                      <div className="pt-1 text-xs text-muted-foreground">
                        + {o.items.length - 3} more item
                        {o.items.length - 3 === 1 ? "" : "s"}
                      </div>
                    )}
                  </div>

                  {/* BOTTOM */}

                  <div className="mt-4 flex items-center justify-between border-t pt-3">
                    <div className="text-xs capitalize text-muted-foreground">
                      {o.mode
                        ? o.mode.replace(/_/g, " ")
                        : type === "booking"
                          ? "Booking"
                          : "Order"}
                    </div>

                    <div className="text-lg font-bold">{inr(o.total)}</div>
                  </div>
                </Card>
              </button>
            );
          })}
        </div>
      )}

      {/* PAGINATION
          Hidden in calendar view: that view fetches a wide window of
          bookings to fill the month grid, so a page number would be
          meaningless. */}

      {!isCalendarView && totalPages > 1 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>

            <Select value={String(pageSize)} onValueChange={setPageSize}>
              <SelectTrigger className="h-8 w-[104px]">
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

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Previous
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= totalPages || loading}
              onClick={() => setPage(page + 1)}
            >
              Next
              <ChevronRight className="ml-1 h-4 w-4" />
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

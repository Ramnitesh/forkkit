"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  MapPin,
  Phone,
  ShoppingBag,
  User,
  X,
  AlertTriangle,
} from "lucide-react";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const DEFAULT_DURATION_MINUTES = 30;

// ============================================================
// DATE HELPERS
// ============================================================

const pad = (n) => String(n).padStart(2, "0");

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

export default function BusinessOrders() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [tenantTemplate, setTenantTemplate] = useState(null);
  const [filter, setFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() =>
    getDateKey(new Date()),
  );

  // ============================================================
  // OPEN RECORD FROM URL
  // ============================================================

  useEffect(() => {
    const orderId = searchParams.get("id");

    if (!orderId || orders.length === 0) {
      return;
    }

    const found = orders.find((order) => String(order.id) === String(orderId));

    if (found) {
      setSelectedOrder(found);
    }
  }, [searchParams, orders]);

  // ============================================================
  // LOAD ORDERS
  // ============================================================

  useEffect(() => {
    const loadOrders = async () => {
      try {
        const token = localStorage.getItem("indocia-token");

        const res = await fetch("/api/business/orders", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Unable to load records");
        }

        setOrders(data.orders || []);
        setTenantTemplate(data.tenant?.template || null);
      } catch (error) {
        console.error("Orders loading error:", error);
      } finally {
        setLoading(false);
      }
    };

    loadOrders();
  }, []);

  // ============================================================
  // CLOSE DETAILS
  // ============================================================

  const closeOrderDetails = () => {
    setSelectedOrder(null);
    router.replace("/business/orders");
  };

  // ============================================================
  // TYPE DETECTION
  // ============================================================

  const getRecordType = (order) => {
    if (
      order?.mode === "booking" ||
      order?.mode === "appointment" ||
      order?.scheduledAt
    ) {
      return "booking";
    }

    return "order";
  };

  // ============================================================
  // COUNTS
  // ============================================================

  const orderCount = orders.filter(
    (order) => getRecordType(order) === "order",
  ).length;

  const bookingCount = orders.filter(
    (order) => getRecordType(order) === "booking",
  ).length;

  const isSalon = tenantTemplate === "salon";

  const orderLabel = isSalon ? "Service Orders" : "Orders";
  const bookingLabel = isSalon ? "Appointments" : "Bookings";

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

  const filteredOrders = useMemo(() => {
    if (filter === "all") {
      return orders;
    }

    if (filter === "calendar") {
      return orders;
    }

    return orders.filter((order) => getRecordType(order) === filter);
  }, [orders, filter]);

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

    router.replace(`/business/orders?id=${encodeURIComponent(order.id)}`);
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
    const customer = o.customer || {};
    const type = getRecordType(o);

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
        </div>

        {/* CUSTOMER */}

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <User className="h-4 w-4" />
              Customer
            </h2>

            <Badge>
              {type === "booking"
                ? isSalon
                  ? "Appointment"
                  : "Booking"
                : "Order"}
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs text-muted-foreground">Name</div>
              <div className="font-medium">
                {customer.name || "Not provided"}
              </div>
            </div>

            <div>
              <div className="text-xs text-muted-foreground">Phone</div>

              <div className="flex items-center gap-2 font-medium">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                {customer.phone || "Not provided"}
              </div>
            </div>

            {customer.address && (
              <div className="sm:col-span-2">
                <div className="text-xs text-muted-foreground">Address</div>

                <div className="flex items-start gap-2 font-medium">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />

                  <span className="whitespace-pre-line">
                    {customer.address}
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

              <Badge variant="outline" className="mt-1">
                {o.status || "pending"}
              </Badge>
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

                <div className="flex items-center gap-2 font-medium">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  {formatDateTime(o.scheduledAt)}
                </div>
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
            {Array.isArray(o.items) && o.items.length > 0 ? (
              o.items.map((item, index) => (
                <div key={index} className="rounded-lg border p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-semibold">
                        {item.qty || 1} × {item.name}
                      </div>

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

                    <div className="whitespace-nowrap font-semibold">
                      {inr(getItemTotal(item))}
                    </div>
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
              <span>{inr(o.subtotal)}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery fee</span>
              <span>{inr(o.deliveryFee)}</span>
            </div>

            <div className="flex justify-between border-t pt-3 text-lg font-bold">
              <span>Total</span>
              <span>{inr(o.total)}</span>
            </div>
          </div>
        </Card>

        {/* CLOSE */}

        <div className="flex justify-center pb-6">
          <Button variant="outline" onClick={closeOrderDetails}>
            <X className="mr-2 h-4 w-4" />
            Back to {isSalon ? "appointments" : "orders"}
          </Button>
        </div>
      </div>
    );
  }

  // ============================================================
  // CALENDAR VIEW
  // ============================================================

  if (filter === "calendar") {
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
              onClick={() => setFilter("all")}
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

                            <Badge>{record.status || "pending"}</Badge>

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
            {isSalon ? "Appointments & Orders" : "Orders & Bookings"}
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage all customer orders and bookings
          </p>
        </div>
      </div>

      {/* FILTER */}

      <div className="mb-6 flex flex-wrap gap-2">
        <Button
          type="button"
          variant={filter === "all" ? "default" : "outline"}
          onClick={() => setFilter("all")}
        >
          All
          <span className="ml-1.5 text-xs opacity-70">{orders.length}</span>
        </Button>

        <Button
          type="button"
          variant={filter === "order" ? "default" : "outline"}
          onClick={() => setFilter("order")}
        >
          <ShoppingBag className="mr-2 h-4 w-4" />
          {orderLabel}
          <span className="ml-1.5 text-xs opacity-70">{orderCount}</span>
        </Button>

        <Button
          type="button"
          variant={filter === "booking" ? "default" : "outline"}
          onClick={() => setFilter("booking")}
        >
          <CalendarDays className="mr-2 h-4 w-4" />
          {bookingLabel}
          <span className="ml-1.5 text-xs opacity-70">{bookingCount}</span>
        </Button>

        <Button
          type="button"
          variant={filter === "calendar" ? "default" : "outline"}
          onClick={() => setFilter("calendar")}
        >
          <CalendarDays className="mr-2 h-4 w-4" />
          Calendar
        </Button>
      </div>

      {/* EMPTY */}

      {filteredOrders.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          {filter === "all"
            ? "No records yet."
            : filter === "booking"
              ? `No ${bookingLabel.toLowerCase()} yet.`
              : `No ${orderLabel.toLowerCase()} yet.`}
        </Card>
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
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline">{getTypeLabel(o)}</Badge>

                      <Badge>{o.status || "pending"}</Badge>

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
    </div>
  );
}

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
  ChevronRight,
  Clock,
  MapPin,
  Phone,
  ShoppingBag,
  User,
  X,
} from "lucide-react";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export default function BusinessOrders() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [tenantTemplate, setTenantTemplate] = useState(null);
  const [filter, setFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);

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

  const closeOrderDetails = () => {
    setSelectedOrder(null);
    router.replace("/business/orders");
  };

  // ============================================================
  // TYPE DETECTION
  // ============================================================

  const getRecordType = (order) => {
    /*
     * Current assumption:
     * Records having scheduledAt are bookings/appointments.
     *
     * If your booking API uses a dedicated mode such as
     * "booking", add it here.
     */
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
  // FILTER
  // ============================================================

  const filteredOrders = useMemo(() => {
    if (filter === "all") {
      return orders;
    }

    return orders.filter((order) => getRecordType(order) === filter);
  }, [orders, filter]);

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
  // RECORD TYPE LABEL
  // ============================================================

  const getTypeLabel = (order) => {
    return getRecordType(order) === "booking"
      ? isSalon
        ? "Appointment"
        : "Booking"
      : "Order";
  };

  // ============================================================
  // ITEM PRICE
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
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <div>
        <h1 className="text-3xl font-bold mb-6">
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
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold flex items-center gap-2">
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

              <div className="font-medium flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                {customer.phone || "Not provided"}
              </div>
            </div>

            {customer.address && (
              <div className="sm:col-span-2">
                <div className="text-xs text-muted-foreground">Address</div>

                <div className="font-medium flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />

                  <span className="whitespace-pre-line">
                    {customer.address}
                  </span>
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* ORDER / BOOKING INFORMATION */}

        <Card className="p-5">
          <h2 className="font-semibold mb-4 flex items-center gap-2">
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

              <div className="font-medium break-all">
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

                <div className="font-medium flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  {formatDateTime(o.scheduledAt)}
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

        {/* ITEMS */}

        <Card className="p-5">
          <h2 className="font-semibold mb-4">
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

                    <div className="font-semibold whitespace-nowrap">
                      {inr(getItemTotal(item))}
                    </div>
                  </div>

                  {/* ADDONS */}

                  {Array.isArray(item.addons) && item.addons.length > 0 && (
                    <div className="mt-3 border-t pt-3">
                      <div className="text-xs font-medium text-muted-foreground mb-2">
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
            <h2 className="font-semibold mb-2">Cake message</h2>

            <div className="rounded-lg bg-muted p-3 text-sm">
              {o.cakeMessage}
            </div>
          </Card>
        )}

        {/* NOTES */}

        {o.notes && (
          <Card className="p-5">
            <h2 className="font-semibold mb-2">Notes</h2>

            <div className="rounded-lg bg-muted p-3 text-sm whitespace-pre-line">
              {o.notes}
            </div>
          </Card>
        )}

        {/* PRICE */}

        <Card className="p-5">
          <h2 className="font-semibold mb-4">Payment summary</h2>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>

              <span>{inr(o.subtotal)}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery fee</span>

              <span>{inr(o.deliveryFee)}</span>
            </div>

            <div className="border-t pt-3 flex justify-between text-lg font-bold">
              <span>Total</span>

              <span>{inr(o.total)}</span>
            </div>
          </div>
        </Card>

        {/* CLOSE */}

        <div className="flex justify-center pb-6">
          <Button variant="outline" onClick={closeOrderDetails}>
            <X className="h-4 w-4 mr-2" />
            Back to {isSalon ? "appointments" : "orders"}
          </Button>
        </div>
      </div>
    );
  }

  // ============================================================
  // LIST VIEW
  // ============================================================

  return (
    <div>
      {/* HEADER */}

      <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">
            {isSalon ? "Appointments & Orders" : "Orders & Bookings"}
          </h1>

          <p className="text-sm text-muted-foreground mt-1">
            Manage all customer orders and bookings
          </p>
        </div>
      </div>

      {/* FILTER */}

      <div className="flex flex-wrap gap-2 mb-6">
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
          <ShoppingBag className="h-4 w-4 mr-2" />
          {orderLabel}
          <span className="ml-1.5 text-xs opacity-70">{orderCount}</span>
        </Button>

        <Button
          type="button"
          variant={filter === "booking" ? "default" : "outline"}
          onClick={() => setFilter("booking")}
        >
          <CalendarDays className="h-4 w-4 mr-2" />
          {bookingLabel}
          <span className="ml-1.5 text-xs opacity-70">{bookingCount}</span>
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
                onClick={() => setSelectedOrder(o)}
                className="w-full text-left"
              >
                <Card className="p-5 transition hover:shadow-md hover:border-primary/40 cursor-pointer">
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

                    <div className="flex items-center gap-2 shrink-0">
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

                          <span className="font-medium whitespace-nowrap">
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
                    <div className="text-xs text-muted-foreground">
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

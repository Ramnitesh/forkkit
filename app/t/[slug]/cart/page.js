"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Trash2,
  Minus,
  Plus,
  ArrowLeft,
  MessageCircle,
  ShoppingBag,
  CircleCheckBig,
  ExternalLink,
  MapPin,
  SquareDot,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { ScheduledDateTimeField } from "@/components/ui/datetime-picker";
import LoadingScreen from "@/components/loading-screen";
import { useCart } from "@/lib/cart-store";
import { getTenantUrl } from "@/lib/navigation";
import { getCurrentLocation } from "@/lib/utils";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const detectServiceType = (item) => {
  if (item?.serviceType) {
    return String(item.serviceType).toLowerCase();
  }

  const text = `${item?.name || ""} ${item?.description || ""}`.toLowerCase();

  if (/\bmen\b|\bmen's\b|\bmens\b|\bgents\b|\bmale\b/.test(text)) {
    return "men";
  }

  if (/\bwomen\b|\bwomen's\b|\bwomens\b|\bladies\b|\bfemale\b/.test(text)) {
    return "women";
  }

  return "all";
};

export default function CartPage() {
  const { slug } = useParams();

  const [tenant, setTenantData] = useState(null);

  const { items, updateQty, removeItem, clear } = useCart();

  const [mode, setMode] = useState("pickup");

  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    tableNumber: "",
    notes: "",
    occasion: "",
    scheduledAt: "",
    googleMapsUrl: "",
  });

  const [placing, setPlacing] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(null);

  const isSalon = tenant?.template === "salon";

  const orderConfig = isSalon
    ? {
        modes: ["appointment"],
        defaultMode: "appointment",
        labels: {
          appointment: "Appointment",
        },
        icons: {
          appointment: "📅",
        },
        showDelivery: false,
        showTable: false,
        showDeliveryFee: false,
        showAddress: false,
        submitLabel: "Book appointment via WhatsApp",
      }
    : {
        modes: ["pickup", "delivery", "dine-in"],
        defaultMode: "pickup",
        labels: {
          pickup: "Pickup",
          delivery: "Delivery",
          "dine-in": "Dine-in",
        },
        icons: {
          pickup: "🏪",
          delivery: "🚚",
          "dine-in": "🍽️",
        },
        showDelivery: true,
        showTable: true,
        showDeliveryFee: true,
        showAddress: true,
        submitLabel: "Place order via WhatsApp",
      };

  const orderStorageKey = slug ? `indocia-order-success-${String(slug)}` : null;

  useEffect(() => {
    if (!slug) return;

    const loadTenant = async () => {
      try {
        const response = await fetch(`/api/tenant/${slug}`, {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data?.tenant) {
          throw new Error(data?.error || "Tenant not found");
        }

        setTenantData(data.tenant);
      } catch (error) {
        console.error("Error fetching tenant data:", error);
        toast.error("Failed to load store");
      }
    };

    loadTenant();
  }, [slug]);

  useEffect(() => {
    if (!tenant) return;

    setMode(orderConfig.defaultMode);
  }, [tenant]);

  useEffect(() => {
    if (!orderStorageKey || !tenant) return;

    try {
      const saved = localStorage.getItem(orderStorageKey);

      if (!saved) return;

      const parsed = JSON.parse(saved);

      if (parsed?.order) {
        setOrderSuccess(parsed);

        if (isSalon) {
          setMode("appointment");
        } else if (parsed.mode) {
          setMode(parsed.mode);
        }

        if (parsed.form) {
          setForm(parsed.form);
        }
      }
    } catch (error) {
      console.error("Failed to restore order summary:", error);

      try {
        localStorage.removeItem(orderStorageKey);
      } catch {}
    }
  }, [orderStorageKey, tenant, isSalon]);

  useEffect(() => {
    if (!orderStorageKey || !orderSuccess) return;

    try {
      localStorage.setItem(
        orderStorageKey,
        JSON.stringify({
          ...orderSuccess,
          mode: isSalon ? "appointment" : mode,
          form,
        }),
      );
    } catch (error) {
      console.error("Failed to save order summary:", error);
    }
  }, [orderSuccess, mode, form, orderStorageKey, isSalon]);

  const clearSavedOrderSummary = () => {
    if (orderStorageKey) {
      try {
        localStorage.removeItem(orderStorageKey);
      } catch (error) {
        console.error("Failed to clear order summary:", error);
      }
    }

    setOrderSuccess(null);

    setForm({
      name: "",
      phone: "",
      address: "",
      tableNumber: "",
      notes: "",
      occasion: "",
      scheduledAt: "",
      googleMapsUrl: "",
    });

    setMode(orderConfig.defaultMode);
  };

  const handleGetCurrentLocation = async () => {
    try {
      setLoadingLocation(true);

      const location = await getCurrentLocation();

      setForm((prev) => ({
        ...prev,
        address: location.address,
        googleMapsUrl: location.googleMapsUrl,
      }));
    } catch (error) {
      console.error("Failed to get current location:", error);
    } finally {
      setLoadingLocation(false);
    }
  };

  if (!tenant) {
    return <LoadingScreen title="Loading cart..." subtitle="Verifying order" />;
  }

  if (orderSuccess) {
    const order = orderSuccess.order;

    const successMode = isSalon ? "appointment" : orderSuccess.mode || mode;

    const successForm = orderSuccess.form || form;

    const orderItems = order?.items?.length > 0 ? order.items : [];

    const orderSubtotal =
      order?.subtotal ??
      orderItems.reduce(
        (sum, item) =>
          sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
        0,
      );

    const orderDeliveryFee =
      order?.deliveryFee ??
      (!isSalon && successMode === "delivery"
        ? Number(tenant.deliveryFee || 0)
        : 0);

    const orderTotal =
      order?.total ?? orderSubtotal + Number(orderDeliveryFee || 0);

    return (
      <div
        className="min-h-screen"
        style={{
          background: tenant.bgTint || "#fafafa",
        }}
      >
        <div className="container mx-auto max-w-2xl px-4 py-8 sm:py-12">
          <motion.div
            initial={{
              opacity: 0,
              y: 20,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.4,
            }}
          >
            <Card className="overflow-hidden">
              <div
                className="px-6 py-10 text-center text-white sm:px-10"
                style={{
                  background: "linear-gradient(135deg, #0c9a40, #48c268)",
                }}
              >
                <motion.div
                  initial={{
                    scale: 0.5,
                    opacity: 0,
                  }}
                  animate={{
                    scale: 1,
                    opacity: 1,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 200,
                    damping: 15,
                  }}
                  className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white/20 backdrop-blur"
                >
                  <CircleCheckBig className="h-11 w-11 text-white" />
                </motion.div>

                <h1 className="mt-5 text-3xl font-black">
                  {isSalon ? "Appointment Created! 🎉" : "Order Created! 🎉"}
                </h1>

                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/90">
                  {isSalon
                    ? "Your appointment request has been created successfully. WhatsApp has been opened so you can confirm your appointment directly with the salon."
                    : "Your order has been created successfully. WhatsApp has been opened so you can send your order directly to the store."}
                </p>
              </div>

              <div className="p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold">
                    {isSalon ? "Your appointment" : "Your order"}
                  </h2>

                  <span
                    className="rounded-full px-3 py-1 text-xs font-semibold"
                    style={{
                      background: `${tenant.primaryColor || "#f97316"}15`,
                      color: tenant.primaryColor || "#f97316",
                    }}
                  >
                    {isSalon
                      ? "📅 Appointment"
                      : successMode === "delivery"
                        ? "🚚 Delivery"
                        : successMode === "dine-in"
                          ? "🍽️ Dine-in"
                          : "🏪 Pickup"}
                  </span>
                </div>

                <div className="space-y-4">
                  {orderItems.length > 0 ? (
                    orderItems.map((item, index) => (
                      <div
                        key={`${item.productId || item.name || "item"}-${index}`}
                        className="flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">
                            {item.qty} × {item.name}
                          </div>

                          {item.variantLabel && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {item.variantLabel}
                            </div>
                          )}

                          {item.addons?.length > 0 && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              + {item.addons.map((a) => a.name).join(", ")}
                            </div>
                          )}

                          {item.cakeMessage && !isSalon && (
                            <div className="mt-0.5 text-xs italic text-muted-foreground">
                              “{item.cakeMessage}”
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 font-semibold">
                          {inr(
                            Number(item.unitPrice || 0) * Number(item.qty || 0),
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl bg-slate-50 p-4 text-center text-sm text-muted-foreground">
                      {isSalon
                        ? "Your appointment services have been successfully added."
                        : "Your order items have been successfully added."}
                    </div>
                  )}
                </div>

                <div className="mt-6 space-y-2 border-t pt-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {isSalon ? "Services" : "Subtotal"}
                    </span>

                    <span>{inr(orderSubtotal)}</span>
                  </div>

                  {!isSalon && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {successMode === "delivery"
                          ? "Delivery"
                          : successMode === "dine-in"
                            ? "Dine-in"
                            : "Pickup"}
                      </span>

                      <span>{inr(orderDeliveryFee)}</span>
                    </div>
                  )}

                  <div className="flex justify-between border-t pt-3 text-base font-black">
                    <span>Total</span>

                    <span>{inr(orderTotal)}</span>
                  </div>
                </div>

                <div className="mt-6 rounded-xl bg-slate-50 p-4">
                  <h3 className="mb-3 text-sm font-bold">
                    {isSalon ? "Appointment details" : "Order details"}
                  </h3>

                  <div className="space-y-2 text-sm">
                    {successForm.name && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Name</span>

                        <span className="max-w-[65%] text-right font-medium">
                          {successForm.name}
                        </span>
                      </div>
                    )}

                    {successForm.phone && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Phone</span>

                        <span className="font-medium">{successForm.phone}</span>
                      </div>
                    )}

                    {!isSalon &&
                      successMode === "delivery" &&
                      successForm.address && (
                        <div className="flex justify-between gap-4">
                          <span className="text-muted-foreground">Address</span>

                          <span className="max-w-[65%] text-right font-medium">
                            {successForm.address}
                          </span>
                        </div>
                      )}

                    {!isSalon &&
                      successMode === "dine-in" &&
                      successForm.tableNumber && (
                        <div className="flex justify-between gap-4">
                          <span className="text-muted-foreground">
                            Table number
                          </span>

                          <span className="font-medium">
                            {successForm.tableNumber}
                          </span>
                        </div>
                      )}

                    {successForm.scheduledAt && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">
                          {isSalon ? "Appointment" : "Scheduled"}
                        </span>

                        <span className="max-w-[65%] text-right font-medium">
                          {new Date(successForm.scheduledAt).toLocaleString(
                            "en-IN",
                          )}
                        </span>
                      </div>
                    )}

                    {successForm.notes && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted-foreground">Notes</span>

                        <span className="max-w-[65%] text-right font-medium">
                          {successForm.notes}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {orderSuccess.whatsappUrl && (
                  <Button
                    onClick={() => {
                      window.open(orderSuccess.whatsappUrl, "_blank");
                    }}
                    className="mt-6 h-12 w-full text-base font-bold"
                    style={{
                      background: "#25D366",
                      color: "white",
                    }}
                  >
                    <MessageCircle className="mr-2 h-5 w-5" />
                    Open WhatsApp Again
                    <ExternalLink className="ml-2 h-4 w-4" />
                  </Button>
                )}

                <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
                  {isSalon
                    ? "Please send the WhatsApp message to confirm your appointment with the salon."
                    : "Please send the WhatsApp message to confirm your order with the store."}
                </p>

                <Link
                  href={getTenantUrl(slug, "/")}
                  onClick={clearSavedOrderSummary}
                  className="mt-4 block"
                >
                  <Button
                    variant="outline"
                    className="w-full"
                    style={{
                      borderColor: tenant.primaryColor,
                      color: tenant.primaryColor,
                    }}
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {isSalon ? "Back to salon" : "Continue shopping"}
                  </Button>
                </Link>
              </div>
            </Card>

            <div className="mt-6 text-center">
              <p className="text-sm text-muted-foreground">
                Thank you for choosing{" "}
                <span className="font-semibold text-foreground">
                  {tenant.name}
                </span>{" "}
                ❤️
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0),
    0,
  );

  const deliveryFee =
    !isSalon && mode === "delivery" ? Number(tenant.deliveryFee || 0) : 0;

  const total = subtotal + deliveryFee;

  const belowMin =
    !isSalon && mode === "delivery" && subtotal < Number(tenant.minOrder || 0);

  const placeOrder = async () => {
    if (!items.length) {
      return toast.error(isSalon ? "No services selected" : "Cart is empty");
    }

    if (!form.phone) {
      return toast.error("Phone number is required");
    }

    if (!/^\d{10}$/.test(form.phone)) {
      return toast.error("Please enter a valid 10 digit phone number");
    }

    if (!isSalon && mode === "delivery" && !form.address) {
      return toast.error("Delivery address is required");
    }

    if (!isSalon && mode === "dine-in" && !form.tableNumber) {
      return toast.error("Table number is required");
    }

    if (!form.scheduledAt) {
      return toast.error(
        isSalon
          ? "Appointment date and time is required"
          : "Scheduled date and time is required",
      );
    }

    if (belowMin) {
      return toast.error(`Minimum order is ${inr(tenant.minOrder)}`);
    }

    setPlacing(true);

    try {
      const checkoutMode = isSalon ? "appointment" : mode;

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tenantSlug: slug,

          customer: {
            name: form.name,
            phone: form.phone,
            address: isSalon ? "" : form.address,
            tableNumber: !isSalon && mode === "dine-in" ? form.tableNumber : "",
            googleMapsUrl: isSalon ? "" : form.googleMapsUrl || "",
          },

          mode: checkoutMode,

          scheduledAt: form.scheduledAt,
          occasion: form.occasion,
          notes: form.notes,

          cakeMessage: isSalon
            ? null
            : items.find((i) => i.cakeMessage)?.cakeMessage || null,

          items: items.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            unitPrice: i.unitPrice,
            variantLabel: i.variantLabel,
            addons: i.addons,
            cakeMessage: isSalon ? null : i.cakeMessage,
            diet: isSalon ? undefined : i.diet,
            serviceType: isSalon
              ? i.serviceType || detectServiceType(i)
              : undefined,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create order");
      }

      const createdOrder = {
        ...(data.order || {}),

        items:
          data.order?.items ||
          items.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            unitPrice: i.unitPrice,
            variantLabel: i.variantLabel,
            addons: i.addons,
            cakeMessage: isSalon ? null : i.cakeMessage,
            serviceType: isSalon
              ? i.serviceType || detectServiceType(i)
              : undefined,
          })),

        subtotal: data.order?.subtotal ?? subtotal,

        deliveryFee: data.order?.deliveryFee ?? deliveryFee,

        total: data.order?.total ?? total,

        id: data.order?.id || data.orderId || data.id || null,
      };

      const successData = {
        order: createdOrder,

        orderId: data.order?.id || data.orderId || data.id || null,

        whatsappUrl: data.whatsappUrl || null,

        mode: checkoutMode,

        form: {
          ...form,
        },
      };

      if (orderStorageKey) {
        try {
          localStorage.setItem(orderStorageKey, JSON.stringify(successData));
        } catch (storageError) {
          console.error("Failed to persist order summary:", storageError);
        }
      }

      setOrderSuccess(successData);

      clear();

      toast.success(
        isSalon
          ? "Appointment created successfully!"
          : "Order created successfully!",
      );

      if (data.whatsappUrl) {
        window.open(data.whatsappUrl, "_blank");
      }
    } catch (error) {
      console.error(error);

      toast.error(
        error.message ||
          (isSalon ? "Failed to create appointment" : "Failed to create order"),
      );
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div
      className="min-h-screen"
      style={{
        background: tenant.bgTint || "#fafafa",
      }}
    >
      <div className="container mx-auto max-w-5xl px-4 py-6">
        <Link
          href={getTenantUrl(slug, "/")}
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {isSalon ? "Back to salon" : "Continue shopping"}
        </Link>

        <h1 className="mb-6 text-3xl font-black">
          {isSalon ? "Book your appointment" : "Your order"}
        </h1>

        {items.length === 0 ? (
          <Card className="p-10 text-center">
            <ShoppingBag className="mx-auto h-12 w-12 text-neutral-300" />

            <p className="mt-4 text-muted-foreground">
              {isSalon ? "No services selected" : "Your cart is empty"}
            </p>

            <Link href={getTenantUrl(slug, "/")}>
              <Button
                className="mt-4"
                style={{
                  background: tenant.primaryColor,
                  color: "white",
                }}
              >
                {isSalon ? "Browse services" : "Browse menu"}
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            <div className="space-y-3 md:col-span-2">
              {items.map((i) => (
                <motion.div
                  key={i.lineId}
                  initial={{
                    opacity: 0,
                    y: 8,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                  }}
                >
                  <Card className="flex gap-4 p-4">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100">
                      {!i.image || imageError ? (
                        <div className="flex h-full w-full items-center justify-center text-3xl">
                          {i.catIcon || "🍽️"}
                        </div>
                      ) : (
                        <img
                          src={i.image}
                          alt={i.name}
                          className="h-full w-full object-cover"
                          onError={() => setImageError(true)}
                        />
                      )}

                      {!isSalon && i.diet && i.diet !== "all" && (
                        <div className="absolute left-1 top-1 inline-flex items-center gap-1 rounded-lg bg-white/90 px-[0.15rem] py-[0.15rem] font-semibold text-slate-900 shadow-sm">
                          <SquareDot
                            className={`h-4 w-4 stroke-[4] ${
                              i.diet === "nonveg"
                                ? "text-red-500"
                                : "text-green-500"
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{i.name}</div>

                      {i.variantLabel && (
                        <div className="text-xs text-muted-foreground">
                          {i.variantLabel}
                        </div>
                      )}

                      {i.addons?.length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          + {i.addons.map((a) => a.name).join(", ")}
                        </div>
                      )}

                      {i.cakeMessage && !isSalon && (
                        <div className="text-xs italic text-muted-foreground">
                          “{i.cakeMessage}”
                        </div>
                      )}

                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-2 rounded-full border px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => updateQty(i.lineId, i.qty - 1)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>

                          <span className="w-6 text-center text-sm font-bold">
                            {i.qty}
                          </span>

                          <button
                            type="button"
                            onClick={() => updateQty(i.lineId, i.qty + 1)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="font-bold">
                          {inr(Number(i.unitPrice || 0) * Number(i.qty || 0))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(i.lineId)}
                      className="self-start text-neutral-400 transition hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </Card>
                </motion.div>
              ))}

              <Card className="mt-6 p-5">
                <h2 className="mb-4 font-bold">
                  {isSalon ? "Appointment details" : "Order details"}
                </h2>

                <div className="mb-4 flex gap-2">
                  {orderConfig.modes.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`flex-1 rounded-lg border-2 py-3 text-sm font-semibold transition ${
                        mode === m
                          ? "text-white shadow-sm"
                          : "border-neutral-200 bg-white text-neutral-700"
                      }`}
                      style={
                        mode === m
                          ? {
                              background: tenant.primaryColor,
                              borderColor: tenant.primaryColor,
                            }
                          : {}
                      }
                    >
                      <span className="flex items-center justify-center gap-2">
                        <span>{orderConfig.icons[m]}</span>

                        <span>{orderConfig.labels[m]}</span>
                      </span>

                      {isSalon && (
                        <span
                          className={`mt-0.5 block text-[10px] ${
                            mode === m
                              ? "text-white/80"
                              : "text-muted-foreground"
                          }`}
                        >
                          Select your preferred time
                        </span>
                      )}

                      {!isSalon && m === "delivery" && (
                        <span className="mt-0.5 block text-[10px] opacity-80">
                          Contact store
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Name</Label>

                    <Input
                      value={form.name}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          name: e.target.value,
                        }))
                      }
                      placeholder="Your name"
                    />
                  </div>

                  <div>
                    <Label>Phone*</Label>

                    <Input
                      value={form.phone}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "");

                        if (value.length <= 10) {
                          setForm((prev) => ({
                            ...prev,
                            phone: value,
                          }));
                        }
                      }}
                      maxLength={10}
                      type="tel"
                      placeholder="9876543210"
                    />
                  </div>

                  <ScheduledDateTimeField
                    fieldTitle={
                      isSalon ? "Appointment date/time" : "Scheduled date/time"
                    }
                    value={form.scheduledAt}
                    onChange={(value) =>
                      setForm((prev) => ({
                        ...prev,
                        scheduledAt: value,
                      }))
                    }
                  />

                  {!isSalon && mode === "dine-in" && (
                    <div>
                      <Label>Table Number*</Label>

                      <Input
                        value={form.tableNumber}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            tableNumber: e.target.value,
                          }))
                        }
                        placeholder="e.g. 5"
                        maxLength={10}
                      />
                    </div>
                  )}

                  {!isSalon && mode === "delivery" && (
                    <div className="sm:col-span-2">
                      <Label>Complete Delivery Address*</Label>

                      <div className="mt-2 space-y-2">
                        <Textarea
                          value={form.address}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              address: e.target.value,
                            }))
                          }
                          rows={3}
                          placeholder="Enter complete address with area, city, state and PIN code"
                        />

                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleGetCurrentLocation}
                          disabled={loadingLocation}
                          className="w-full sm:w-auto"
                        >
                          {loadingLocation ? (
                            <>
                              <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                              Getting location...
                            </>
                          ) : (
                            <>
                              <MapPin className="mr-2 h-4 w-4" />
                              Use Current Location
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <Label>
                      {isSalon ? "Additional notes" : "Special instructions"}
                    </Label>

                    <Textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          notes: e.target.value,
                        }))
                      }
                      maxLength={100}
                      placeholder={
                        isSalon
                          ? "Any preference or special request..."
                          : "Any special instructions..."
                      }
                    />
                  </div>
                </div>
              </Card>
            </div>

            <div>
              <Card className="sticky top-4 p-5">
                <h2 className="mb-3 font-bold">
                  {isSalon ? "Appointment summary" : "Summary"}
                </h2>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>{isSalon ? "Services" : "Subtotal"}</span>

                    <span>{inr(subtotal)}</span>
                  </div>

                  {!isSalon && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>
                        {mode === "delivery"
                          ? "Delivery"
                          : mode === "dine-in"
                            ? "Dine-in"
                            : "Pickup"}
                      </span>

                      <span>{inr(deliveryFee)}</span>
                    </div>
                  )}

                  <div className="flex justify-between border-t pt-2 text-base font-bold">
                    <span>Total</span>

                    <span>{inr(total)}</span>
                  </div>
                </div>

                {belowMin && (
                  <div className="mt-3 text-xs text-red-600">
                    Minimum order is {inr(tenant.minOrder)}. Add more items.
                  </div>
                )}

                <div className="mt-3 text-xs text-muted-foreground">
                  {isSalon
                    ? "Choose your preferred appointment date and time."
                    : `Estimated ready in ~${tenant.prepTimeMins || 0} min`}
                </div>

                <Button
                  disabled={placing || belowMin}
                  onClick={placeOrder}
                  className="mt-4 h-12 w-full font-semibold"
                  style={{
                    background: "#25D366",
                    color: "white",
                  }}
                >
                  {placing ? (
                    <>
                      <span className="mr-2 h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />

                      {isSalon
                        ? "Creating appointment..."
                        : "Creating order..."}
                    </>
                  ) : (
                    <>
                      <MessageCircle className="mr-2 h-5 w-5" />

                      {orderConfig.submitLabel}
                    </>
                  )}
                </Button>

                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {isSalon
                    ? "WhatsApp will open automatically after your appointment request is created."
                    : "WhatsApp will open automatically after your order is created."}
                </p>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

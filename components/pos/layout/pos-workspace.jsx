"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, MonitorSmartphone, Printer, Wifi } from "lucide-react";
import { toast } from "sonner";

import PosCatalog from "@/components/pos/catalog/pos-catalog";
import PosCart from "@/components/pos/cart/pos-cart";
import PosHeader from "@/components/pos/header/pos-header";
import {
  BarcodeDialog,
  CustomerPickerDialog,
  CustomItemDialog,
  DiscountDialog,
  HeldOrdersDialog,
  PaymentSuccessDialog,
  SplitPaymentDialog,
} from "@/components/pos/shared/pos-dialogs";
import {
  cartLineFromProduct,
  computeCartPricing,
  inr,
  lineId,
  orderItemsFromCart,
  productMatchesCode,
} from "@/components/pos/shared/pos-utils";
import {
  createOrder,
  loadPosBootstrap,
  localBusinessDate,
  lookupMembership,
  quoteOrder,
  refreshHeldOrders,
  searchCustomers,
  updateOrder,
} from "@/lib/pos/api";
import {
  kickCashDrawer,
  printInvoiceById,
  printKitchenTicket,
  printOrderBill,
} from "@/lib/pos/print";
import { supportsDelivery } from "@/lib/business-capabilities";
import { hasPermission } from "@/lib/permissions";
import { hasSavedPrinter } from "@/lib/printer-transport";
import { useOutletStore } from "@/lib/outlet-context";
import { Button } from "@/components/ui/button";
import { getPosConfig } from "@/lib/pos/industry-config";
import OrderStatusStepper from "@/components/business/OrderStatusStepper";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { orderStatusesForMode, getOrderStatusLabel } from "@/lib/order-status";
import {
  resolveOrderStatusSettings,
  statusOptionsForKind,
  kindForMode,
} from "@/lib/order-status-config";

const DEFAULT_TAX_RATE = 5;

export default function PosWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const outletId = useOutletStore((state) => state.outletId);
  const loadOrderId = searchParams.get("orderId");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [user, setUser] = useState(null);
  const [modules, setModules] = useState([]);
  const [access, setAccess] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [heldOrders, setHeldOrders] = useState([]);
  const [statusOpen, setStatusOpen] = useState(false);

  const posConfig = useMemo(() => getPosConfig(tenant), [tenant]);

  /*
   * The tenant's resolved status workflows (lib/order-status-config.js):
   * the register's status stepper and its change dialog follow the same
   * renamed / hidden steps the orders list reads. Falls back to the
   * canonical workflow until the bootstrap answers.
   */
  const statusConfig = useMemo(
    () => resolveOrderStatusSettings(tenant),
    [tenant],
  );

  const [mode, setMode] = useState(() => posConfig?.modes?.[0] || "dine-in");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [membership, setMembership] = useState(null);
  const [walletInfo, setWalletInfo] = useState(null);
  const [manualDiscount, setManualDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(DEFAULT_TAX_RATE);
  const [paymentMode, setPaymentMode] = useState("cash");
  const [tender, setTender] = useState("");
  const [splitPayments, setSplitPayments] = useState([]);
  const [draft, setDraft] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [charging, setCharging] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [printerReady, setPrinterReady] = useState(false);

  const [customerOpen, setCustomerOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [success, setSuccess] = useState(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [statusUpdating, setStatusUpdating] = useState(false);

  const refreshTimer = useRef(null);
  const customerRequest = useRef(0);
  const currentOutlet = useRef(outletId);
  currentOutlet.current = outletId;

  /*
   * `modules` lives in state for rendering, but `selectCustomer` is called
   * from the bootstrap effect before that state has flushed (the effect runs
   * on the render whose closure still holds the previous - often empty -
   * modules). Reading the list through a ref lets the effect publish the
   * modules it just received and the lookup see them immediately.
   */
  const modulesRef = useRef([]);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    loadPosBootstrap(outletId)
      .then(async (payload) => {
        if (!active) return;

        setTenant(payload.tenant);
        setUser(payload.me?.user || null);
        const enabledModules =
          payload.me?.business?.enabledModules ||
            payload.me?.tenant?.enabledModules ||
            [];

        setModules(enabledModules);
        modulesRef.current = enabledModules;
        setAccess(payload.access);
        setProducts(payload.products);
        setCategories(payload.categories);
        setHeldOrders(payload.heldOrders);

        if (loadOrderId) {
          try {
            const token = typeof window !== "undefined" ? localStorage.getItem("indocia-token") : null;
            const res = await fetch(`/api/business/orders/${loadOrderId}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!res.ok) {
              const body = await res.json().catch(() => ({}));

              if (active) {
                toast.error(body.error || "Could not open that order");
              }
            } else if (res.ok && active) {
              const data = await res.json();
              const order = data.order;
              if (order) {
                const items = Array.isArray(order.items) ? order.items : [];
                setCart(
                  items.map((item, index) => ({
                    lineId: `${item.productId || item.id || "line"}-${index}`,
                    productId: item.productId || item.id || `line-${index}`,
                    name: item.name || "Item",
                    unitPrice: Number(item.unitPrice || item.price || 0),
                    qty: Number(item.qty || 1),
                    notes: item.notes || "",
                    image: null,
                  })),
                );
                setDraft(order);
                setMode(order.mode || "dine-in");
                setManualDiscount(Number(order.manualDiscount || 0));
                setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
                setSplitPayments([]);
                setTender("");
                setPaymentMode("cash");
                const nextCustomer = order.customer
                  ? {
                      id: order.customerId || null,
                      ...order.customer,
                    }
                  : null;
                if (nextCustomer) {
                  // Route through selectCustomer so the wallet balance and
                  // membership credit are fetched too, not just the name.
                  selectCustomer(nextCustomer);
                } else {
                  setCustomer(null);
                  setMembership(null);
                  setWalletInfo(null);
                }
              }
            }
          } catch (error) {
            console.error("Failed to load order:", error);
          }
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [outletId, loadOrderId]);

  useEffect(() => {
    setPrinterReady(hasSavedPrinter());
  }, []);

  useEffect(() => {
    if (paymentMode === "membership" && !membership) {
      setPaymentMode("cash");
    }
  }, [paymentMode, membership]);

  useEffect(() => {
    const handler = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);

    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const deliveryFee =
    mode === "delivery" ? Number(tenant?.deliveryFee || 0) : 0;
  const deliveryAvailable = supportsDelivery(tenant?.template);
  const membershipTender =
    paymentMode === "membership" && splitPayments.length === 0;

  const quoteItems = useMemo(() => orderItemsFromCart(cart), [cart]);
  const quoteKey = useMemo(
    () =>
      JSON.stringify({
        items: quoteItems,
        customerId: customer?.id || null,
        applyMembership: membershipTender,
        manualDiscount,
        taxRate,
        mode,
      }),
    [
      quoteItems,
      customer?.id,
      membershipTender,
      manualDiscount,
      taxRate,
      mode,
    ],
  );

  useEffect(() => {
    if (!cart.length) {
      setQuote(null);
      setQuoteLoading(false);
      return;
    }

    let active = true;
    setQuoteLoading(true);

    const timer = window.setTimeout(async () => {
      try {
        const payload = await quoteOrder({
          items: quoteItems,
          customerId: customer?.id || null,
          applyMembership: membershipTender,
          manualDiscount,
          taxRate,
          mode,
        });

        if (active) setQuote(payload.quote || null);
      } catch {
        if (active) setQuote(null);
      } finally {
        if (active) setQuoteLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [quoteKey]);

  const pricing = useMemo(
    () =>
      computeCartPricing({
        cart,
        deliveryFee,
        membershipDiscount: membershipTender
          ? Number(quote?.membershipDiscount || 0)
          : 0,
        manualDiscount,
        taxRate,
      }),
    [
      cart,
      deliveryFee,
      membershipTender,
      quote?.membershipDiscount,
      manualDiscount,
      taxRate,
    ],
  );

  const membershipDiscount = Number(pricing.membershipDiscount || 0);
  const maxDiscount = Math.max(0, pricing.subtotal - membershipDiscount);

  const cartQuantities = useMemo(() => {
    const result = {};

    for (const item of cart) {
      result[item.productId] = (result[item.productId] || 0) + item.qty;
    }

    return result;
  }, [cart]);

  const reloadHeld = useCallback(() => {
    const targetOutlet = outletId;

    refreshHeldOrders(targetOutlet)
      .then((orders) => {
        if (currentOutlet.current === targetOutlet) setHeldOrders(orders);
      })
      .catch(() => {});
  }, [outletId]);

  const scheduleHeldReload = useCallback(() => {
    window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(reloadHeld, 600);
  }, [reloadHeld]);

  useEffect(
    () => () => {
      window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  const addProduct = useCallback((product) => {
    const next = cartLineFromProduct(product);

    setCart((current) => {
      const index = current.findIndex((item) => item.lineId === next.lineId);

      if (index === -1) return [...current, next];

      return current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, qty: Number(item.qty || 1) + 1 }
          : item,
      );
    });
  }, []);

  const addCustomItem = useCallback((item) => {
    const next = {
      lineId: lineId(item.productId),
      productId: item.productId,
      name: item.name,
      unitPrice: item.unitPrice,
      qty: item.qty,
      notes: item.notes || "",
      _custom: true,
    };

    setCart((current) => [...current, next]);
  }, []);

  const changeQty = useCallback((id, qty) => {
    if (qty <= 0) {
      setCart((current) => current.filter((item) => item.lineId !== id));
      return;
    }

    setCart((current) =>
      current.map((item) =>
        item.lineId === id ? { ...item, qty: Math.floor(qty) } : item,
      ),
    );
  }, []);

  const changeNotes = useCallback((id, patch) => {
    setCart((current) =>
      current.map((item) =>
        item.lineId === id ? { ...item, ...patch } : item,
      ),
    );
  }, []);

  const clearCart = useCallback(() => {
    customerRequest.current += 1;
    setCart([]);
    setCustomer(null);
    setMembership(null);
    setWalletInfo(null);
    setManualDiscount(0);
    setTaxRate(DEFAULT_TAX_RATE);
    setTender("");
    setSplitPayments([]);
    setPaymentMode("cash");
    setDraft(null);
    setQuote(null);
  }, []);

  const previousOutlet = useRef(outletId);

  useEffect(() => {
    if (previousOutlet.current === outletId) return;

    previousOutlet.current = outletId;
    window.clearTimeout(refreshTimer.current);
    clearCart();
  }, [outletId, clearCart]);

  const selectCustomer = useCallback(
    async (nextCustomer) => {
      const requestId = customerRequest.current + 1;
      customerRequest.current = requestId;

      setCustomer(nextCustomer);
      setMembership(null);
      setWalletInfo(null);

      if (nextCustomer?.id) {
        try {
          const token = typeof window !== "undefined" ? localStorage.getItem("indocia-token") : null;
          const res = await fetch(`/api/business/customers/${nextCustomer.id}/wallet`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (res.ok) {
            const data = await res.json();
            if (requestId === customerRequest.current) {
              setWalletInfo(data.wallet || data);
            }
          }
        } catch {}
      }

      if (!nextCustomer?.id || !modulesRef.current.includes("membership"))
        return;

      const result = await lookupMembership(nextCustomer.id);

      if (requestId === customerRequest.current && result?.membership) {
        setMembership(result.membership);
      }
    },
    [],
  );

  const clearCustomer = useCallback(() => {
    customerRequest.current += 1;
    setCustomer(null);
    setMembership(null);
    setWalletInfo(null);
    setPaymentMode("cash");
  }, []);

  const buildPayload = useCallback(
    () => ({
      items: orderItemsFromCart(cart),
      mode,
      customer: {
        name: customer?.name || customer?.phone || "Walk-in",
        phone: customer?.phone || null,
      },
      customerId: customer?.id || null,
      manualDiscount,
      taxRate,
      applyMembership: membershipTender,
      businessDate: localBusinessDate(),
      outletId: outletId && outletId !== "all" ? outletId : null,
      paymentSource: membershipTender ? "membership" : "external",
    }),
    [
      cart,
      mode,
      customer,
      manualDiscount,
      taxRate,
      membershipTender,
      outletId,
    ],
  );

  const ensureDraft = useCallback(
    async ({ tokenize = true } = {}) => {
      if (!cart.length) throw new Error("Add at least one item");

      const payload = buildPayload();

      if (draft?.id) {
        const result = await updateOrder(draft.id, payload);
        const order = result.order || result;

        setDraft(order);
        scheduleHeldReload();

        return order;
      }

      const result = await createOrder({
        ...payload,
        status: "pending",
        tokenize,
      });

      const order = result.order;

      setDraft(order);
      scheduleHeldReload();

      return order;
    },
    [cart.length, buildPayload, draft?.id, scheduleHeldReload],
  );

  const handleKot = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      const order = await ensureDraft({ tokenize: true });
      const result = await printKitchenTicket(order, tenant);

      if (result.direct) setPrinterReady(true);

      toast.success(
        result.direct
          ? `KOT printed on ${result.name}`
          : "KOT sent to the print dialog",
      );
    } catch (error) {
      if (error?.code !== "cancel") toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, tenant]);

  const handlePrintBill = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      const order = await ensureDraft({ tokenize: true });
      const result = await printOrderBill(order, tenant);

      if (result.direct) setPrinterReady(true);

      toast.success(
        result.direct
          ? `Bill printed on ${result.name}`
          : "Bill sent to the print dialog",
      );
    } catch (error) {
      if (error?.code !== "cancel") toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, tenant]);

  const handleHold = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      const order = await ensureDraft({ tokenize: true });

      toast.success(`Order ${order.token || ""} held`);
      clearCart();
      reloadHeld();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, clearCart, reloadHeld]);

  const handleCharge = useCallback(async () => {
    if (!cart.length || charging || busy) return;

    /*
     * An order opened from the list may already be settled. Charging a
     * completed or cancelled record would take money a second time, and
     * the server refuses the write - say so here instead. `clear` it via
     * the New Order button to start a fresh ticket.
     */
    if (["completed", "cancelled"].includes(String(draft?.status))) {
      toast.error("This order is already settled and cannot be charged");
      return;
    }

    const freeOrder = pricing.total <= 0;

    let payments =
      splitPayments.length > 0
        ? splitPayments
        : freeOrder
          ? []
          : [
              {
                method: paymentMode,
                amount: pricing.total,
                ...(paymentMode === "cash"
                  ? {
                      tendered: Number(tender || pricing.total),
                      change: Math.max(0, Number(tender || 0) - pricing.total),
                    }
                  : {}),
              },
            ];

    const allocated = payments.reduce(
      (sum, payment) => sum + Number(payment.amount || 0),
      0,
    );

    if (Math.abs(allocated - pricing.total) > 0.01) {
      toast.error("Payments do not add up to the total");
      return;
    }

    if (
      payments.some((payment) => payment.method === "membership") &&
      splitPayments.length > 0
    ) {
      toast.error("Membership cannot be mixed into a split payment");
      return;
    }

    if (
      paymentMode === "cash" &&
      splitPayments.length === 0 &&
      tender !== "" &&
      Number(tender) + 0.01 < pricing.total
    ) {
      toast.error("Cash received is less than the total");
      return;
    }

    if (
      paymentMode === "membership" &&
      splitPayments.length === 0 &&
      Number(membership?.remaining || 0) + 0.01 < pricing.total
    ) {
      toast.error("Membership credit is not enough for this bill");
      return;
    }

    setCharging(true);

    try {
      const order = await ensureDraft({ tokenize: true });
      const serverTotal = Number(order.total ?? pricing.total);

      if (Math.abs(serverTotal - pricing.total) > 0.01) {
        if (splitPayments.length > 0) {
          toast.error(
            `The order total changed to ${inr(serverTotal)}. Review the split payment.`,
          );
          return;
        }

        if (
          paymentMode === "cash" &&
          tender !== "" &&
          Number(tender) + 0.01 < serverTotal
        ) {
          toast.error(
            `Cash received is less than the updated total of ${inr(serverTotal)}`,
          );
          return;
        }

        if (
          paymentMode === "membership" &&
          Number(membership?.remaining || 0) + 0.01 < serverTotal
        ) {
          toast.error(
            `Membership credit is not enough for the updated bill of ${inr(serverTotal)}`,
          );
          return;
        }

        payments =
          serverTotal <= 0
            ? []
            : [
                {
                  method: paymentMode,
                  amount: serverTotal,
                  ...(paymentMode === "cash"
                    ? {
                        tendered: Number(tender || serverTotal),
                        change: Math.max(0, Number(tender || 0) - serverTotal),
                      }
                    : {}),
                },
              ];
      }

      const externalPaid = payments
        .filter((payment) => payment.method !== "membership")
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

      const completed = await updateOrder(order.id, {
        status: "completed",
        payments,
        paymentType:
          splitPayments.length > 0 ? "split" : paymentMode,
        paymentAmount: Math.round(externalPaid * 100) / 100,
        paymentStatus: "paid",
        paymentSource:
          paymentMode === "membership" && splitPayments.length === 0
            ? "membership"
            : "external",
      });

      const completedOrder = completed.order || order;

      setSuccess(completedOrder);
      setSuccessOpen(true);
      clearCart();

      if (payments.some((payment) => payment.method === "cash")) {
        kickCashDrawer().catch(() => {});
      }

      reloadHeld();

      if (hasSavedPrinter() && completedOrder.invoiceId) {
        printInvoiceById(completedOrder.invoiceId).catch(() => {});
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCharging(false);
    }
  }, [
    cart.length,
    charging,
    busy,
    splitPayments,
    paymentMode,
    pricing.total,
    tender,
    membership?.remaining,
    draft?.status,
    ensureDraft,
    clearCart,
    reloadHeld,
  ]);

  const handleOpenSplit = useCallback(() => {
    if (paymentMode === "membership") setPaymentMode("cash");
    setSplitOpen(true);
  }, [paymentMode]);

  const recallOrder = useCallback(
    (order) => {
      if (charging) return false;

      if (
        cart.length &&
        !window.confirm("Replace the current cart with this held order?")
      ) {
        return false;
      }

      const items = Array.isArray(order.items) ? order.items : [];

      setCart(
        items.map((item, index) => ({
          lineId: `${item.productId || item.id || "line"}-${index}`,
          productId: item.productId || item.id || `line-${index}`,
          name: item.name || "Item",
          unitPrice: Number(item.unitPrice || item.price || 0),
          qty: Number(item.qty || 1),
          notes: item.notes || "",
          image: null,
        })),
      );
      setDraft(order);
      setMode(order.mode || "dine-in");
      setManualDiscount(Number(order.manualDiscount || 0));
      setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
      setSplitPayments([]);
      setTender("");
      setPaymentMode("cash");

      const nextCustomer = order.customer
        ? {
            id: order.customerId || null,
            ...order.customer,
          }
        : null;

      if (nextCustomer) {
        selectCustomer(nextCustomer);
      } else {
        setCustomer(null);
        setMembership(null);
      }

      return true;
    },
    [cart.length, charging, selectCustomer],
  );

  const discardHeld = useCallback(
    async (order) => {
      if (charging) return;
      if (!window.confirm("Cancel this held order?")) return;

      try {
        await updateOrder(order.id, { status: "cancelled" });

        if (draft?.id === order.id) clearCart();

        setHeldOrders((current) =>
          current.filter((item) => item.id !== order.id),
        );
        toast.success("Held order cancelled");
      } catch (error) {
        toast.error(error.message);
      }
    },
    [charging, draft?.id, clearCart],
  );

  const scanBarcode = useCallback(
    (code) => {
      const product = products.find((item) =>
        productMatchesCode(item, code),
      );

      if (!product) {
        toast.error("No product matches that code");
        return;
      }

      addProduct(product);
      toast.success(`${product.name} added`);
    },
    [products, addProduct],
  );

  const handleNewOrder = useCallback(() => {
    if (charging) return;
    if (cart.length && !window.confirm("Clear the current cart?")) return;
    clearCart();

    /*
     * While the URL still carries ?orderId=, a reload would resurrect the
     * opened order into what the user just cleared. Drop the param so the
     * register behaves like a genuinely new ticket.
     */
    if (loadOrderId) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("orderId");

      const query = params.toString();

      router.replace(
        query ? `/business/orders?${query}` : "/business/orders",
        { scroll: false },
      );
    }
  }, [
    cart.length,
    charging,
    clearCart,
    loadOrderId,
    router,
    searchParams,
  ]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      toast.error("Fullscreen is not available");
    }
  }, []);

  const exit = useCallback(() => {
    if (window.history.length > 1) router.back();
    else router.push("/business/orders");
  }, [router]);

  const handlePrintSuccess = useCallback(async () => {
    if (!success?.invoiceId || printing) return;
    setPrinting(true);

    try {
      await printInvoiceById(success.invoiceId);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPrinting(false);
    }
  }, [success?.invoiceId, printing]);

  useEffect(() => {
    const handler = (event) => {
      if (charging) return;

      if (event.key === "F1") {
        event.preventDefault();
        document
          .querySelector('input[placeholder^="Search dishes"]')
          ?.focus();
        return;
      }

      if (event.key === "F2") {
        event.preventDefault();
        setBarcodeOpen(true);
        return;
      }

      if (event.key === "F3") {
        event.preventDefault();
        setCustomOpen(true);
        return;
      }

      if (event.key === "F7") {
        event.preventDefault();
        handleKot();
        return;
      }

      if (event.key === "F8") {
        event.preventDefault();
        handlePrintBill();
        return;
      }

      if (event.key === "F9") {
        event.preventDefault();
        handleHold();
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        handleCharge();
      }
    };

    window.addEventListener("keydown", handler);

    return () => window.removeEventListener("keydown", handler);
  }, [charging, handleKot, handlePrintBill, handleHold, handleCharge]);

  const canUsePos =
    Boolean(user) &&
    hasPermission(user, "orders", "read") &&
    hasPermission(user, "orders", "create") &&
    hasPermission(user, "orders", "edit") &&
    hasPermission(user, "products", "read");

  if (loading) {
    return (
      <div className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-slate-100 sm:-m-6">
        <div className="text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-orange-500" />
          <p className="mt-2 text-xs font-medium text-slate-500">
            Opening the register...
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-slate-100 p-6 sm:-m-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-bold text-slate-900">
            Register could not open
          </p>
          <p className="mt-2 text-xs text-slate-500">{loadError}</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button type="button" variant="outline" onClick={exit}>
              Back
            </Button>
            <Button type="button" onClick={() => window.location.reload()}>
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!canUsePos) {
    return (
      <div className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-slate-100 p-6 sm:-m-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-bold text-slate-900">
            POS access required
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Ask an owner or manager for permission to use orders and products.
          </p>
          <Button className="mt-4" type="button" variant="outline" onClick={exit}>
            Back to orders
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="-m-4 flex min-h-[calc(100vh-1px)] flex-col overflow-hidden bg-slate-100 sm:-m-6 lg:h-[calc(100vh-1px)]">
      {charging && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-slate-700 shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
            Processing payment...
          </div>
        </div>
      )}

      <PosHeader
        businessName={tenant?.name}
        userName={user?.name}
        heldCount={heldOrders.length}
        fullscreen={fullscreen}
        onExit={exit}
        onNewOrder={handleNewOrder}
        onHeldOrders={() => setHeldOpen(true)}
        onToggleFullscreen={toggleFullscreen}
      />
      {(draft?.status) && (
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-1.5">
          <div className="text-xs font-medium text-slate-600">Order Status</div>
          <OrderStatusStepper status={draft.status} mode={draft.mode || mode} config={statusConfig} clickable onClick={() => setStatusOpen(true)} className="flex-1 justify-end" />
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <PosCatalog
          products={products}
          categories={categories}
          search={search}
          onSearchChange={setSearch}
          categoryId={categoryId}
          onCategoryChange={setCategoryId}
          mode={mode}
          onModeChange={setMode}
          supportsDelivery={posConfig?.modes?.includes('delivery') || deliveryAvailable}
          cartQuantities={cartQuantities}
          onAddProduct={addProduct}
          onCustomItem={() => setCustomOpen(true)}
          onOpenBarcode={() => setBarcodeOpen(true)}
          onOpenScanner={() => setBarcodeOpen(true)}
          posConfig={posConfig}
        />

        <PosCart
          cart={cart}
          customer={customer}
          membership={membership}
          walletInfo={walletInfo}
          applyMembership={membershipTender}
          pricing={pricing}
          mode={mode}
          taxRate={taxRate}
          onTaxRateChange={setTaxRate}
          onQtyChange={changeQty}
          onRemove={(id) => changeQty(id, 0)}
          onNotes={changeNotes}
          onClear={clearCart}
          onPickCustomer={() => setCustomerOpen(true)}
          onClearCustomer={clearCustomer}
          onToggleMembership={() => {
            setSplitPayments([]);
            setPaymentMode(membershipTender ? "cash" : "membership");
          }}
          onOpenDiscount={() => setDiscountOpen(true)}
          onOpenCustomItem={() => setCustomOpen(true)}
          onKot={handleKot}
          onPrintBill={handlePrintBill}
          posConfig={posConfig}
          onHold={handleHold}
          paymentMode={paymentMode}
          onPaymentModeChange={setPaymentMode}
          tender={tender}
          onTenderChange={setTender}
          splitPayments={splitPayments}
          onOpenSplit={handleOpenSplit}
          onClearSplit={() => setSplitPayments([])}
          onCharge={handleCharge}
          onOpenInvoice={async () => {
            try {
              const order = await ensureDraft({ tokenize: true });
              const orderId = order.id || draft?.id;
              if (!orderId) throw new Error("No order to open");

              const res = await fetch(`/api/business/orders/${orderId}`, {
                headers: {
                  Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}`,
                },
              });
              const data = await res.json().catch(() => ({}));
              const invoiceId =
                data.order?.invoiceId || data.invoiceId || order.invoiceId;

              if (!invoiceId) {
                toast.error("Invoice not created yet. Complete payment to generate invoice.");
                return;
              }

              window.open(
                `/t/${tenant?.slug || ""}/invoice/${invoiceId}?print=1`,
                "_blank",
                "noopener,noreferrer",
              );
            } catch (error) {
              toast.error(error.message || "Could not open invoice");
            }
          }}
          busy={busy}
          charging={charging}
        />
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-white px-3 py-1.5 text-[9px] text-slate-400 sm:px-4">
        <span className="inline-flex items-center gap-1">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              printerReady ? "bg-emerald-500" : "bg-slate-300"
            }`}
          />
          <Printer className="h-3 w-3" />
          {printerReady ? "Thermal printer available" : "Browser print"}
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          <Wifi className="h-3 w-3" />
          Register synced
        </span>
        {quoteLoading && (
          <span className="inline-flex items-center gap-1 text-orange-500">
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
            Recalculating
          </span>
        )}
        <span className="ml-auto hidden items-center gap-1 md:inline-flex">
          <MonitorSmartphone className="h-3 w-3" />
          F1 Search · F2 Barcode · F3 Custom · F7 KOT · F8 Bill · F9 Hold
        </span>
        <span className="hidden font-semibold text-slate-500 lg:inline">
          Ctrl+Enter to charge
        </span>
      </footer>

      <CustomerPickerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        customersEnabled={modules.includes("customers")}
        onSelect={selectCustomer}
        searchCustomers={searchCustomers}
      />

      <CustomItemDialog
        open={customOpen}
        onOpenChange={setCustomOpen}
        onAdd={addCustomItem}
      />

      <DiscountDialog
        open={discountOpen}
        onOpenChange={setDiscountOpen}
        maximum={maxDiscount}
        current={manualDiscount}
        onApply={setManualDiscount}
      />

      <BarcodeDialog
        open={barcodeOpen}
        onOpenChange={setBarcodeOpen}
        products={products}
        barcodeEnabled={modules.includes("productBarcode")}
        onScan={scanBarcode}
      />

      <SplitPaymentDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        total={pricing.total}
        initial={splitPayments}
        onSave={setSplitPayments}
      />

      <HeldOrdersDialog
        open={heldOpen}
        onOpenChange={setHeldOpen}
        orders={heldOrders}
        onRecall={recallOrder}
        onDiscard={discardHeld}
      />

      <PaymentSuccessDialog
        open={successOpen}
        onOpenChange={setSuccessOpen}
        order={success}
        printing={printing}
        onPrint={handlePrintSuccess}
        onNewOrder={() => {
          setSuccessOpen(false);
          clearCart();
        }}
      />

      <Dialog open={statusOpen} onOpenChange={(open) => {
        setStatusOpen(open);
        if (!open) setStatusNote("");
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update Order Status</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {draft?.status && (
              <div className="flex justify-center py-2">
                <OrderStatusStepper status={draft.status} mode={draft.mode || mode} config={statusConfig} />
              </div>
            )}
            {draft && (
              <>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-700">Change Status</label>
                  <Select
                    value={draft.status}
                    onValueChange={async (newStatus) => {
                      if (!draft?.id) return;
                      setStatusUpdating(true);
                      try {
                        const result = await updateOrder(draft.id, {
                          status: newStatus,
                          ...(statusNote.trim() ? { statusNote: statusNote.trim() } : {}),
                        });
                        setDraft(result.order || result);
                        toast.success(`Status updated to ${getOrderStatusLabel(newStatus)}`);
                        setStatusNote("");
                        reloadHeld();
                      } catch (error) {
                        toast.error(error.message);
                      } finally {
                        setStatusUpdating(false);
                      }
                    }}
                    disabled={statusUpdating}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(statusOptionsForKind(
                        statusConfig,
                        kindForMode(draft.mode || mode),
                        /* Delivery states only for delivery records. */
                        String(draft?.mode || mode).toLowerCase() ===
                          "delivery",
                      ) || []).map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-700">Notes (optional)</label>
                  <Textarea
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Add a note about this status change..."
                    className="min-h-[60px] text-sm"
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusOpen(false)} disabled={statusUpdating}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

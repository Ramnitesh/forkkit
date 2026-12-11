"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Loader2,
  MonitorSmartphone,
  Printer,
  ReceiptText,
  Save,
  StickyNote,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";

import PosCatalog from "@/components/pos/catalog/pos-catalog";
import PosProductOptionsDialog from "@/components/pos/catalog/pos-product-options-dialog";
import PosCart from "@/components/pos/cart/pos-cart";
import PosHeader from "@/components/pos/header/pos-header";
import {
  BarcodeDialog,
  ConfirmDialog,
  CustomerPickerDialog,
  DiscountDialog,
  HeldOrdersDialog,
  OrderActivityDialog,
  PaymentSuccessDialog,
  SplitPaymentDialog,
} from "@/components/pos/shared/pos-dialogs";
import {
  cartLineFromOrderItem,
  cartLineFromProduct,
  cartLineFromResource,
  computeCartPricing,
  firstImageUrl,
  inr,
  orderItemsFromCart,
  productMatchesCode,
  recordKindLabel,
  resourceAvailableLimit,
  resourceIdsFromCart,
  resourceQuantitiesFromCart,
} from "@/components/pos/shared/pos-utils";
import {
  apiJson,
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
  printPaymentSlip,
} from "@/lib/pos/print";
import { supportsDelivery } from "@/lib/business-capabilities";
import { hasPermission } from "@/lib/permissions";
import {
  orderBalanceDue,
  orderLinePaymentStates,
  orderPaidTotal,
} from "@/lib/order-payments";
import { getOrderPaymentState } from "@/lib/order-payment-state";
import { hasSavedPrinter } from "@/lib/printer-transport";
import { useOutletStore } from "@/lib/outlet-context";
import { Button } from "@/components/ui/button";
import { getPosConfig } from "@/lib/pos/industry-config";
import { resolveStatusOnPayment } from "@/lib/pos-settings";
import { getRecordKind } from "@/lib/record-access";
import { canEditRecord } from "@/lib/order-status";
import {
  buildInvoiceShareUrl,
  safeInvoiceReturnTo,
  withInvoiceReturnTo,
} from "@/lib/invoice-share";
import { buildWhatsAppUrl, openExternalUrl } from "@/lib/phone";
import {
  formatInvoiceWhatsAppMessage,
  resolvePaymentSettings,
} from "@/lib/payment-settings";
import OrderStatusStepper from "@/components/business/OrderStatusStepper";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { cn } from "@/lib/utils";
import { STATUS_DOT_STYLES } from "@/components/business/OrderStatusBadge";
import {
  canonicalStatusKey,
  getStatusLabel,
  kindForMode,
  resolveOrderStatusSettings,
  statusOptionsForKind,
  withCurrentStatusOption,
} from "@/lib/order-status-config";
import {
  orderItemOptionSignature,
  productHasOptions,
} from "@/lib/product-options";

const DEFAULT_TAX_RATE = 0;

/*
 * The modes whose records are reservations/appointments rather than an
 * order behind a counter. Resources only belong on those records.
 * "reservation" is the booking-like spelling older records use.
 */
const RESOURCE_MODES = ["booking", "appointment", "reservation"];

const isResourceMode = (value) =>
  RESOURCE_MODES.includes(
    String(value || "")
      .trim()
      .toLowerCase(),
  );

const pad2 = (n) => String(n).padStart(2, "0");

/*
 * A stored timestamp back into the datetime-local input format, in the
 * browser's own timezone - the same round trip the Orders page makes, so
 * a recalled order's slot reads back exactly what was entered.
 */
const toLocalInput = (value) => {
  if (!value) return "";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return "";

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`;
};

/*
 * The customer and the order's optional details are edited straight into
 * React state. They only reach the server on Save (or an action like KOT /
 * bill / charge, which saves first). Comparing this snapshot with the values
 * carried by the last successful write tells us whether leaving the register
 * or clearing the bill would lose an edit.
 *
 * The status note is deliberately NOT part of this snapshot: no order write
 * except the header's Save persists `trackingNote`, so it has its own
 * dirty check against the saved order below.
 */
const orderEditSnapshot = (fields = {}) =>
  JSON.stringify({
    mode: fields.mode || "",
    customerId: fields.customer?.id || null,
    customerName: fields.customer?.name || "",
    customerPhone: fields.customer?.phone || "",
    address: String(fields.posAddress || "").trim(),
    schedule: fields.posSchedule || "",
    notes: String(fields.posNotes || "").trim(),
    manualDiscount: Number(fields.manualDiscount || 0),
    taxRate: Number(fields.taxRate || 0),
  });

/*
 * Cart lines carry editor-only fields (like _editingNotes), so snapshot the
 * same product the server receives rather than the raw cart objects.
 */
const cartSnapshot = (cart = []) =>
  JSON.stringify(orderItemsFromCart(Array.isArray(cart) ? cart : []));

/*
 * Identity used to line a live cart back up with the record it was loaded
 * from. Only price-affecting choices are included (product, variant, add-ons)
 * so editing a line's note does not make it look like a brand new, unpaid
 * line. The register merges by the same product + option shape, so it is
 * stable across add / quantity changes.
 */
const orderLineMatchKey = (line) => {
  const productId = String(
    line?.productId || line?.catalogId || line?.resourceId || line?.id || "",
  ).trim();

  if (!productId) return "";

  const variant =
    line?.variantKey || line?.variantLabel || line?.variantId || "";
  const addons = (Array.isArray(line?.addons) ? line.addons : [])
    .map((addon) => `${addon?.name || ""}:${Number(addon?.price || 0)}`)
    .sort()
    .join(",");

  return `${productId}::${variant}::${addons}`;
};

export default function PosWorkspace({ orderIdOverride } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const outletId = useOutletStore((state) => state.outletId);
  const loadOrderId = orderIdOverride || searchParams.get("orderId");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [user, setUser] = useState(null);
  const hasFullPosAccess =
    Boolean(user) &&
    hasPermission(user, "orders", "read") &&
    hasPermission(user, "orders", "create") &&
    hasPermission(user, "orders", "edit") &&
    hasPermission(user, "products", "read");
  const canViewLinkedOrder =
    Boolean(loadOrderId) && hasPermission(user, "orders", "read");
  const canEditLinkedOrder =
    canViewLinkedOrder && hasPermission(user, "orders", "edit");
  const readOnlyOrderView = canViewLinkedOrder && !canEditLinkedOrder;
  const canReadProducts = hasPermission(user, "products", "read");
  const [modules, setModules] = useState([]);
  const [access, setAccess] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [resources, setResources] = useState([]);
  const showCatalog = canReadProducts || resources.length > 0;
  /*
   * Per-resource units still free at the register's chosen slot. `/api/
   * business/resources` supplies the catalog; this endpoint answers the
   * narrower "what is free at THIS date/time" question.
   */
  const [resourceAvailability, setResourceAvailability] = useState({});
  const [heldOrders, setHeldOrders] = useState([]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState("products");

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

  const teamsEnabled = modules.includes("teams");
  const bookingsEnabled = modules.includes("bookings");
  const canOpenSale = Boolean(
    posConfig?.caps?.hasOrders ||
    posConfig?.modes?.some((configuredMode) => !isResourceMode(configuredMode)),
  );
  const canOpenBooking = bookingsEnabled;
  const showNewPosChoice = canOpenSale && canOpenBooking;
  const saleMode =
    posConfig?.modes?.find(
      (configuredMode) => !isResourceMode(configuredMode),
    ) || "pickup";
  const bookingMode =
    posConfig?.modes?.find(isResourceMode) ||
    (posConfig?.allowAppointments ? "appointment" : "booking");
  const bookingTypeLabel = posConfig?.allowAppointments
    ? "Appointment"
    : posConfig?.allowBookings || posConfig?.requireTable
      ? `${posConfig.resourceType[0].toUpperCase()}${posConfig.resourceType.slice(1)} Booking`
      : "Booking";
  const isStaffUser = String(user?.role || "").toLowerCase() === "staff";
  const canAssignStaff =
    teamsEnabled &&
    ["owner", "manager", "super_admin"].includes(
      String(user?.role || "").toLowerCase(),
    );

  const [mode, setMode] = useState(() => posConfig?.modes?.[0] || "dine-in");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [membership, setMembership] = useState(null);
  const [walletInfo, setWalletInfo] = useState(null);
  const [manualDiscount, setManualDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(DEFAULT_TAX_RATE);
  const [paymentMode, setPaymentMode] = useState("upi");
  const [tender, setTender] = useState("");
  const [splitPayments, setSplitPayments] = useState([]);
  const [draft, setDraft] = useState(null);

  /*
   * A record runs the workflow its own mode belongs to: pickup/delivery/
   * dine-in use "orders", while bookings, appointments and reservations use
   * "bookings". Both are configured in Settings, so the status stepper and
   * its change dialog read the same tenant labels/steps the Orders screen
   * does - the title stays "Update Order Status" either way.
   */
  const statusKind = kindForMode(draft?.mode || mode);

  /*
   * The record currently open in the register is not a bill waiting to be
   * recalled - recalling it again would replace the same draft with itself.
   * Hide it from the held list (and its header count), whether it was opened
   * by a deep link or has already been loaded into `draft`.
   */
  const visibleHeldOrders = useMemo(() => {
    const openIds = new Set([draft?.id, loadOrderId].filter(Boolean));

    return heldOrders.filter((order) => !openIds.has(order.id));
  }, [heldOrders, draft?.id, loadOrderId]);

  /*
   * The two optional details the register's own order card edits - where
   * the order happens and its schedule slot. Held on the workspace rather
   * than the cart so they ride with the create / update payload and reset
   * with the register (clearCart) like every other per-order figure.
   */
  const [posAddress, setPosAddress] = useState("");
  const [posSchedule, setPosSchedule] = useState("");
  const [posNotes, setPosNotes] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  /*
   * Staff assignment follows the same rule as the Orders screen: it is
   * exposed only while Teams & Staff is active, and only owners/managers
   * may change it. A staff user's new records are assigned to them by the
   * API, so the register shows the assignment read-only for that role.
   */
  const [staffList, setStaffList] = useState([]);
  const [assignedStaffId, setAssignedStaffId] = useState("");
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [completedEditUnlocked, setCompletedEditUnlocked] = useState(false);
  const isCompletedDraft =
    String(draft?.status || "")
      .trim()
      .toLowerCase() === "completed";
  const isCancelledDraft =
    String(draft?.status || "")
      .trim()
      .toLowerCase() === "cancelled";
  const assignmentLocked =
    Boolean(draft) &&
    !canEditRecord(draft) &&
    !(isCompletedDraft && completedEditUnlocked);
  const saveBlocked =
    readOnlyOrderView || assignmentLocked || (!draft && !cart.length);

  useEffect(() => {
    setCompletedEditUnlocked(false);
  }, [draft?.id, draft?.status]);

  const [busy, setBusy] = useState(false);
  const [charging, setCharging] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [printerReady, setPrinterReady] = useState(false);

  const [customerOpen, setCustomerOpen] = useState(false);
  const [newPosChoiceOpen, setNewPosChoiceOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [optionProduct, setOptionProduct] = useState(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [success, setSuccess] = useState(null);
  const [successOpen, setSuccessOpen] = useState(false);
  /* Survives "New order" so the mobile menu keeps the paid-bill actions. */
  const [lastPaidBill, setLastPaidBill] = useState(null);
  const [statusNote, setStatusNote] = useState("");
  // Edited inside the status dialog; that dialog's own save button commits
  // them immediately, so they are no longer waiting on the header Save.
  const [pendingStatus, setPendingStatus] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);

  /*
   * In-register confirmation, replacing the browser window.confirm(): the
   * flow that needs approval opens this modal and stores its "proceed"
   * action here (clear cart / replace cart / cancel held order). The dialog
   * below is a dumb shell over this state.
   */
  const [confirmAction, setConfirmAction] = useState(null);

  const [saving, setSaving] = useState(false);
  const [savedEditSnapshot, setSavedEditSnapshot] = useState(() =>
    orderEditSnapshot({ taxRate, mode }),
  );
  const [savedCartSnapshot, setSavedCartSnapshot] = useState(() =>
    cartSnapshot([]),
  );

  /*
   * The latest editable values are mirrored into a ref so a queued write can
   * record exactly which snapshot it persisted - even when the user keeps
   * typing while the request is in flight. Newer edits then stay dirty.
   */
  const editFieldsRef = useRef({});
  editFieldsRef.current = {
    mode,
    customer,
    posAddress,
    posSchedule,
    posNotes,
    manualDiscount,
    taxRate,
  };
  const statusNoteRef = useRef(statusNote);
  statusNoteRef.current = statusNote;

  const markSavedEditSnapshot = useCallback((snapshot) => {
    setSavedEditSnapshot(snapshot);
  }, []);
  const markSavedCartSnapshot = useCallback((snapshot) => {
    setSavedCartSnapshot(snapshot);
  }, []);

  const currentEditSnapshot = useMemo(
    () =>
      orderEditSnapshot({
        mode,
        customer,
        posAddress,
        posSchedule,
        posNotes,
        manualDiscount,
        taxRate,
      }),
    [
      mode,
      customer,
      posAddress,
      posSchedule,
      posNotes,
      manualDiscount,
      taxRate,
    ],
  );
  const statusNoteDirty =
    Boolean(draft?.id) &&
    String(statusNote || "").trim() !==
      String(draft?.trackingNote || "").trim();
  const statusDirty =
    Boolean(draft?.id) &&
    String(canonicalStatusKey(pendingStatus) || pendingStatus || "") !==
      String(canonicalStatusKey(draft?.status) || draft?.status || "");
  const cartDirty = cartSnapshot(cart) !== savedCartSnapshot;
  const hasUnsavedChanges =
    cartDirty ||
    currentEditSnapshot !== savedEditSnapshot ||
    statusNoteDirty ||
    statusDirty;

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    // Native prompt for refreshes/tab closes; in-app exits use ConfirmDialog.
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedChanges]);

  const refreshTimer = useRef(null);
  const customerRequest = useRef(0);
  const currentOutlet = useRef(outletId);
  currentOutlet.current = outletId;

  // Keep the latest cart/order available to queued saves without waiting for
  // a React render, and serialize writes so rapid clicks cannot race.
  const cartRef = useRef(cart);
  const draftRef = useRef(draft);
  const orderSaveQueue = useRef(Promise.resolve());
  const saveGeneration = useRef(0);
  const modeInitialized = useRef(false);

  /*
   * Cart edits are staged locally now. Adds, quantity changes, removals and
   * item notes all stay pending until the header's Save button (or an action
   * like KOT / bill / charge, which saves first) writes the whole order.
   */
  const stageCart = useCallback(
    (nextCart) => {
      const existingOrder = draftRef.current;
      const completedUnlocked =
        String(existingOrder?.status || "")
          .trim()
          .toLowerCase() === "completed" && completedEditUnlocked;

      if (
        existingOrder &&
        !canEditRecord(existingOrder) &&
        !completedUnlocked
      ) {
        toast.error("This order is locked. Unlock it to make changes.");
        return false;
      }

      cartRef.current = nextCart;
      setCart(nextCart);
      return true;
    },
    [completedEditUnlocked],
  );

  /*
   * The initial mode was computed before the tenant (and therefore the
   * industry config) had loaded, so it could still be the retail default
   * "pickup" in a booking/appointment register. Once the tenant arrives,
   * adopt the register's configured order type unless an order is being
   * opened - that one supplies its own mode from the record.
   */
  useEffect(() => {
    if (modeInitialized.current || !tenant) return;

    modeInitialized.current = true;

    if (loadOrderId) return;

    const configuredMode = posConfig?.modes?.[0];

    if (configuredMode) {
      setMode(configuredMode);
      markSavedEditSnapshot(
        orderEditSnapshot({ taxRate: DEFAULT_TAX_RATE, mode: configuredMode }),
      );
    }
  }, [tenant, posConfig, loadOrderId, markSavedEditSnapshot]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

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
        setResources(payload.resources || []);
        setHeldOrders(payload.heldOrders);

        if (loadOrderId) {
          try {
            const token =
              typeof window !== "undefined"
                ? localStorage.getItem("indocia-token")
                : null;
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
                const nextCart = items.map(cartLineFromOrderItem);
                const productImageById = new Map(
                  (payload.products || []).map((product) => [
                    product.id,
                    firstImageUrl(product?.images),
                  ]),
                );
                for (const line of nextCart) {
                  if (!line.image && line.productId) {
                    line.image = productImageById.get(line.productId) || null;
                  }
                }
                const linkedResourceIds =
                  getRecordKind(order) === "booking"
                    ? [
                        ...(Array.isArray(order.resourceIds)
                          ? order.resourceIds
                          : []),
                        order.resourceId,
                      ].filter(Boolean)
                    : [];
                const storedResourceQuantities = {
                  ...(order.customer?.resourceQuantities || {}),
                  ...(order.resourceQuantities || {}),
                };

                const represented = new Set(
                  nextCart
                    .filter((item) => item._resource)
                    .map((item) => item.resourceId),
                );

                /*
                 * Records created before resource lines were stored as
                 * order items still carry their resource on the booking.
                 * Rebuild those lines so opening the record in the
                 * register preserves the link instead of clearing it.
                 */
                for (const resourceId of linkedResourceIds) {
                  if (represented.has(resourceId)) continue;

                  const resource = (payload.resources || []).find(
                    (item) => item.id === resourceId,
                  );

                  if (resource) {
                    nextCart.push({
                      ...cartLineFromResource(resource),
                      qty: Math.max(
                        1,
                        Math.floor(
                          Number(storedResourceQuantities[resourceId] || 1),
                        ),
                      ),
                    });
                    represented.add(resourceId);
                  }
                }

                setCart(nextCart);
                markSavedCartSnapshot(cartSnapshot(nextCart));
                setDraft(order);
                setAssignedStaffId(order.assignedStaffId || "");
                const savedMode =
                  order.mode ||
                  (getRecordKind(order) === "booking" ? "booking" : "dine-in");
                setMode(savedMode);
                setManualDiscount(Number(order.manualDiscount || 0));
                setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
                setSplitPayments([]);
                setTender("");
                setPaymentMode("cash");
                // Same as applyRecall: the order's own location, slot and
                // notes read back for editing.
                const savedAddress = order.customer?.address || "";
                const savedSchedule = toLocalInput(order.scheduledAt);
                const savedNotes = order.notes || "";
                const nextCustomer = order.customer
                  ? {
                      id: order.customerId || null,
                      ...order.customer,
                    }
                  : null;

                setPosAddress(savedAddress);
                setPosSchedule(savedSchedule);
                setPosNotes(savedNotes);
                setStatusNote(order.trackingNote || "");
                setPendingStatus(String(order.status || ""));
                markSavedEditSnapshot(
                  orderEditSnapshot({
                    mode: savedMode,
                    customer: nextCustomer,
                    posAddress: savedAddress,
                    posSchedule: savedSchedule,
                    posNotes: savedNotes,
                    manualDiscount: Number(order.manualDiscount || 0),
                    taxRate: Number(order.taxRate ?? DEFAULT_TAX_RATE),
                  }),
                );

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
  }, [outletId, loadOrderId, markSavedCartSnapshot, markSavedEditSnapshot]);

  useEffect(() => {
    if (!canAssignStaff) {
      setStaffList([]);
      return;
    }

    let active = true;

    apiJson("/api/business/staff")
      .then((data) => {
        if (!active) return;

        setStaffList(
          Array.isArray(data.staff)
            ? data.staff.map((member) => ({
                id: member.id,
                name: member.name,
              }))
            : [],
        );
      })
      .catch(() => {
        if (active) setStaffList([]);
      });

    return () => {
      active = false;
    };
  }, [canAssignStaff]);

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
  const quoteResourceQuantities = useMemo(
    () => resourceQuantitiesFromCart(cart),
    [cart],
  );
  const quoteKey = useMemo(
    () =>
      JSON.stringify({
        items: quoteItems,
        resourceQuantities: quoteResourceQuantities,
        scheduledAt: posSchedule,
        outletId,
        excludeOrderId: draft?.id || null,
        customerId: customer?.id || null,
        applyMembership: membershipTender,
        manualDiscount,
        taxRate,
        mode,
      }),
    [
      quoteItems,
      quoteResourceQuantities,
      posSchedule,
      outletId,
      draft?.id,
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
          resourceQuantities: quoteResourceQuantities,
          scheduledAt: posSchedule ? new Date(posSchedule).toISOString() : null,
          outletId: outletId && outletId !== "all" ? outletId : null,
          excludeOrderId: draft?.id || null,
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

  /*
   * Resource lines are the single source of truth for which resources a
   * booking is attached to. Removing the line unlinks the resource on the
   * next order write; adding a zero-priced one still links it.
   *
   * A record's kind is authoritative: getRecordKind() reads the stored
   * mode and falls back to the schedule, matching the Orders screen. A
   * new record uses the register's configured type (booking/appointment)
   * rather than assuming the `mode` state is already the right value.
   */
  const hasActiveResources = resources.some(
    (resource) => resource.isActive !== false,
  );
  const isBookingRegister = Boolean(
    bookingsEnabled || posConfig?.allowBookings || posConfig?.allowAppointments,
  );
  const bookingRecord = useMemo(() => {
    if (draft) {
      return (
        getRecordKind({ ...draft, mode: mode || draft.mode }) === "booking"
      );
    }

    return isBookingRegister && isResourceMode(mode);
  }, [draft, isBookingRegister, mode]);
  const resourceRequired = bookingRecord && hasActiveResources;

  /*
   * Refresh the live count whenever the operator changes the booking time,
   * branch or the record being edited. The same slot is sent to the write
   * path, so what the card shows and what the server accepts agree.
   */
  useEffect(() => {
    if (resources.length === 0) {
      setResourceAvailability({});
      return undefined;
    }

    let active = true;
    const params = new URLSearchParams();
    const scheduledAt = posSchedule
      ? new Date(posSchedule).toISOString()
      : new Date().toISOString();

    params.set("scheduledAt", scheduledAt);

    if (outletId && outletId !== "all") {
      params.set("outletId", outletId);
    }

    if (draft?.id) {
      params.set("excludeOrderId", draft.id);
    }

    const timer = window.setTimeout(() => {
      apiJson(`/api/business/resources/availability?${params.toString()}`)
        .then((data) => {
          if (active) setResourceAvailability(data.resourceAvailability || {});
        })
        .catch(() => {
          if (active) setResourceAvailability({});
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [resources.length, posSchedule, outletId, draft?.id]);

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

  const changeNotes = useCallback((id, patch) => {
    const nextCart = (cartRef.current || []).map((item) =>
      item.lineId === id ? { ...item, ...patch } : item,
    );

    // Update the ref immediately so the save handler always reads
    // the latest note, even before the next render.
    cartRef.current = nextCart;
    setCart(nextCart);
  }, []);

  /*
   * Declared before the save callbacks that depend on it: referencing a
   * callback in a later useCallback dep array would otherwise read this
   * const before initialization on the first render.
   */
  const buildPayload = useCallback(
    (cartOverride = cart, modeOverride = mode) => {
      /*
       * Order modes (dine-in / pickup / delivery) never carry resource
       * links; only booking-like records do. Use the same record-kind
       * rule as the Orders screen, and fall back to the register's
       * configured type while no record exists yet.
       */
      const currentRecord = draftRef.current;
      const booking = currentRecord?.id
        ? getRecordKind({
            ...currentRecord,
            mode: modeOverride || currentRecord.mode,
          }) === "booking"
        : isBookingRegister && isResourceMode(modeOverride);
      const resourceIds = booking ? resourceIdsFromCart(cartOverride) : [];
      const resourceQuantities = booking
        ? resourceQuantitiesFromCart(cartOverride)
        : {};

      return {
        items: orderItemsFromCart(cartOverride),
        mode: modeOverride,
        customer: {
          name: customer?.name || customer?.phone || "Walk-in",
          phone: customer?.phone || null,
          /*
           * Order-scoped location: typed against THIS order in the register,
           * never copied from the directory. Empty is allowed - it is the
           * same "(optional)" field the New Order dialog ships.
           */
          address: posAddress.trim() || null,
        },
        /*
         * Schedule slot. Optional for every mode the register can start -
         * the server validates bookings separately, and it stores whatever
         * parses (ISO), else nothing.
         */
        scheduledAt: posSchedule ? new Date(posSchedule).toISOString() : null,
        notes: posNotes.trim() || null,
        customerId: customer?.id || null,
        manualDiscount,
        taxRate,
        applyMembership: membershipTender,
        businessDate: localBusinessDate(),
        outletId: outletId && outletId !== "all" ? outletId : null,
        /*
         * Keep the pot a record already settled with. Re-labelling a
         * wallet-paid record "external" on an ordinary item save would trip
         * the server's "return the wallet money first" guard and make the
         * record un-editable. A record with no pot money keeps the old
         * membership/external answer.
         */
        paymentSource:
          Number(currentRecord?.walletApplied || 0) > 0.01 ||
          Number(currentRecord?.membershipWalletPaid || 0) > 0.01
            ? String(currentRecord?.paymentSource || "membership")
            : membershipTender
              ? "membership"
              : "external",
        resourceId: resourceIds[0] || null,
        resourceIds,
        resourceQuantities,
        ...(canAssignStaff ? { assignedStaffId: assignedStaffId || null } : {}),
      };
    },
    [
      cart,
      mode,
      customer,
      posAddress,
      posSchedule,
      posNotes,
      manualDiscount,
      taxRate,
      membershipTender,
      outletId,
      canAssignStaff,
      assignedStaffId,
      isBookingRegister,
    ],
  );

  /*
   * The note text is already staged on the cart line by the cart editor.
   * "Done" only leaves the inline editor; nothing is written until the
   * header's Save button is pressed.
   */
  const saveItemNote = useCallback(
    (id) => {
      if (busy || charging) return false;

      return Boolean(
        (cartRef.current || []).some((item) => item.lineId === id),
      );
    },
    [busy, charging],
  );

  const clearCart = useCallback(
    (nextMode = mode) => {
      customerRequest.current += 1;
      setMode(nextMode);
      setCart([]);
      setSuccess(null);
      setCustomer(null);
      setMembership(null);
      setWalletInfo(null);
      setManualDiscount(0);
      setTaxRate(DEFAULT_TAX_RATE);
      setTender("");
      setSplitPayments([]);
      setPaymentMode("cash");
      saveGeneration.current += 1;
      cartRef.current = [];
      draftRef.current = null;
      setDraft(null);
      setAssignedStaffId("");
      setPosAddress("");
      setPosSchedule("");
      setPosNotes("");
      setStatusNote("");
      setPendingStatus("");
      setQuote(null);
      markSavedEditSnapshot(
        orderEditSnapshot({ taxRate: DEFAULT_TAX_RATE, mode: nextMode }),
      );
      markSavedCartSnapshot(cartSnapshot([]));
    },
    [markSavedCartSnapshot, markSavedEditSnapshot, mode],
  );

  const previousOutlet = useRef(outletId);

  useEffect(() => {
    if (previousOutlet.current === outletId) return;

    previousOutlet.current = outletId;
    window.clearTimeout(refreshTimer.current);
    clearCart();
    setLastPaidBill(null);
  }, [outletId, clearCart]);

  const selectCustomer = useCallback(async (nextCustomer) => {
    const requestId = customerRequest.current + 1;
    customerRequest.current = requestId;

    setCustomer(nextCustomer);
    setMembership(null);
    setWalletInfo(null);

    if (nextCustomer?.id) {
      try {
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("indocia-token")
            : null;
        const res = await fetch(
          `/api/business/customers/${nextCustomer.id}/wallet`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        );
        if (res.ok) {
          const data = await res.json();
          if (requestId === customerRequest.current) {
            setWalletInfo(data.wallet || data);
          }
        }
      } catch {}
    }

    if (!nextCustomer?.id || !modulesRef.current.includes("membership")) return;

    const result = await lookupMembership(nextCustomer.id);

    if (requestId === customerRequest.current && result?.membership) {
      setMembership(result.membership);
    }
  }, []);

  const clearCustomer = useCallback(() => {
    customerRequest.current += 1;
    setCustomer(null);
    setMembership(null);
    setWalletInfo(null);
    setPaymentMode("cash");
  }, []);

  const ensureDraft = useCallback(
    ({ tokenize = true } = {}) => {
      const writtenSnapshot = orderEditSnapshot(editFieldsRef.current);
      const writtenCartSnapshot = cartSnapshot(cartRef.current);

      // Join the same queue so a save cannot race a preceding one. Actions
      // like KOT, bill, hold or charge intentionally save the staged cart.
      const saveTask = orderSaveQueue.current
        .catch(() => {})
        .then(async () => {
          const latestCart = cartRef.current;

          if (!latestCart.length) {
            throw new Error("Add at least one item");
          }

          const latestDraft = draftRef.current;
          if (
            latestDraft &&
            !canEditRecord(latestDraft) &&
            !(
              String(latestDraft?.status || "")
                .trim()
                .toLowerCase() === "completed" && completedEditUnlocked
            )
          ) {
            throw new Error("This order is locked. Unlock it to make changes.");
          }

          /*
           * A booking/appointment has to name the table, room, chair or
           * other resource it holds. Zero-priced resources count - the
           * link is the requirement, not the charge.
           */
          if (
            resourceRequired &&
            resourceIdsFromCart(latestCart).length === 0
          ) {
            throw new Error(
              "Select at least one resource for this booking or appointment",
            );
          }

          const payload = buildPayload(latestCart);
          const existingOrder = draftRef.current;
          let result;

          if (existingOrder?.id) {
            result = await updateOrder(existingOrder.id, payload);
          } else {
            result = await createOrder({
              ...payload,
              status: "pending",
              tokenize,
            });
          }

          const order = result.order || result;

          if (!order?.id) {
            throw new Error("Order could not be saved");
          }

          draftRef.current = order;
          setDraft(order);
          setAssignedStaffId(order.assignedStaffId || "");
          markSavedEditSnapshot(writtenSnapshot);
          markSavedCartSnapshot(writtenCartSnapshot);
          scheduleHeldReload();

          return order;
        });

      orderSaveQueue.current = saveTask;
      return saveTask;
    },
    [
      buildPayload,
      scheduleHeldReload,
      resourceRequired,
      completedEditUnlocked,
      markSavedCartSnapshot,
      markSavedEditSnapshot,
    ],
  );

  // Product cards, resource cards and barcode scans all enter this path.
  const addCartLine = useCallback(
    (next) => {
      const current = cartRef.current || [];

      // A catalog item already in the cart must remain a single line. Match
      // by productId as well as lineId so the same product/resource
      // increments even if its cart-line key was generated differently.
      // Different add-ons are a different line, not extra quantity of the
      // plain item.
      const optionSignature = (line) => orderItemOptionSignature(line);
      const nextProductId = String(next.productId ?? next.resourceId ?? "");
      const nextSignature = optionSignature(next);
      const index = current.findIndex((item) => {
        const sameOptions = optionSignature(item) === nextSignature;
        const sameLine = item.lineId === next.lineId && sameOptions;
        const sameProduct =
          nextProductId &&
          String(item.productId ?? "") === nextProductId &&
          sameOptions;

        return sameLine || sameProduct;
      });

      if (next._resource) {
        const resourceId = next.resourceId || next.productId;
        const resource = resources.find((item) => item.id === resourceId);
        const limit = resourceAvailableLimit(resource, resourceAvailability);
        const currentQty = index === -1 ? 0 : Number(current[index].qty || 1);

        if (currentQty + Number(next.qty || 1) > limit) {
          toast.error(
            `Only ${limit} ${resource?.name || "resource"} can be added`,
          );
          return;
        }
      }

      const nextCart =
        index === -1
          ? [...current, next]
          : current.map((item, itemIndex) =>
              itemIndex === index
                ? {
                    ...item,
                    qty: Number(item.qty || 1) + Number(next.qty || 1),
                  }
                : item,
            );

      stageCart(nextCart);
    },
    [resources, resourceAvailability, stageCart],
  );

  const changeQty = useCallback(
    (id, qty) => {
      const current = cartRef.current || [];
      const line = current.find((item) => item.lineId === id);

      if (!line) return;

      const nextQty = Math.max(0, Math.floor(Number(qty) || 0));

      if (nextQty === Number(line.qty || 0)) return;

      if (line._resource) {
        const resourceId = line.resourceId || line.productId;
        const resource = resources.find((item) => item.id === resourceId);
        const limit = resourceAvailableLimit(resource, resourceAvailability);

        if (nextQty > limit) {
          toast.error(
            `Only ${limit} ${resource?.name || "resource"} can be added`,
          );
          return;
        }
      }

      const nextCart =
        nextQty <= 0
          ? current.filter((item) => item.lineId !== id)
          : current.map((item) =>
              item.lineId === id ? { ...item, qty: nextQty } : item,
            );

      stageCart(nextCart);
    },
    [resources, resourceAvailability, stageCart],
  );

  const changeProductQty = useCallback(
    (productId, qty) => {
      const line = (cartRef.current || []).find(
        (item) => item.productId === productId,
      );

      if (line) changeQty(line.lineId, qty);
    },
    [changeQty],
  );

  /*
   * Every product entry point - catalog card, barcode, scanner and quick
   * search - lands here. If the product carries options and the caller did
   * not already supply a selection, open the shared options sheet instead of
   * silently adding the base product.
   */
  const addProduct = useCallback(
    (product, options) => {
      if (!product) return;

      if (productHasOptions(product) && !options) {
        setOptionProduct(product);
        return;
      }

      addCartLine(cartLineFromProduct(product, options));
    },
    [addCartLine],
  );

  const addResource = useCallback(
    (resource) => addCartLine(cartLineFromResource(resource)),
    [addCartLine],
  );

  /*
   * Resource quantities are changed from both the catalog card and the cart
   * stepper. Both routes land in `changeQty`, which caps the count at the
   * resource's own `stockQty`.
   */
  const changeResourceQty = useCallback(
    (resourceId, qty) => {
      const line = (cartRef.current || []).find(
        (item) =>
          item._resource && (item.resourceId || item.productId) === resourceId,
      );

      if (line) changeQty(line.lineId, qty);
    },
    [changeQty],
  );

  /*
   * Resources belong only to booking/appointment records. Leaving those
   * modes removes their cart lines so an invisible resource cannot stay
   * charged on an order; the next save also clears resourceIds.
   */
  const handleModeChange = useCallback((nextMode) => {
    setMode(nextMode);

    if (isResourceMode(nextMode)) return;

    const current = cartRef.current || [];
    const nextCart = current.filter((item) => !item._resource);

    if (nextCart.length === current.length) return;

    saveGeneration.current += 1;
    cartRef.current = nextCart;
    setCart(nextCart);
  }, []);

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

  const resolveInvoiceSharePath = useCallback(async () => {
    const invoiceUrlForToken = (token) =>
      buildInvoiceShareUrl(tenant?.slug || "", token);

    const authHeaders = () => ({
      Authorization: `Bearer ${localStorage.getItem("indocia-token") || ""}`,
    });

    const loadInvoiceToken = async (orderId) => {
      const res = await fetch(
        `/api/business/orders/${encodeURIComponent(orderId)}`,
        { headers: authHeaders() },
      );

      if (!res.ok) throw new Error("Could not load this order");

      const data = await res.json().catch(() => ({}));

      return (
        data.order?.invoiceNumber ||
        data.invoiceNumber ||
        data.invoice?.number ||
        data.order?.invoiceId ||
        data.invoiceId ||
        data.invoice?.id
      );
    };

    /*
     * A settled order can be missing its invoice on older data. This endpoint
     * creates it idempotently without touching the locked order itself.
     */
    const ensureInvoice = async (orderId) => {
      const res = await fetch(
        `/api/business/orders/${encodeURIComponent(orderId)}/invoice`,
        { method: "POST", headers: authHeaders() },
      );

      if (!res.ok) return null;

      const data = await res.json().catch(() => ({}));

      return (
        data.shareUrl ||
        invoiceUrlForToken(data.invoice?.number || data.invoice?.id)
      );
    };

    /*
     * The cart is cleared the moment the charge succeeds, so the paid
     * order lives in `success` by the time the header's invoice button is
     * pressed. Prefer its invoice over creating a brand-new draft.
     */
    const existingInvoiceToken =
      draft?.invoiceNumber ||
      success?.invoiceNumber ||
      draft?.invoiceId ||
      success?.invoiceId;

    if (existingInvoiceToken) {
      const url = invoiceUrlForToken(existingInvoiceToken);
      if (!url)
        throw new Error("Storefront link is unavailable for this business");
      return url;
    }

    /*
     * A completed (or cancelled) record is read-only. `ensureDraft` writes
     * the cart back with PATCH, which the API correctly refuses with
     * "A completed record can't be edited...". Read the saved order instead
     * - and backfill the invoice if an older record never got one.
     */
    const settledRecord =
      (draft && !canEditRecord(draft)) ||
      String(success?.status || "").toLowerCase() === "completed";
    const settledOrderId =
      draft?.id || success?.id || success?.orderId || loadOrderId;

    if (settledRecord && settledOrderId) {
      let invoiceUrl = invoiceUrlForToken(
        await loadInvoiceToken(settledOrderId),
      );

      if (!invoiceUrl) invoiceUrl = await ensureInvoice(settledOrderId);

      if (!invoiceUrl) {
        throw new Error(
          "Invoice could not be created for this completed order.",
        );
      }

      return invoiceUrl;
    }

    /*
     * A paid order can still be pending delivery when the owner keeps payment
     * and fulfilment separate. It has no GST invoice yet, and must not fall
     * through to ensureDraft with the now-empty post-payment cart.
     */
    const paidOrderId = success?.id || draft?.id;
    if (paidOrderId && orderBalanceDue(draft || success) <= 0.01) {
      const invoiceUrl = invoiceUrlForToken(
        await loadInvoiceToken(paidOrderId),
      );

      if (invoiceUrl) return invoiceUrl;

      throw new Error(
        "Invoice will be available when this order is completed.",
      );
    }

    const order = await ensureDraft({ tokenize: true });
    const orderId = order.id || draft?.id;
    if (!orderId) throw new Error("No order to open");

    const invoiceToken =
      (await loadInvoiceToken(orderId)) ||
      order.invoiceNumber ||
      order.invoiceId;

    if (!invoiceToken) {
      throw new Error(
        "Invoice not created yet. Complete payment to generate invoice.",
      );
    }

    const url = invoiceUrlForToken(invoiceToken);
    if (!url)
      throw new Error("Storefront link is unavailable for this business");
    return url;
  }, [ensureDraft, draft, success, loadOrderId, tenant]);

  const handleOpenInvoice = useCallback(async () => {
    try {
      const invoiceUrl = await resolveInvoiceSharePath();
      const absolute = new URL(invoiceUrl, window.location.origin).href;
      const href = `${absolute}${absolute.includes("?") ? "&" : "?"}print=1`;
      window.location.assign(withInvoiceReturnTo(href));
    } catch (error) {
      toast.error(error.message || "Could not open invoice");
    }
  }, [resolveInvoiceSharePath]);

  const handleSendInvoice = useCallback(async () => {
    try {
      const invoicePath = await resolveInvoiceSharePath();
      const invoiceHref = new URL(invoicePath, window.location.origin).href;
      const order = draft || success || {};
      const name = order.customer?.name || customer?.name || "Customer";
      const invoiceLabel =
        order.invoiceNumber ||
        order.invoiceId ||
        draft?.invoiceNumber ||
        success?.invoiceNumber ||
        "Invoice";
      const total =
        order.total ?? success?.total ?? draft?.total ?? pricing.total ?? 0;
      const message = formatInvoiceWhatsAppMessage(
        resolvePaymentSettings(tenant).invoiceMessage,
        {
          customerName: name,
          invoiceNumber: invoiceLabel,
          total: inr(total),
          invoiceLink: invoiceHref,
        },
      );
      const url = buildWhatsAppUrl(
        order.customer?.phone || customer?.phone,
        message,
      );

      if (!openExternalUrl(url)) window.location.assign(url);
    } catch (error) {
      toast.error(error.message || "Could not send invoice");
    }
  }, [
    resolveInvoiceSharePath,
    draft,
    success,
    customer,
    pricing.total,
    tenant,
  ]);

  const handleHold = useCallback(async () => {
    if (busy || charging) return;
    setBusy(true);

    try {
      const order = await ensureDraft({ tokenize: true });

      toast.success(`${recordKindLabel(mode)} ${order.token || ""} held`);
      clearCart();
      reloadHeld();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }, [busy, charging, ensureDraft, clearCart, reloadHeld, mode]);

  /*
   * A record opened in the register (held order recall, ?orderId= deep
   * link) can already have collected its full bill. A settled record must
   * not be charged a second time - so the charge button reads "Payment
   * charged" and the rail the bill was paid on is highlighted in the
   * payment strip instead of staying selectable.
   */
  const alreadyPaid = useMemo(() => {
    if (!draft?.id) return false;

    const total = Math.max(0, Number(draft?.total || 0));
    if (total <= 0.01) return false;

    return orderBalanceDue(draft) <= 0.01;
  }, [draft]);

  /*
   * What the record has already collected. A settled bill that takes new
   * lines only needs to collect the difference - the earlier collection is
   * not repeated. Measured with the same helper the server uses, so the
   * register's "new items" figure cannot drift from the balance it writes.
   */
  const paidAmount = useMemo(() => orderPaidTotal(draft), [draft]);

  /*
   * The added-lines charge. Meaningful when the saved record has already
   * collected some money and still owes for lines added afterwards; before
   * that the whole bill is collected as usual. When the cart has unsaved
   * changes the live quote previews the new total, otherwise the saved
   * record's total is authoritative (so a full member discount can never
   * masquerade as an extra charge). Clamped at zero so a removal (or a
   * rounding wobble) never shows a negative top-up.
   */
  const topUpDue = useMemo(() => {
    if (!draft?.id || paidAmount <= 0.01) return 0;

    const total = cartDirty
      ? Number(pricing.total || 0)
      : Number(draft.total || 0);

    return Math.max(
      0,
      Math.round((total - paidAmount) * 100) / 100,
    );
  }, [draft, cartDirty, pricing.total, paidAmount]);

  /*
   * A bill that already holds money and still owes - the register collects
   * only the difference for the lines added after the earlier collection.
   */
  const topUpActive =
    !isCompletedDraft && topUpDue > 0.01 && paidAmount > 0.01;

  /*
   * How the money already collected maps onto the current ticket. A paid
   * record that takes new lines must keep the old lines marked paid and
   * show the newly added line as unpaid (or partial, when only some of it
   * was collected).
   *
   * A collection writes `paidItems` on the record: the lines that were
   * fully settled, and how much each carried. New lines and raised
   * quantities are simply not in that snapshot, so they stay unpaid /
   * partial even after the cart is saved. Records that predate the
   * snapshot (or were settled outside the register) fall back to splitting
   * the collected total against each line's saved amount first, then any
   * amount added since - which still stops an increase on one line from
   * stealing the paid badge from another.
   */
  const linePayments = useMemo(() => {
    if (isCancelledDraft || paidAmount <= 0.01 || !draft?.id || !cart.length) {
      return null;
    }

    const lineAmount = (line) =>
      Number(line.unitPrice || 0) * Number(line.qty || 0);

    const liveTotal = cartDirty ? pricing.total : Number(draft.total || 0);

    /*
     * Nothing is left owing on the current ticket, so every line is
     * covered. This also settles a bill that was collected outside the
     * register after the snapshot was last written.
     */
    if (liveTotal - paidAmount <= 0.01) {
      return new Map(
        cart.map((line) => {
          const amount = lineAmount(line);

          return [line.lineId, { status: "paid", due: amount, paid: amount }];
        }),
      );
    }

    if (Array.isArray(draft.paidItems)) {
      const settledByKey = new Map();

      for (const entry of draft.paidItems) {
        const key = String(entry?.key || "").trim();
        const amount = Number(entry?.amount || 0);

        if (!key || !(amount > 0)) continue;

        settledByKey.set(key, (settledByKey.get(key) || 0) + amount);
      }

      return new Map(
        cart.map((line) => {
          const amount = lineAmount(line);
          const key = orderLineMatchKey(line);
          const settled = key ? settledByKey.get(key) || 0 : 0;
          const paid = Math.min(amount, settled);

          if (key) settledByKey.set(key, settled - paid);

          const status =
            amount <= 0 || paid >= amount - 0.009
              ? "paid"
              : paid > 0.009
                ? "partial"
                : "unpaid";

          return [line.lineId, { status, due: amount, paid }];
        }),
      );
    }

    const savedByKey = new Map();

    for (const item of Array.isArray(draft.items) ? draft.items : []) {
      const key = orderLineMatchKey(item);
      if (!key) continue;

      const amount = Number(item.unitPrice || 0) * Number(item.qty || 0);
      savedByKey.set(key, (savedByKey.get(key) || 0) + amount);
    }

    return orderLinePaymentStates({
      lines: cart.map((line) => {
        const amount = lineAmount(line);
        const key = orderLineMatchKey(line);
        const saved = key ? savedByKey.get(key) || 0 : 0;
        const baselineAmount = Math.min(amount, saved);

        if (key) savedByKey.set(key, saved - baselineAmount);

        return {
          lineId: line.lineId,
          amount,
          baselineAmount,
        };
      }),
      total: liveTotal,
      deliveryFee: cartDirty
        ? pricing.deliveryFee
        : Number(draft.deliveryFee || 0),
      paidAmount,
    });
  }, [
    isCancelledDraft,
    paidAmount,
    draft,
    cart,
    cartDirty,
    pricing,
  ]);

  /*
   * Paid order kept for the mobile menu's right-hand Bill action. A fresh
   * payment clears the cart but keeps `success`, while a paid order opened by
   * deep link keeps its lines in `draft`. Either way the menu can reopen the
   * payment/bill layout without going through the cart.
   */
  const paidBill = useMemo(() => {
    if (alreadyPaid && !isCancelledDraft && draft?.id) return draft;
    if (success) return success;
    return lastPaidBill;
  }, [alreadyPaid, isCancelledDraft, draft, success, lastPaidBill]);

  /*
   * Only a CLOSED (completed) record keeps the read-only paid bill view. A
   * paid-but-open order stays editable - collecting money does not close the
   * sale unless the configured status move actually did.
   */
  const showMobilePaidStrip = Boolean(
    paidBill &&
    (isCompletedDraft && !isCancelledDraft && draft?.id
      ? true
      : cart.length === 0),
  );

  /* Read-only lines/pricing for the paid bill's "View bill" action. */
  const paidCart = useMemo(() => {
    if (!Array.isArray(paidBill?.items)) return [];

    const lines = paidBill.items.map((item, index) =>
      cartLineFromOrderItem(item, index),
    );
    const productImageById = new Map(
      (products || []).map((product) => [product.id, firstImageUrl(product?.images)]),
    );

    for (const line of lines) {
      if (!line.image && line.productId) {
        line.image = productImageById.get(line.productId) || null;
      }
    }

    return lines;
  }, [paidBill, products]);

  const paidPricing = useMemo(() => {
    if (!paidBill) return pricing;

    return {
      ...pricing,
      subtotal: Number(paidBill.subtotal || 0),
      deliveryFee: Number(paidBill.deliveryFee || 0),
      membershipDiscount: Number(paidBill.membershipDiscount || 0),
      manualDiscount: Number(paidBill.manualDiscount || 0),
      taxAmount: Number(paidBill.taxAmount || 0),
      total: Number(paidBill.total || 0),
    };
  }, [paidBill, pricing]);

  const showingPaidBill = mobilePane === "cart" && showMobilePaidStrip;

  /*
   * THE payment-state judge - the same resolver the orders list and the
   * detail view read. A cancelled record's wording ("Payment refunded" vs
   * "Nothing to pay") is decided here once, so the register can never say
   * the opposite of the row it belongs to.
   */
  const draftPaymentStateKey = useMemo(
    () => getOrderPaymentState(draft).key,
    [draft],
  );

  const chargedMode = useMemo(() => {
    if (!alreadyPaid) return null;

    const rails = ["cash", "upi", "card", "wallet", "membership"];
    const payments = Array.isArray(draft?.payments) ? draft.payments : [];

    /*
     * A single recorded payment names the rail this bill settled with -
     * it beats any paymentType echo from an older write.
     */
    if (payments.length === 1) {
      const method = String(payments[0]?.method || "")
        .trim()
        .toLowerCase();

      if (rails.includes(method)) return method;
    }

    // Split bills crossed multiple rails; there is no single one to mark.
    if (payments.length > 1) return null;

    const type = String(draft?.paymentType || "")
      .trim()
      .toLowerCase();

    if (type.includes("upi")) return "upi";
    if (type.includes("card")) return "card";
    if (type.includes("membership")) return "membership";
    if (type.includes("wallet")) return "wallet";
    if (type.includes("cash")) return "cash";

    return null;
  }, [alreadyPaid, draft]);

  const handleCharge = useCallback(async () => {
    if (!cart.length || charging || busy) return;

    /*
     * A bill that has already collected money can still take NEW items.
     * Rather than refusing the charge (or re-collecting the old amount),
     * the register keeps the lines that were already paid as they are and
     * collects only the difference for the lines added afterwards - whether
     * those lines are still in the cart or were already saved on their own.
     * Completed records keep their own balance-collection flow below.
     */
    const draftStatusForCharge = String(draft?.status || "")
      .trim()
      .toLowerCase();

    const topUp =
      Boolean(draft?.id) &&
      draftStatusForCharge !== "completed" &&
      draftStatusForCharge !== "cancelled" &&
      orderPaidTotal(draft) > 0.01;

    /*
     * A cancelled order's bill was returned - charging it again would be
     * charging for a sale that never stands. The cart shows "Payment
     * refunded" and this keeps Ctrl+Enter from bypassing it.
     */
    if (
      String(draft?.status || "")
        .trim()
        .toLowerCase() === "cancelled" &&
      draft?.id
    ) {
      toast.error("Payment refunded - this order was cancelled");
      return;
    }

    /*
     * An order opened from the list may already be completed. Completion
     * and settlement are independent: a record can reach `completed`
     * before the counter collects the money, and its invoice is still
     * payable. Those records can be charged here - the server accepts the
     * payment-only write - but a completed bill that has already
     * collected its total (or a cancelled one) must not be charged again.
     *
     * "Already collected" is measured, not assumed: an order completed
     * with a wallet draw has `walletApplied` set and owes nothing, while
     * a merely completed one still owes the full total. The register has
     * no way to show a balance left over after a part payment, so those
     * are redirected to the reset flow rather than charging the full total
     * a second time.
     */
    const draftStatus = String(draft?.status || "").toLowerCase();
    const collectingOnCompleted = draftStatus === "completed";

    if (draftStatus === "cancelled") {
      toast.error("This order was cancelled and cannot be charged");
      return;
    }

    if (collectingOnCompleted) {
      const due = orderBalanceDue(draft);
      const collected = Math.max(0, Number(draft?.total || 0) - due);

      if (due <= 0.01) {
        toast.error("This order is already settled and cannot be charged");
        return;
      }

      if (collected > 0.01) {
        toast.error(
          "This order already has part of its payment recorded. Reset it from the Orders screen if the balance still needs to be collected.",
        );
        return;
      }

      /*
       * Membership credit is drawn when the record completes, so it is
       * gone by the time we are here; a wallet draw is refused by the
       * server on a settled record. Only the external rails can settle a
       * completed bill.
       */
      if (
        ["membership", "wallet"].includes(paymentMode) ||
        splitPayments.some((payment) =>
          ["membership", "wallet"].includes(String(payment.method || "")),
        )
      ) {
        toast.error(
          "This order is already completed. Collect the balance with cash, UPI or card.",
        );
        return;
      }
    }

    /*
     * A top-up persists the added lines first: the server then owns the new
     * total, and the balance still owing on that saved record is exactly the
     * value of the new lines. Doing it here (rather than folding items into
     * the payment write) keeps the charge request to money only. When the
     * cart is already saved there is nothing to write - charge the saved
     * record's remaining balance as it stands.
     */
    let topUpOrder = null;

    if (topUp) {
      if (cartDirty) {
        try {
          topUpOrder = await ensureDraft({ tokenize: true });
        } catch (error) {
          toast.error(error.message || "Could not save the added items");
          return;
        }
      } else {
        topUpOrder = draft;
      }
    }

    const topUpPaidBefore = topUp ? orderPaidTotal(topUpOrder) : 0;

    /*
     * The figure this charge has to cover. A completed record's stored total
     * is final (its items are locked), and it is the number the server will
     * measure the payment rows against - so use it rather than the live
     * cart quote, which can lag or omit the stored membership discount. A
     * top-up covers only the balance left on the freshly saved record.
     */
    const chargeTotal = topUp
      ? Math.max(
          0,
          Math.round(
            (Number(topUpOrder?.total || 0) - topUpPaidBefore) * 100,
          ) / 100,
        )
      : collectingOnCompleted
        ? Number(draft?.total || 0)
        : pricing.total;

    if (topUp && chargeTotal <= 0.01) {
      toast.info("Nothing to charge - the existing items are already paid");
      return;
    }

    const freeOrder = chargeTotal <= 0;

    /*
     * Membership and wallet are stored pots, not external rails. They settle
     * the bill by drawing from the customer's balance - the server records
     * that through `walletDraw` + `walletPot`, not through a `payments` row.
     * Writing them as payment rows is why the rail never reached the business
     * side: "wallet" is not an external method (the save was rejected), and a
     * "membership" row marked the bill paid without touching the member's
     * credit. Only cash / UPI / card / other use the rows below.
     */
    const drawsFromPot =
      !collectingOnCompleted &&
      splitPayments.length === 0 &&
      ["membership", "wallet"].includes(paymentMode);

    /*
     * A pot draw increases `walletApplied`, and the business side reads a
     * record with wallet money as pot-paid. That is right when the earlier
     * collection also came from a pot, but a record already settled in cash
     * would lose its external figure once the source flips to the wallet.
     * In that one case the new lines must be collected on an external rail.
     */
    if (
      topUp &&
      drawsFromPot &&
      Math.max(0, Number(topUpOrder?.paymentAmount || 0)) > 0.01
    ) {
      toast.error(
        "The new items must be paid with cash, UPI or card - this bill was settled on an external method",
      );
      return;
    }

    let payments = drawsFromPot
      ? []
      : splitPayments.length > 0
        ? splitPayments
        : freeOrder
          ? []
          : [
              {
                method: paymentMode,
                amount: chargeTotal,
                ...(paymentMode === "cash"
                  ? {
                      tendered: Number(tender || chargeTotal),
                      change: Math.max(0, Number(tender || 0) - chargeTotal),
                    }
                  : {}),
              },
            ];

    if (!drawsFromPot) {
      const allocated = payments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0,
      );

      if (Math.abs(allocated - chargeTotal) > 0.01) {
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
        Number(tender) + 0.01 < chargeTotal
      ) {
        toast.error("Cash received is less than the total");
        return;
      }
    }

    if (
      drawsFromPot &&
      paymentMode === "membership" &&
      Number(membership?.remaining || 0) + 0.01 < chargeTotal
    ) {
      toast.error("Membership credit is not enough for this bill");
      return;
    }

    if (
      drawsFromPot &&
      paymentMode === "wallet" &&
      Number(walletInfo?.balance || 0) + 0.01 < chargeTotal
    ) {
      toast.error("Wallet balance is not enough for this bill");
      return;
    }

    /*
     * A top-up extends the payment history rather than replacing it. The
     * server measures `payments` against the whole bill minus wallet money,
     * so a bill settled earlier in cash needs its earlier rows repeated
     * here; a bill settled from a pot needs only the new external rows.
     */
    if (topUp && !drawsFromPot) {
      const walletCovered = Math.max(
        0,
        Number(topUpOrder?.walletApplied || 0),
      );
      const existingRows = Array.isArray(topUpOrder?.payments)
        ? topUpOrder.payments
        : [];
      const existingRowTotal = existingRows.reduce(
        (sum, payment) => sum + Number(payment?.amount || 0),
        0,
      );
      const alreadyExternal =
        Math.round(
          (Number(topUpOrder?.total || 0) - walletCovered - chargeTotal) * 100,
        ) / 100;

      if (alreadyExternal > 0.01) {
        const missingRows = Math.max(0, alreadyExternal - existingRowTotal);
        const priorType = String(topUpOrder?.paymentType || "").toLowerCase();
        const priorRows =
          missingRows > 0.01
            ? [
                {
                  method: ["cash", "upi", "card", "other"].includes(priorType)
                    ? priorType
                    : "other",
                  amount: Math.round(missingRows * 100) / 100,
                },
                ...existingRows,
              ]
            : existingRows;

        payments = [...priorRows, ...payments];
      }
    }

    setCharging(true);

    try {
      /*
       * A completed record is read-only apart from the payment fields, so
       * `ensureDraft`'s item write would be refused. Its stored items and
       * total are already final - charge against that snapshot. A top-up
       * already saved its lines above, so reuse that record.
       */
      const order = topUp
        ? topUpOrder
        : collectingOnCompleted
          ? draft
          : await ensureDraft({ tokenize: true });
      const serverTotal = Number(order.total ?? chargeTotal);

      /*
       * A pot settlement draws against the server's total, not the stale
       * quote; `moveOrderWallet` caps the draw at what is still outstanding.
       */
      const potDraw = drawsFromPot && serverTotal > 0;

      /*
       * Top-ups already measured the charge against the saved record, and a
       * completed record's total is final, so only a fresh save can move the
       * figure under this check.
       */
      if (!topUp && !collectingOnCompleted && Math.abs(serverTotal - chargeTotal) > 0.01) {
        if (splitPayments.length > 0) {
          toast.error(
            `The order total changed to ${inr(serverTotal)}. Review the split payment.`,
          );
          return;
        }

        if (drawsFromPot) {
          if (
            paymentMode === "membership" &&
            Number(membership?.remaining || 0) + 0.01 < serverTotal
          ) {
            toast.error(
              `Membership credit is not enough for the updated bill of ${inr(serverTotal)}`,
            );
            return;
          }

          if (
            paymentMode === "wallet" &&
            Number(walletInfo?.balance || 0) + 0.01 < serverTotal
          ) {
            toast.error(
              `Wallet balance is not enough for the updated bill of ${inr(serverTotal)}`,
            );
            return;
          }
        } else {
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
                          change: Math.max(
                            0,
                            Number(tender || 0) - serverTotal,
                          ),
                        }
                      : {}),
                  },
                ];
        }
      }

      const externalPaid = payments
        .filter((payment) => payment.method !== "membership")
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

      /*
       * Payment and fulfilment stay independent unless the owner opted into a
       * status move under Settings -> "Order status on payment collection".
       * The resolved rule is the ONLY status change a charge may make; a
       * "keep" setting (or a target that no longer applies) must leave the
       * order on its current step instead of silently completing it.
       */
      const statusRule = resolveStatusOnPayment({
        statusOnPayment: posConfig.statusOnPayment,
        mode: order?.mode || draft?.mode || mode,
        currentStatus: order?.status || draft?.status,
        statusConfig,
        kind: statusKind,
      });

      if (statusRule.skipped === "delivery-only") {
        toast.info(
          "Payment collected. The selected status only applies to delivery orders.",
        );
      }

      const paymentWrite = potDraw
        ? {
            /*
             * The draw is the whole payment record for a stored pot: the
             * server moves the money, folds it into walletApplied /
             * membershipWalletPaid, derives the paid status and keeps the
             * rail in `paymentSource` so the business side reads it back as
             * Wallet / Membership instead of a generic "Paid".
             */
            walletDraw: serverTotal,
            walletPot: paymentMode,
            paymentSource: paymentMode,
            paymentType: paymentMode,
          }
        : {
            payments,
            paymentType: splitPayments.length > 0 ? "split" : paymentMode,
            paymentAmount: Math.round(externalPaid * 100) / 100,
            paymentStatus: "paid",
            paymentSource:
              paymentMode === "membership" && splitPayments.length === 0
                ? "membership"
                : "external",
          };

      let paidUpdate;

      if (potDraw) {
        /*
         * A draw and a status move cannot share one request: the server
         * settles the wallet against the pre-update snapshot, so the money
         * is collected first and the status (if the owner configured a move)
         * is applied to the now-settled record in a second write.
         */
        const drawUpdate = await updateOrder(order.id, paymentWrite);

        paidUpdate = statusRule.status
          ? {
              ...drawUpdate,
              order:
                (await updateOrder(order.id, { status: statusRule.status }))
                  .order ||
                drawUpdate.order ||
                order,
            }
          : drawUpdate;
      } else {
        if (statusRule.status) {
          paymentWrite.status = statusRule.status;
        }

        paidUpdate = await updateOrder(order.id, paymentWrite);
      }

      const paidOrder = paidUpdate.order || order;
      const successOrder = {
        ...paidOrder,
        tenantSlug: paidOrder?.tenantSlug || tenant?.slug || null,
        customer: {
          ...(order?.customer || {}),
          ...(paidOrder?.customer || {}),
          name:
            paidOrder?.customer?.name ||
            order?.customer?.name ||
            customer?.name ||
            "Walk-in",
          phone:
            paidOrder?.customer?.phone ||
            order?.customer?.phone ||
            customer?.phone ||
            null,
        },
      };

      /*
       * Keep the paid record on screen instead of resetting the register:
       * the header must show this order id with the status the payment save
       * produced, and the cart/pricing/customer details must still describe
       * that same bill. Only the unsaved editing state is cleared.
       */
      saveGeneration.current += 1;
      draftRef.current = paidOrder;
      setDraft(paidOrder);
      setAssignedStaffId(paidOrder.assignedStaffId || "");
      setStatusNote(paidOrder.trackingNote || "");
      setPendingStatus(String(paidOrder.status || ""));
      markSavedEditSnapshot(orderEditSnapshot(editFieldsRef.current));
      markSavedCartSnapshot(cartSnapshot(cartRef.current));
      setSuccess(successOrder);
      setLastPaidBill(successOrder);
      setSuccessOpen(true);

      if (payments.some((payment) => payment.method === "cash")) {
        kickCashDrawer().catch(() => {});
      }

      reloadHeld();

      if (hasSavedPrinter() && successOrder.invoiceId) {
        printInvoiceById(successOrder.invoiceId).catch(() => {});
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCharging(false);
    }
  }, [
    cart.length,
    cartDirty,
    charging,
    busy,
    alreadyPaid,
    isCancelledDraft,
    splitPayments,
    paymentMode,
    pricing.total,
    tender,
    membership?.remaining,
    walletInfo?.balance,
    draft,
    draft?.status,
    mode,
    statusConfig,
    statusKind,
    posConfig.statusOnPayment,
    ensureDraft,
    markSavedEditSnapshot,
    markSavedCartSnapshot,
    reloadHeld,
  ]);

  const handleOpenSplit = useCallback(() => {
    if (paymentMode === "membership") setPaymentMode("cash");
    setSplitOpen(true);
  }, [paymentMode]);

  const applyRecall = useCallback(
    (order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const nextCart = items.map(cartLineFromOrderItem);
      const productImageById = new Map(
        (products || []).map((product) => [product.id, firstImageUrl(product?.images)]),
      );
      for (const line of nextCart) {
        if (!line.image && line.productId) {
          line.image = productImageById.get(line.productId) || null;
        }
      }
      const linkedResourceIds =
        getRecordKind(order) === "booking"
          ? [
              ...(Array.isArray(order.resourceIds) ? order.resourceIds : []),
              order.resourceId,
            ].filter(Boolean)
          : [];
      const storedResourceQuantities = {
        ...(order.customer?.resourceQuantities || {}),
        ...(order.resourceQuantities || {}),
      };

      const represented = new Set(
        nextCart
          .filter((item) => item._resource)
          .map((item) => item.resourceId),
      );

      for (const resourceId of linkedResourceIds) {
        if (represented.has(resourceId)) continue;

        const resource = resources.find((item) => item.id === resourceId);

        if (resource) {
          nextCart.push({
            ...cartLineFromResource(resource),
            qty: Math.max(
              1,
              Math.floor(Number(storedResourceQuantities[resourceId] || 1)),
            ),
          });
          represented.add(resourceId);
        }
      }

      // A recall replaces the whole ticket: discard queued writes from the
      // bill that was on screen, and treat the recalled record as clean.
      saveGeneration.current += 1;
      cartRef.current = nextCart;
      draftRef.current = order;

      setCart(nextCart);
      markSavedCartSnapshot(cartSnapshot(nextCart));
      setDraft(order);
      setMobilePane("cart");
      const savedMode =
        order.mode ||
        (getRecordKind(order) === "booking" ? "booking" : "dine-in");
      setMode(savedMode);
      setManualDiscount(Number(order.manualDiscount || 0));
      setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
      setSplitPayments([]);
      setTender("");
      setPaymentMode("cash");
      // The recalled order's own optional details read back into the
      // register, so they can be edited and saved again unchanged.
      const savedAddress = order.customer?.address || "";
      const savedSchedule = toLocalInput(order.scheduledAt);
      const savedNotes = order.notes || "";
      setPosAddress(savedAddress);
      setPosSchedule(savedSchedule);
      setPosNotes(savedNotes);
      setStatusNote(order.trackingNote || "");
      setPendingStatus(String(order.status || ""));

      const nextCustomer = order.customer
        ? {
            id: order.customerId || null,
            ...order.customer,
          }
        : null;

      markSavedEditSnapshot(
        orderEditSnapshot({
          mode: savedMode,
          customer: nextCustomer,
          posAddress: savedAddress,
          posSchedule: savedSchedule,
          posNotes: savedNotes,
          manualDiscount: Number(order.manualDiscount || 0),
          taxRate: Number(order.taxRate ?? DEFAULT_TAX_RATE),
        }),
      );

      if (nextCustomer) {
        selectCustomer(nextCustomer);
      } else {
        setCustomer(null);
        setMembership(null);
      }

      if (order?.id) {
        const params = new URLSearchParams(searchParams.toString());

        params.delete("id");
        params.delete("newOrder");
        params.set("view", "pos");
        params.set("orderId", order.id);

        router.replace(`/business/orders?${params.toString()}`, {
          scroll: false,
        });
      }

      return true;
    },
    [
      products,
      resources,
      selectCustomer,
      router,
      searchParams,
      markSavedCartSnapshot,
      markSavedEditSnapshot,
    ],
  );

  /*
   * Recall always confirms: the operator is opening a specific held record,
   * which may be an order, booking or appointment. Name that type in the copy
   * so the switch from the currently opened item is unambiguous.
   */
  const recallOrder = useCallback(
    (order) => {
      if (charging) return false;

      const typeLabel = recordKindLabel(order?.mode).toLowerCase();
      const description = cart.length
        ? `The current POS will be set aside and this held ${typeLabel} will be opened in the register.`
        : hasUnsavedChanges
          ? `Your unsaved changes will be discarded and this held ${typeLabel} will be opened in the register.`
          : `This held ${typeLabel} will be opened in the register.`;

      setConfirmAction({
        title: `Open this held ${typeLabel} instead of the current POS?`,
        description,
        confirmLabel: "Open item",
        onConfirm: () => {
          setConfirmAction(null);
          setHeldOpen(false);
          applyRecall(order);
        },
      });

      return true;
    },
    [applyRecall, cart.length, charging, hasUnsavedChanges],
  );

  const performDiscard = useCallback(
    async (order) => {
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

  const discardHeld = useCallback(
    (order) => {
      if (charging) return;

      setConfirmAction({
        title: "Cancel this held order?",
        description: `${order?.token || "This held order"} will be marked cancelled.`,
        confirmLabel: "Cancel order",
        onConfirm: () => {
          setConfirmAction(null);
          setHeldOpen(false);
          performDiscard(order);
        },
      });
    },
    [charging, performDiscard],
  );

  /*
   * The status dialog saves itself. Its button writes only status and the
   * tracking note - other staged bill edits stay dirty - then refreshes the
   * draft so the header badge changes without another Save click. It joins
   * the same write queue as Save so the two cannot land out of order.
   */
  const saveStatusDialog = useCallback(async () => {
    const latest = draftRef.current;

    if (!latest?.id) {
      setStatusOpen(false);
      setConfirmAction(null);
      return;
    }

    const unlockedCompleted =
      String(latest.status || "")
        .trim()
        .toLowerCase() === "completed" && completedEditUnlocked;

    if (!canEditRecord(latest) && !unlockedCompleted) {
      toast.error("This order is locked. Unlock it to make changes.");
      return;
    }

    const nextStatus = String(
      canonicalStatusKey(pendingStatus) || pendingStatus || "",
    ).trim();
    const nextNote = String(statusNoteRef.current || "").trim();
    const currentStatus = String(
      canonicalStatusKey(latest.status) || latest.status || "",
    ).trim();

    const changes = {};

    if (nextStatus && nextStatus !== currentStatus) {
      changes.status = nextStatus;
    }
    if (nextNote !== String(latest.trackingNote || "").trim()) {
      changes.trackingNote = nextNote;
    }

    if (Object.keys(changes).length === 0) {
      setStatusOpen(false);
      setConfirmAction(null);
      return;
    }

    setStatusSaving(true);

    const saveTask = orderSaveQueue.current
      .catch(() => {})
      .then(async () => {
        const result = await updateOrder(latest.id, changes);
        const order = result.order || result;

        if (!order?.id) throw new Error("Status could not be saved");

        draftRef.current = order;
        setDraft(order);
        setStatusNote(order.trackingNote || "");
        setPendingStatus(String(order.status || ""));
        setStatusOpen(false);
        setConfirmAction(null);
        scheduleHeldReload();

        return order;
      });

    orderSaveQueue.current = saveTask;

    try {
      await saveTask;
      toast.success("Status updated");
    } catch (error) {
      toast.error(error?.message || "Could not update status");
    } finally {
      setStatusSaving(false);
    }
  }, [completedEditUnlocked, pendingStatus, scheduleHeldReload]);

  /*
   * Save commits the rest of the staged bill: cart lines, customer, address,
   * slot and order notes. Status and the tracking note have their own save
   * button in the status dialog, though a still-pending edit can ride along
   * here. Both writes share this queue, and only snapshots actually written
   * are marked clean - edits typed during the request stay dirty.
   */
  const handleResetUnsaved = useCallback(() => {
    if (!hasUnsavedChanges || saving || charging || busy) return;

    setConfirmAction({
      title: "Discard unsaved changes?",
      description: "This will reset the order to the last saved state.",
      confirmLabel: "Discard changes",
      onConfirm: () => {
        setConfirmAction(null);
        saveGeneration.current += 1;

        const order = draftRef.current;

        if (order?.id) {
          const items = Array.isArray(order.items) ? order.items : [];
          const nextCart = items.map(cartLineFromOrderItem);
          const productImageById = new Map(
            (products || []).map((product) => [
              product.id,
              firstImageUrl(product?.images),
            ]),
          );

          for (const line of nextCart) {
            if (!line.image && line.productId) {
              line.image = productImageById.get(line.productId) || null;
            }
          }

          const linkedResourceIds =
            getRecordKind(order) === "booking"
              ? [
                  ...(Array.isArray(order.resourceIds) ? order.resourceIds : []),
                  order.resourceId,
                ].filter(Boolean)
              : [];
          const storedResourceQuantities = {
            ...(order.customer?.resourceQuantities || {}),
            ...(order.resourceQuantities || {}),
          };
          const represented = new Set(
            nextCart
              .filter((item) => item._resource)
              .map((item) => item.resourceId),
          );

          for (const resourceId of linkedResourceIds) {
            if (represented.has(resourceId)) continue;

            const resource = resources.find((item) => item.id === resourceId);
            if (resource) {
              nextCart.push({
                ...cartLineFromResource(resource),
                qty: Math.max(
                  1,
                  Math.floor(Number(storedResourceQuantities[resourceId] || 1)),
                ),
              });
              represented.add(resourceId);
            }
          }

          const savedMode =
            order.mode ||
            (getRecordKind(order) === "booking" ? "booking" : "dine-in");
          const savedAddress = order.customer?.address || "";
          const savedSchedule = toLocalInput(order.scheduledAt);
          const savedNotes = order.notes || "";
          const nextCustomer = order.customer
            ? { id: order.customerId || null, ...order.customer }
            : null;

          cartRef.current = nextCart;
          setCart(nextCart);
          setMode(savedMode);
          setManualDiscount(Number(order.manualDiscount || 0));
          setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
          setSplitPayments([]);
          setTender("");
          setPaymentMode("cash");
          setPosAddress(savedAddress);
          setPosSchedule(savedSchedule);
          setPosNotes(savedNotes);
          setStatusNote(order.trackingNote || "");
          setPendingStatus(String(order.status || ""));

          markSavedCartSnapshot(cartSnapshot(nextCart));
          markSavedEditSnapshot(
            orderEditSnapshot({
              mode: savedMode,
              customer: nextCustomer,
              posAddress: savedAddress,
              posSchedule: savedSchedule,
              posNotes: savedNotes,
              manualDiscount: Number(order.manualDiscount || 0),
              taxRate: Number(order.taxRate ?? DEFAULT_TAX_RATE),
            }),
          );

          if (nextCustomer) {
            selectCustomer(nextCustomer);
          } else {
            customerRequest.current += 1;
            setCustomer(null);
            setMembership(null);
            setWalletInfo(null);
          }

          toast.success("Unsaved changes discarded");
          return;
        }

        cartRef.current = [];
        setCart([]);
        setManualDiscount(0);
        setTaxRate(DEFAULT_TAX_RATE);
        setSplitPayments([]);
        setTender("");
        setPaymentMode("cash");
        setPosAddress("");
        setPosSchedule("");
        setPosNotes("");
        setStatusNote("");
        setPendingStatus("");
        customerRequest.current += 1;
        setCustomer(null);
        setMembership(null);
        setWalletInfo(null);
        markSavedCartSnapshot(cartSnapshot([]));
        markSavedEditSnapshot(
          orderEditSnapshot({
            mode,
            customer: null,
            posAddress: "",
            posSchedule: "",
            posNotes: "",
            manualDiscount: 0,
            taxRate: DEFAULT_TAX_RATE,
          }),
        );
        toast.success("Unsaved changes cleared");
      },
    });
  }, [
    busy,
    charging,
    hasUnsavedChanges,
    markSavedCartSnapshot,
    markSavedEditSnapshot,
    mode,
    products,
    resources,
    saving,
    selectCustomer,
  ]);

  const handleSave = useCallback(async () => {
    if (saving || charging || busy || !hasUnsavedChanges) return;

    const unlockedCompleted =
      String(draftRef.current?.status || "")
        .trim()
        .toLowerCase() === "completed" && completedEditUnlocked;

    if (
      draftRef.current &&
      !canEditRecord(draftRef.current) &&
      !unlockedCompleted
    ) {
      toast.error("This order is locked. Unlock it to make changes.");
      return;
    }

    if (!draftRef.current?.id && !(cartRef.current || []).length) {
      toast.error("Add an item before saving this order");
      return;
    }

    setSaving(true);
    const generation = saveGeneration.current;
    const note = String(statusNoteRef.current || "").trim();
    const writtenSnapshot = orderEditSnapshot(editFieldsRef.current);
    const writtenCartSnapshot = cartSnapshot(cartRef.current);

    const saveTask = orderSaveQueue.current
      .catch(() => {})
      .then(async () => {
        if (generation !== saveGeneration.current) {
          throw new Error("This bill changed. Review it and save again.");
        }

        const latestCart = cartRef.current || [];
        const latestOrder = draftRef.current;

        if (latestOrder && !canEditRecord(latestOrder) && !unlockedCompleted) {
          throw new Error("This order is locked. Unlock it to make changes.");
        }
        if (!latestOrder?.id && !latestCart.length) {
          throw new Error("Add an item before saving this order");
        }

        const payload = buildPayload(latestCart);

        if (note !== String(latestOrder?.trackingNote || "").trim()) {
          payload.trackingNote = note;
        }
        if (
          String(canonicalStatusKey(pendingStatus) || pendingStatus || "") !==
          String(
            canonicalStatusKey(latestOrder?.status) ||
              latestOrder?.status ||
              "",
          )
        ) {
          payload.status = pendingStatus;
        }

        const result = latestOrder?.id
          ? await updateOrder(latestOrder.id, payload)
          : await createOrder({
              ...payload,
              status: "pending",
              tokenize: true,
            });
        const order = result.order || result;

        if (!order?.id) throw new Error("Order could not be saved");
        if (generation !== saveGeneration.current) return false;

        draftRef.current = order;
        setDraft(order);
        setAssignedStaffId(order.assignedStaffId || "");

        if (String(statusNoteRef.current || "").trim() === note) {
          setStatusNote(order.trackingNote || "");
        }
        setPendingStatus(String(order.status || ""));
        markSavedEditSnapshot(writtenSnapshot);
        markSavedCartSnapshot(writtenCartSnapshot);
        scheduleHeldReload();

        return true;
      });

    orderSaveQueue.current = saveTask;

    try {
      const saved = await saveTask;
      if (saved) toast.success("Order saved");
    } catch (error) {
      toast.error(error?.message || "Could not save order");
    } finally {
      setSaving(false);
    }
  }, [
    saving,
    charging,
    busy,
    hasUnsavedChanges,
    completedEditUnlocked,
    pendingStatus,
    buildPayload,
    markSavedCartSnapshot,
    markSavedEditSnapshot,
    scheduleHeldReload,
  ]);

  /*
   * Assignment can be chosen before the first save (it rides along with the
   * create payload) or changed on an existing live record. Settled records
   * are read-only for the same reason the API refuses the write.
   */
  const handleAssignStaff = useCallback(
    async (value) => {
      if (!canAssignStaff || assignmentSaving || assignmentLocked) return;
      const latest = draftRef.current;
      if (
        latest &&
        !canEditRecord(latest) &&
        !(isCompletedDraft && completedEditUnlocked)
      )
        return;

      const nextStaffId = value === "__unassigned" ? "" : value;
      const previousStaffId = assignedStaffId;

      setAssignedStaffId(nextStaffId);

      if (!draft?.id) return;

      setAssignmentSaving(true);

      try {
        const result = await updateOrder(draft.id, {
          assignedStaffId: nextStaffId || null,
        });
        const order = result.order || result;

        setDraft(order);
        setAssignedStaffId(order.assignedStaffId || "");
        toast.success("Staff assignment updated");
      } catch (error) {
        setAssignedStaffId(previousStaffId);
        toast.error(error.message);
      } finally {
        setAssignmentSaving(false);
      }
    },
    [
      canAssignStaff,
      assignmentSaving,
      assignmentLocked,
      assignedStaffId,
      draft?.id,
    ],
  );

  const staffNameById = (staffId) => {
    if (!staffId) return null;

    const member = staffList.find((candidate) => candidate.id === staffId);

    if (member) return member.name;

    /*
     * The owner is a legitimate default assignee but is not part of the
     * staff roster the endpoint returns. Keep the label instead of showing
     * "Unassigned" over a record that holds an assignee.
     */
    if (user?.id === staffId) return user?.name || "Owner";

    return null;
  };

  const assignedStaffName = staffNameById(assignedStaffId);

  const scanBarcode = useCallback(
    (code) => {
      const product = products.find((item) => productMatchesCode(item, code));

      if (!product) {
        toast.error("No product matches that code");
        return;
      }

      addProduct(product);
      toast.success(`${product.name} added`);
    },
    [products, addProduct],
  );

  const performNewOrder = useCallback(
    (nextMode = saleMode) => {
      clearCart(nextMode);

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
          {
            scroll: false,
          },
        );
      }
    },
    [clearCart, loadOrderId, router, saleMode, searchParams],
  );

  const startNewPos = useCallback(
    (nextMode) => {
      setNewPosChoiceOpen(false);
      performNewOrder(nextMode);
      setCustomerOpen(true);
    },
    [performNewOrder],
  );

  const beginNewPos = useCallback(() => {
    if (showNewPosChoice) {
      setNewPosChoiceOpen(true);
      return;
    }

    startNewPos(canOpenBooking ? bookingMode : saleMode);
  }, [bookingMode, canOpenBooking, saleMode, showNewPosChoice, startNewPos]);

  const handleNewOrder = useCallback(() => {
    if (charging) return;

    if (cart.length || hasUnsavedChanges) {
      setConfirmAction({
        title: "Leave without saving?",
        description:
          "Any items or order details not already saved will be lost.",
        confirmLabel: "Leave without saving",
        onConfirm: () => {
          setConfirmAction(null);
          beginNewPos();
        },
      });

      return;
    }

    beginNewPos();
  }, [beginNewPos, cart.length, charging, hasUnsavedChanges]);

  /*
   * Arriving via the header's "New POS" link: wait for bootstrap so the
   * tenant's POS capabilities and bookings entitlement are known before
   * choosing the initial dialog.
   * Removing the query prevents a refresh from reopening either dialog.
   */
  const freshEntry = searchParams.get("newOrder") === "1";
  const freshEntryHandled = useRef(false);

  useEffect(() => {
    if (!freshEntry) {
      freshEntryHandled.current = false;
      return;
    }

    if (freshEntryHandled.current || loadOrderId || loading) return;
    freshEntryHandled.current = true;
    beginNewPos();

    const params = new URLSearchParams(searchParams.toString());
    params.delete("newOrder");

    const query = params.toString();

    router.replace(query ? `/business/orders?${query}` : "/business/orders", {
      scroll: false,
    });
  }, [beginNewPos, freshEntry, loadOrderId, loading, router, searchParams]);

  const handleClearCart = useCallback(() => {
    if (charging) return;

    if (!cart.length && !hasUnsavedChanges) {
      clearCart();
      return;
    }

    setConfirmAction({
      title: "Clear this bill?",
      description: cart.length
        ? "Every item on this bill will be removed. This cannot be undone."
        : "Your unsaved changes to this order will be lost.",
      confirmLabel: "Clear bill",
      onConfirm: () => {
        setConfirmAction(null);
        clearCart();
      },
    });
  }, [cart.length, charging, clearCart, hasUnsavedChanges]);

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

  /*
   * The shared business header carries Held / fullscreen for the register.
   * Publish the live callbacks while this workspace is mounted and clear them
   * on the way out, so the controls never linger on unrelated pages.
   */
  useEffect(() => {
    if (readOnlyOrderView) {
      window.__forkkitPosActions = null;
      window.dispatchEvent(
        new CustomEvent("forkkit:pos-actions", { detail: null }),
      );
      return;
    }

    const actions = {
      heldCount: visibleHeldOrders.length,
      fullscreen,
      onNewOrder: handleNewOrder,
      onHeldOrders: () => setHeldOpen(true),
      onToggleFullscreen: toggleFullscreen,
    };

    window.__forkkitPosActions = actions;
    window.dispatchEvent(
      new CustomEvent("forkkit:pos-actions", { detail: actions }),
    );

    return () => {
      if (window.__forkkitPosActions === actions) {
        window.__forkkitPosActions = null;
      }

      window.dispatchEvent(
        new CustomEvent("forkkit:pos-actions", { detail: null }),
      );
    };
  }, [
    fullscreen,
    visibleHeldOrders.length,
    handleNewOrder,
    toggleFullscreen,
    readOnlyOrderView,
  ]);

  const exitNow = useCallback(() => {
    const returnResourceId = searchParams.get("resource");
    const explicitReturnTo = safeInvoiceReturnTo(searchParams.get("returnTo"));

    if (explicitReturnTo) {
      if (window.history.length > 1) router.back();
      else router.push(explicitReturnTo);
      return;
    }

    if (returnResourceId) {
      const params = new URLSearchParams(searchParams.toString());

      params.delete("view");
      params.delete("orderId");
      params.delete("newOrder");
      params.set("type", "resource");
      params.set("resource", returnResourceId);

      router.push(`/business/orders?${params.toString()}`, { scroll: false });
      return;
    }

    if (window.history.length > 1) router.back();
    else router.push("/business/orders");
  }, [router, searchParams]);

  const exit = useCallback(() => {
    if (!hasUnsavedChanges) {
      exitNow();
      return;
    }

    setConfirmAction({
      title: "Leave without saving?",
      description:
        "Your customer, address, schedule, order notes or status note changes have not been saved yet.",
      confirmLabel: "Leave without saving",
      onConfirm: () => {
        setConfirmAction(null);
        exitNow();
      },
    });
  }, [exitNow, hasUnsavedChanges]);

  /*
   * Closing the status dialog without using its Save button must not silently
   * throw away an edited status or note. The button commits both directly;
   * this path is the explicit discard.
   */
  const requestStatusClose = useCallback(() => {
    const discard = () => {
      setStatusOpen(false);
      setStatusNote(String(draftRef.current?.trackingNote || ""));
      setPendingStatus(String(draftRef.current?.status || ""));
      setConfirmAction(null);
    };

    if (statusDirty || statusNoteDirty) {
      setConfirmAction({
        title: "Discard these changes?",
        description:
          "The status or note you entered has not been saved to this order.",
        confirmLabel: "Discard changes",
        onConfirm: discard,
      });
      return;
    }

    discard();
  }, [statusDirty, statusNoteDirty]);

  const handlePrintPaymentSlip = useCallback(async () => {
    if (!success || printing) return;
    setPrinting(true);

    try {
      const result = await printPaymentSlip(success, tenant);

      if (result.direct) setPrinterReady(true);

      toast.success(
        result.direct
          ? `Payment slip printed on ${result.name}`
          : "Payment slip sent to the print dialog",
      );
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPrinting(false);
    }
  }, [success, printing, tenant]);

  const successHasUpi = useMemo(() => {
    const type = String(success?.paymentType || "").toLowerCase();

    if (type.includes("upi")) return true;

    return (success?.payments || []).some((payment) =>
      String(payment?.method || "")
        .toLowerCase()
        .includes("upi"),
    );
  }, [success]);

  const handleProofUploaded = useCallback((url, settled = {}) => {
    const patch = { paymentScreenshot: url };

    if (settled.paymentType) patch.paymentType = settled.paymentType;

    if (settled.paymentStatus) patch.paymentStatus = settled.paymentStatus;

    if (settled.paymentSource) patch.paymentSource = settled.paymentSource;

    if (typeof settled.paymentAmount === "number") {
      patch.paymentAmount = settled.paymentAmount;
    }

    if (Array.isArray(settled.payments)) patch.payments = settled.payments;

    if (settled.orderStatus) patch.status = settled.orderStatus;

    const apply = (prev) => (prev?.id ? { ...prev, ...patch } : prev);

    setDraft(apply);
    setSuccess(apply);
    setLastPaidBill(apply);
  }, []);

  useEffect(() => {
    const handler = (event) => {
      if (charging || readOnlyOrderView) return;

      if (event.key === "F1") {
        event.preventDefault();
        document.querySelector('input[placeholder^="Search dishes"]')?.focus();
        return;
      }

      if (event.key === "F2") {
        event.preventDefault();
        setBarcodeOpen(true);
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
  }, [
    charging,
    handleKot,
    handlePrintBill,
    handleHold,
    handleCharge,
    readOnlyOrderView,
  ]);

  const canUsePos = hasFullPosAccess || canViewLinkedOrder;

  if (loading) {
    return (
      <div className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-muted sm:-m-6">
        <div className="text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
          <p className="mt-2 text-xs font-medium text-muted-foreground">
            Opening the register...
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-muted p-6 sm:-m-6">
        <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-none">
          <p className="text-sm font-bold text-foreground">
            Register could not open
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{loadError}</p>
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
      <div className="-m-4 flex min-h-[calc(100vh-1px)] items-center justify-center bg-muted p-6 sm:-m-6">
        <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-none">
          <p className="text-sm font-bold text-foreground">
            POS access required
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Ask an owner or manager for permission to use orders and products.
          </p>
          <Button
            className="mt-4"
            type="button"
            variant="secondary"
            onClick={exit}
          >
            Back to orders
          </Button>
        </div>
      </div>
    );
  }

  /*
   * The change dialog's options come from the same workflow as the stepper:
   * every enabled step in Settings order, plus the terminal states. The mode
   * only chooses the workflow (orders vs bookings/appointments); it does not
   * restrict individual steps - an owner can still move a pickup record into
   * an order step left visible in Settings, or a booking into any booking
   * step. Hide unused steps in Settings instead.
   *
   * If the record still carries a step that was hidden later, it is added as
   * a disabled current value so the Select never renders blank.
   */
  const statusOptions = withCurrentStatusOption(
    statusOptionsForKind(statusConfig, statusKind) || [],
    statusConfig,
    statusKind,
    draft?.status,
  );
  const currentStatusValue = canonicalStatusKey(draft?.status);
  const cartItemCount = cart.reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );
  const showMobileBillBar =
    !readOnlyOrderView &&
    showCatalog &&
    mobilePane === "products" &&
    (showMobilePaidStrip || cartItemCount > 0);

  /*
   * iOS Safari sizes 100vh from the *large* viewport (toolbar hidden), while
   * the business layout's <main> uses min-h-[calc(100vh-3.5rem)]. Sizing the
   * register itself with 100dvh left the toolbar-height difference as blank,
   * scrollable space underneath it: the POS box was short, but <main> still
   * reserved the full 100vh. Keep the box at the 100vh height <main> expects
   * so no gap is left behind, and absorb the toolbar-sized difference as
   * bottom padding behind Safari's toolbar. The flex content box therefore
   * stays exactly 100dvh - 3.5rem tall: the nav/bill bar still sits directly
   * above the toolbar while it is visible, and the padding collapses to 0 as
   * soon as Safari hides the toolbar on scroll. Android/desktop (where
   * 100dvh === 100vh) see no change at all.
   */
  const clearDisabled =
    charging ||
    busy ||
    !cart.length ||
    readOnlyOrderView ||
    showingPaidBill ||
    (isCompletedDraft && !completedEditUnlocked);
  /*
   * Payment alone never locks the register. The record is read-only only when
   * it actually reached a terminal status (or when the mobile paid-bill view
   * is deliberately showing a snapshot). A paid-but-open order can still be
   * edited; the charge guard below still prevents collecting money twice.
   */
  const registerEditLocked =
    readOnlyOrderView ||
    showingPaidBill ||
    (isCompletedDraft && !completedEditUnlocked);
  const quickActionsDisabled = busy || charging || registerEditLocked;
  const headerQuickActions =
    cart.length > 0 && !registerEditLocked && !isCancelledDraft ? (
      <div className="flex shrink-0 items-center gap-1">
        {posConfig?.showKot !== false && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold disabled:opacity-50"
            onClick={handleKot}
            disabled={quickActionsDisabled}
            title="Send to kitchen (F7)"
          >
            <ReceiptText className="h-3.5 w-3.5 shrink-0" />
            <span>KOT</span>
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold disabled:opacity-50"
          onClick={handlePrintBill}
          disabled={quickActionsDisabled}
          title="Print bill / invoice (F8)"
        >
          <Printer className="h-3.5 w-3.5 shrink-0" />
          <span>Bill</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 gap-1 rounded-lg px-1.5 text-[10px] font-semibold disabled:opacity-50"
          onClick={handleHold}
          disabled={quickActionsDisabled}
          title="Hold order (F9)"
        >
          <StickyNote className="h-3.5 w-3.5 shrink-0" />
          <span>Hold</span>
        </Button>
      </div>
    ) : null;

  /*
   * On phones the header stays in flow (sticky) and the bill bar is fixed at
   * the bottom. Reserve only the bill bar's height; giving the header its own
   * top padding pushed the catalog/cart underneath it and hid content.
   */
  return (
    <div
      className={`-m-4 flex h-[calc(100vh-3.5rem)] flex-col overflow-y-auto bg-muted sm:-m-6 lg:overflow-hidden lg:pb-0 ${
        showMobileBillBar
          ? "pb-[calc(4.5rem+env(safe-area-inset-bottom))]"
          : "pb-[env(safe-area-inset-bottom)]"
      }`}
    >
      {charging && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-foreground/40 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-xl bg-card px-4 py-3 text-xs font-semibold text-muted-foreground shadow-none">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Processing payment...
          </div>
        </div>
      )}

      <PosHeader
        orderId={draft?.id || loadOrderId}
        status={draft?.status}
        statusMode={draft?.mode || mode}
        statusConfig={statusConfig}
        onStatusClick={
          readOnlyOrderView ? undefined : () => setStatusOpen(true)
        }
        statusDisabled={readOnlyOrderView}
        staffControl={
          teamsEnabled || assignedStaffId ? (
            <div className="flex items-center gap-1.5">
              {assignmentSaving && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              )}

              {canAssignStaff && !readOnlyOrderView ? (
                <Select
                  value={assignedStaffId || "__unassigned"}
                  onValueChange={handleAssignStaff}
                  disabled={assignmentSaving || assignmentLocked}
                >
                  <SelectTrigger
                    className="h-8 w-auto max-w-[104px] justify-start gap-1 rounded-lg px-2 pr-1.5 text-[10px] sm:h-9 sm:max-w-[160px] sm:rounded-xl sm:px-2.5 sm:pr-2 sm:text-xs [&>span]:truncate [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0"
                    title={
                      assignmentLocked
                        ? "Assignment is locked on a completed or cancelled order"
                        : "Assign staff"
                    }
                  >
                    <SelectValue placeholder="Assign staff" />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="__unassigned">Unassigned</SelectItem>

                    {staffList.map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.name}
                      </SelectItem>
                    ))}

                    {assignedStaffId &&
                      !staffList.some(
                        (member) => member.id === assignedStaffId,
                      ) && (
                        <SelectItem value={assignedStaffId}>
                          {assignedStaffName || "Owner"}
                        </SelectItem>
                      )}
                  </SelectContent>
                </Select>
              ) : (
                <div
                  className="inline-flex max-w-[104px] items-center rounded-lg border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground sm:max-w-[160px] sm:rounded-xl sm:px-2.5 sm:py-1.5 sm:text-xs"
                  title="Assigned staff"
                >
                  <span className="truncate">
                    {assignedStaffId
                      ? assignedStaffId === user?.id
                        ? "You"
                        : assignedStaffName || "Assigned"
                      : isStaffUser && !draft
                        ? "You"
                        : "Unassigned"}
                  </span>
                </div>
              )}
            </div>
          ) : null
        }
        saving={saving}
        hasUnsavedChanges={hasUnsavedChanges}
        saveDisabled={saveBlocked}
        saveDisabledTitle={
          assignmentLocked
            ? "This order is locked"
            : "Add an item before saving"
        }
        quickActions={headerQuickActions}
        onSave={handleSave}
        onResetUnsaved={handleResetUnsaved}
        onClear={readOnlyOrderView ? null : handleClearCart}
        clearDisabled={clearDisabled}
        activityEnabled={Boolean(draft?.id)}
        invoiceAvailable={
          !readOnlyOrderView &&
          !draft &&
          cart.length === 0 &&
          Boolean(success?.invoiceId)
        }
        onOpenInvoice={readOnlyOrderView ? null : handleOpenInvoice}
        onExit={exit}
        onActivity={() => setActivityOpen(true)}
      />

      {readOnlyOrderView && (
        <div className="border-b border-border bg-card px-3 py-2 text-center text-xs text-muted-foreground">
          Viewing this assigned order. Orders &amp; Appointments edit access is
          required to make changes.
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {showCatalog && (
          <div
            className={`${mobilePane === "products" ? "flex" : "hidden"} min-h-0 flex-1 flex-col lg:flex lg:flex-1`}
          >
            <PosCatalog
              products={products}
              categories={categories}
              resources={resources}
              resourceAvailability={resourceAvailability}
              search={search}
              onSearchChange={setSearch}
              bookingRecord={bookingRecord}
              cartQuantities={cartQuantities}
              onProductQtyChange={changeProductQty}
              onAddProduct={addProduct}
              onAddResource={addResource}
              onResourceQtyChange={changeResourceQty}
              onOpenBarcode={() => setBarcodeOpen(true)}
              onOpenScanner={() => setBarcodeOpen(true)}
              posConfig={posConfig}
              blinkAdd={!draft && !cart.length}
            />
          </div>
        )}

        <div
          className={`${readOnlyOrderView || !showCatalog || mobilePane === "cart" ? "flex" : "hidden"} min-h-0 flex-1 flex-col overflow-hidden rounded-t-2xl bg-card shadow-none lg:flex lg:flex-none lg:rounded-none lg:shadow-none ${readOnlyOrderView || !showCatalog ? "w-full" : ""}`}
        >
          <PosCart
            tenant={tenant}
            cart={showingPaidBill && paidCart.length ? paidCart : cart}
            customer={
              showingPaidBill && !draft ? paidBill?.customer || null : customer
            }
            membership={membership}
            walletInfo={walletInfo}
            membershipFeatureEnabled={modules.includes("membership")}
            walletFeatureEnabled={modules.includes("customerWallet")}
            applyMembership={membershipTender}
            pricing={showingPaidBill && paidCart.length ? paidPricing : pricing}
            mode={mode}
            onModeChange={handleModeChange}
            supportsDelivery={
              posConfig?.modes?.includes("delivery") || deliveryAvailable
            }
            bookingRecord={bookingRecord}
            taxRate={taxRate}
            onTaxRateChange={setTaxRate}
            onQtyChange={changeQty}
            onRemove={(id) => changeQty(id, 0)}
            onNotes={changeNotes}
            onSaveNotes={saveItemNote}
            onPickCustomer={() => setCustomerOpen(true)}
            onClearCustomer={clearCustomer}
            onToggleMembership={() => {
              setSplitPayments([]);
              setPaymentMode(membershipTender ? "cash" : "membership");
            }}
            onOpenDiscount={() => setDiscountOpen(true)}
            onOpenProducts={
              showCatalog ? () => setMobilePane("products") : null
            }
            posConfig={posConfig}
            paymentMode={paymentMode}
            onPaymentModeChange={setPaymentMode}
            tender={tender}
            onTenderChange={setTender}
            splitPayments={splitPayments}
            onOpenSplit={handleOpenSplit}
            onClearSplit={() => setSplitPayments([])}
            onCharge={handleCharge}
            onOpenInvoice={readOnlyOrderView ? null : handleOpenInvoice}
            onSendInvoice={readOnlyOrderView ? null : handleSendInvoice}
            busy={busy}
            charging={charging}
            alreadyPaid={showingPaidBill || alreadyPaid}
            topUpDue={showingPaidBill ? 0 : topUpDue}
            collectedAmount={showingPaidBill ? 0 : paidAmount}
            linePayments={showingPaidBill ? null : linePayments}
            chargedMode={chargedMode}
            paymentType={
              draft?.paymentType ||
              paidBill?.paymentType ||
              success?.paymentType ||
              ""
            }
            orderId={draft?.id || paidBill?.id || null}
            paymentScreenshot={
              draft?.paymentScreenshot || paidBill?.paymentScreenshot || ""
            }
            onProofUploaded={readOnlyOrderView ? null : handleProofUploaded}
            draftStatus={draft?.status || ""}
            paymentStateKey={draftPaymentStateKey}
            posAddress={posAddress}
            posSchedule={posSchedule}
            posNotes={posNotes}
            editLocked={registerEditLocked}
            readOnly={readOnlyOrderView}
            canUnlockEdit={
              !readOnlyOrderView && isCompletedDraft && !completedEditUnlocked
            }
            onUnlockEdit={() => setCompletedEditUnlocked(true)}
          />
        </div>
      </div>

      <footer className="hidden flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-card px-3 py-1.5 text-[9px] text-muted-foreground sm:px-4 lg:flex">
        <span className="inline-flex items-center gap-1">
          <Printer className="h-3 w-3" />
          {printerReady ? "Thermal printer available" : "Browser print"}
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          <Wifi className="h-3 w-3" />
          Register synced
        </span>
        {quoteLoading && (
          <span className="inline-flex items-center gap-1 text-primary">
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
            Recalculating
          </span>
        )}
        <span className="ml-auto hidden items-center gap-1 md:inline-flex">
          <MonitorSmartphone className="h-3 w-3" />
          F1 Search · F2 Barcode · F7 KOT · F8 Bill · F9 Hold
        </span>
        <span className="hidden font-semibold text-muted-foreground lg:inline">
          Ctrl+Enter to charge
        </span>
      </footer>

      {showMobileBillBar &&
        (showMobilePaidStrip ? (
          /*
           * Keep both paid-bill actions together in the menu layout: "Bill"
           * reopens the payment layout (slip, invoice, WhatsApp) and "View
           * bill" shows the read-only itemized bill. Neither needs the live
           * cart, which is cleared when payment is collected.
           */
          <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-success/20 bg-success-surface px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-none lg:hidden">
            <span className="min-w-0">
              <span className="block text-[9px] font-bold uppercase tracking-widest text-success">
                Payment charged
              </span>
              <span className="block truncate text-xs font-bold text-foreground">
                {inr(paidBill?.total ?? pricing.total)}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                title="Open payment details"
                onClick={() => {
                  if (!paidBill) return;

                  setSuccess({
                    ...paidBill,
                    tenantSlug: paidBill?.tenantSlug || tenant?.slug || null,
                  });
                  setSuccessOpen(true);
                }}
                className="flex items-center gap-1 rounded-xl border border-primary/20 bg-primary/10 px-2.5 py-2 text-[11px] font-bold text-primary hover:bg-primary/15"
              >
                <ReceiptText className="h-3.5 w-3.5" />
                Bill
              </button>
              <button
                type="button"
                title="View itemized bill"
                onClick={() => setMobilePane("cart")}
                className="flex items-center gap-1 rounded-xl bg-primary px-2.5 py-2 text-[11px] font-bold text-primary-foreground shadow-sm hover:opacity-90"
              >
                View bill
                <ReceiptText className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : cartItemCount > 0 ? (
          <button
            type="button"
            onClick={() => setMobilePane("cart")}
            className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between border-t border-primary/10 bg-primary/5/80 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 text-left shadow-none backdrop-blur lg:hidden"
          >
            <span>
              <span className="block text-[9px] font-bold uppercase tracking-widest text-primary">
                Current order
              </span>
              <span className="block text-xs font-bold text-foreground">
                {cartItemCount} items · {inr(pricing.total)}
              </span>
            </span>
            <span className="flex items-center gap-1 text-xs font-bold text-primary">
              View bill
              <ReceiptText className="h-3.5 w-3.5" />
            </span>
          </button>
        ) : null)}

      <Dialog open={newPosChoiceOpen} onOpenChange={setNewPosChoiceOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New Sale or {bookingTypeLabel}?</DialogTitle>
            <DialogDescription>
              Choose the type of POS record to open.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => startNewPos(saleMode)}
            >
              Open sale
            </Button>
            <Button type="button" onClick={() => startNewPos(bookingMode)}>
              Open {bookingTypeLabel.toLowerCase()}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CustomerPickerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        customersEnabled={modules.includes("customers")}
        onSelect={selectCustomer}
        searchCustomers={searchCustomers}
        posAddress={posAddress}
        onPosAddressChange={setPosAddress}
        posSchedule={posSchedule}
        onPosScheduleChange={setPosSchedule}
        posNotes={posNotes}
        onPosNotesChange={setPosNotes}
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

      <PosProductOptionsDialog
        product={optionProduct}
        tenant={tenant}
        onOpenChange={(open) => {
          if (!open) setOptionProduct(null);
        }}
        onConfirm={(selection) => {
          if (!optionProduct) return;

          addProduct(optionProduct, selection);
          setOptionProduct(null);
        }}
      />

      <SplitPaymentDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        total={
          !showingPaidBill && topUpActive ? topUpDue : pricing.total
        }
        initial={splitPayments}
        onSave={setSplitPayments}
      />

      <HeldOrdersDialog
        open={heldOpen}
        onOpenChange={setHeldOpen}
        orders={visibleHeldOrders}
        statusConfig={statusConfig}
        onRecall={recallOrder}
        onDiscard={discardHeld}
      />

      <OrderActivityDialog
        open={activityOpen}
        onOpenChange={setActivityOpen}
        orderId={draft?.id || null}
      />

      <PaymentSuccessDialog
        open={successOpen}
        onOpenChange={setSuccessOpen}
        order={success}
        tenantSlug={tenant?.slug}
        invoiceMessage={resolvePaymentSettings(tenant).invoiceMessage}
        printing={printing}
        onPrintSlip={handlePrintPaymentSlip}
        showUpiProof={successHasUpi || Boolean(success?.paymentScreenshot)}
        onProofUploaded={handleProofUploaded}
        statusConfig={statusConfig}
        statusMode={success?.mode || draft?.mode || mode}
      />

      <Dialog
        open={statusOpen}
        onOpenChange={(open) => {
          if (!open) {
            requestStatusClose();
            return;
          }

          /*
           * The saved note lives on the record, so opening the editor seeds
           * the textarea with it - the current note is visible (and editable)
           * right where it was written, instead of hanging in mid-air.
           */
          setStatusOpen(true);
          setStatusNote(String(draftRef.current?.trackingNote || ""));
          setPendingStatus(String(draftRef.current?.status || ""));
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Update Order Status</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {draft?.status && (
              <div className="flex justify-center py-2">
                <OrderStatusStepper
                  status={pendingStatus || draft.status}
                  mode={draft.mode || mode}
                  kind={statusKind}
                  config={statusConfig}
                  onStepClick={(value) => setPendingStatus(value)}
                />
              </div>
            )}
            {draft && (
              <>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground">
                    Change Status
                  </label>
                  <Select
                    value={pendingStatus || currentStatusValue || draft.status}
                    onValueChange={(newStatus) => setPendingStatus(newStatus)}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusOptions.map((option) => {
                        const statusKey =
                          canonicalStatusKey(option.value) || option.value;

                        return (
                          <SelectItem
                            key={option.value}
                            value={option.value}
                            disabled={option.disabled}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "h-2 w-2 rounded-full",
                                  STATUS_DOT_STYLES[statusKey] ||
                                    "bg-muted-foreground",
                                )}
                              />
                              <span>{option.label}</span>
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground">
                    Notes (optional)
                  </label>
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
          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={requestStatusClose}
            >
              {statusDirty || statusNoteDirty ? "Discard" : "Close"}
            </Button>
            <Button
              type="button"
              onClick={saveStatusDialog}
              disabled={statusSaving || saving}
            >
              {statusSaving ? (
                <>
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : statusDirty || statusNoteDirty ? (
                "Save changes"
              ) : (
                "Done"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {hasUnsavedChanges && (
        <div className="fixed bottom-3 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-warning/20 bg-card/95 px-3 py-1.5 shadow-lg backdrop-blur sm:bottom-4 sm:flex">
          <button
            type="button"
            onClick={handleResetUnsaved}
            className="whitespace-nowrap text-[10px] font-semibold text-warning-foreground underline-offset-2 hover:underline"
            title="Discard unsaved changes"
          >
            Unsaved changes
          </button>
          <Button
            type="button"
            size="sm"
            className="h-7 rounded-full px-3 text-[10px]"
            onClick={handleSave}
            disabled={saving || saveBlocked}
            title={
              saveBlocked
                ? assignmentLocked
                  ? "This order is locked"
                  : "Add an item before saving"
                : "Save all changes to this order"
            }
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-3.5 w-3.5" />
            )}
            Save order
          </Button>
        </div>
      )}

      {/*
       * Last in the tree so it opens above the status editor and the held
       * orders dialog too: it replaces window.confirm() for every destructive
       * register action, with the pending action held in confirmAction.
       */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={confirmAction?.title}
        description={confirmAction?.description}
        confirmLabel={confirmAction?.confirmLabel}
        onConfirm={confirmAction?.onConfirm}
      />
    </div>
  );
}

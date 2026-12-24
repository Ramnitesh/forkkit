"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { kindForMode, canonicalStatusKey } from "@/lib/orders/order-status-config";
import { canEditRecord } from "@/lib/orders/order-status";
import { rankMemberships } from "@/lib/growth/membership-choice";
import { orderItemsFromCart } from "@/components/pos/shared/pos-utils";
import { DEFAULT_TAX_RATE, orderEditSnapshot, cartSnapshot } from "./helpers";

/* The register's own state and what counts as an unsaved edit. */
export function useRegisterState({ posConfig, loadOrderId, heldOrders, readOnlyOrderView }) {
  const [mode, setMode] = useState(() => posConfig?.modes?.[0] || "dine-in");

  const [search, setSearch] = useState("");

  const [cart, setCart] = useState([]);

  const [customer, setCustomer] = useState(null);

  /* The customer's usable memberships, and the one picked at the counter. */
  const [memberships, setMemberships] = useState([]);
  const [membershipChoice, setMembershipChoice] = useState(null);
  /* Every caller clears: a new bill or a different customer. */
  const setMembership = useCallback(() => {
    setMemberships([]);
    setMembershipChoice(null);
  }, []);

  const [walletInfo, setWalletInfo] = useState(null);

  const [manualDiscount, setManualDiscount] = useState(0);

  const [taxRate, setTaxRate] = useState(DEFAULT_TAX_RATE);

  /*
   * Which document to issue ("" = decide from the business's GST settings) and
   * the buyer's GSTIN. Follows the open record, and starts blank on a new bill.
   */
  const [billing, setBilling] = useState({ docType: "", buyerGstin: "" });

  const [paymentMode, setPaymentMode] = useState("upi");

  const [tender, setTender] = useState("");

  const [splitPayments, setSplitPayments] = useState([]);

  const [draft, setDraft] = useState(null);

  useEffect(() => {
    setBilling({
      docType: draft?.docTypeOverride || "",
      buyerGstin: draft?.buyerGstin || "",
    });
  }, [draft?.id]);

  /*
   * A record runs the workflow its own mode belongs to: pickup/delivery/
   * dine-in use "orders", while bookings, appointments and reservations use
   * "bookings". Both are configured in Settings, so the status stepper and
   * its change dialog read the same tenant labels/steps the Orders screen
   * does - the title stays "Update Order Status" either way.
   */
  const statusKind = kindForMode(draft?.mode || mode);

  /* The pick, else the one on the open record, else the best for this cart. */
  const membership = useMemo(() => {
    const wanted = membershipChoice || draft?.membershipId;

    return (
      memberships.find((item) => item.id === wanted) ||
      rankMemberships(memberships, orderItemsFromCart(cart))[0]?.membership ||
      null
    );
  }, [memberships, membershipChoice, draft?.membershipId, cart]);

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

  /* A completed bill that is still locked cannot be edited, so leaving it never loses anything. */
  const hasUnsavedChanges =
    !(isCompletedDraft && !completedEditUnlocked) &&
    (cartDirty ||
      currentEditSnapshot !== savedEditSnapshot ||
      statusNoteDirty ||
      statusDirty);

  return {
    mode,
    setMode,
    search,
    setSearch,
    cart,
    setCart,
    customer,
    setCustomer,
    membership,
    setMembership,
    memberships,
    setMemberships,
    setMembershipChoice,
    walletInfo,
    setWalletInfo,
    manualDiscount,
    setManualDiscount,
    taxRate,
    setTaxRate,
    billing,
    setBilling,
    paymentMode,
    setPaymentMode,
    tender,
    setTender,
    splitPayments,
    setSplitPayments,
    draft,
    setDraft,
    statusKind,
    visibleHeldOrders,
    posAddress,
    setPosAddress,
    posSchedule,
    setPosSchedule,
    posNotes,
    setPosNotes,
    quote,
    setQuote,
    quoteLoading,
    setQuoteLoading,
    staffList,
    setStaffList,
    assignedStaffId,
    setAssignedStaffId,
    assignmentSaving,
    setAssignmentSaving,
    completedEditUnlocked,
    setCompletedEditUnlocked,
    isCompletedDraft,
    isCancelledDraft,
    assignmentLocked,
    saveBlocked,
    busy,
    setBusy,
    charging,
    setCharging,
    printing,
    setPrinting,
    fullscreen,
    setFullscreen,
    printerReady,
    setPrinterReady,
    customerOpen,
    setCustomerOpen,
    newPosChoiceOpen,
    setNewPosChoiceOpen,
    discountOpen,
    setDiscountOpen,
    barcodeOpen,
    setBarcodeOpen,
    optionProduct,
    setOptionProduct,
    splitOpen,
    setSplitOpen,
    heldOpen,
    setHeldOpen,
    success,
    setSuccess,
    successOpen,
    setSuccessOpen,
    lastPaidBill,
    setLastPaidBill,
    statusNote,
    setStatusNote,
    pendingStatus,
    setPendingStatus,
    statusSaving,
    setStatusSaving,
    confirmAction,
    setConfirmAction,
    saving,
    setSaving,
    editFieldsRef,
    statusNoteRef,
    markSavedEditSnapshot,
    markSavedCartSnapshot,
    statusNoteDirty,
    statusDirty,
    cartDirty,
    hasUnsavedChanges,
  };
}

"use client";

import { useCallback, useEffect, useState } from "react";

import Link from "next/link";
import { useParams } from "next/navigation";

import {
  ArrowLeft,
  CalendarDays,
  Loader2,
  MapPin,
  Package,
  Receipt,
  RotateCcw,
  Truck,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { getTenantUrl } from "@/lib/business/navigation";
import { withInvoiceReturnTo } from "@/lib/orders/invoice-share";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { getOrderStatusLabel } from "@/lib/orders/order-status";
import { getOrderBill } from "@/lib/payments/order-bill";
import { billableItems } from "@/lib/orders/order-items";
import {
  getStatusLabel,
  kindForMode,
  resolveOrderStatusSettings,
} from "@/lib/orders/order-status-config";
import {
  canPayOnline,
  getOrderAmountDue,
  getUpiPaymentForOrder,
  isUpiEnabled,
} from "@/lib/payments/payment-settings";
import { canRequestReturn, resolveReturnSettings } from "@/lib/business/return-settings";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import OrderItemOptions from "@/components/business/orders/OrderItemOptions";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import {
  formatStaySummary,
  hasStayDetails,
  stayDetailsFromOrder,
} from "@/lib/bookings/stay-details";
import UpiPayButton from "@/components/payment/upi-pay-button";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import OnlinePayButton from "@/components/payment/online-pay-button";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/*
 * Split a tracking note into plain text and URL segments so an embedded link
 * ("Speedpost - https://…") is tappable without the customer having to select
 * the URL out of a phone screen they cannot select from.
 */
const splitTrackingNote = (value) =>
  String(value || "").split(/(https?:\/\/[^\s]+)/gi);

const isHttpUrl = (value) => /^https?:\/\//i.test(String(value || "").trim());

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "-";

const STATUS_STYLES = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-purple-100 text-purple-800",
  ready: "bg-teal-100 text-teal-800",
  in_transit: "bg-indigo-100 text-indigo-800",
  completed: "bg-green-100 text-green-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

const PAYMENT_STYLES = {
  paid: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  unpaid: "bg-neutral-100 text-neutral-600",
};

const RETURN_LABELS = {
  requested: "Return requested",
  approved: "Return approved",
  rejected: "Return declined",
  completed: "Return completed",
};

const RETURN_STYLES = {
  requested: "bg-amber-100 text-amber-800",
  approved: "bg-blue-100 text-blue-800",
  rejected: "bg-red-100 text-red-800",
  completed: "bg-emerald-100 text-emerald-800",
};

/**
 * One order or booking, in full.
 *
 * The account list used to be a dead end: every row showed a summary and
 * nothing could be opened, so a customer could not see the address an order was
 * going to, the itemisation, or the payment state beyond the latest chip. This
 * page is the detail behind the row, authorized by the same customer token and
 * the same ownership rule (explicit customerId, or the legacy phone match).
 */
export default function CustomerOrderDetailPage() {
  const { slug, id } = useParams();

  const { tint } = useTenantTheme();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  /*
   * Return flow. `tenant` carries the store's return policy, `returnRequest`
   * is the live request for this order (if any). The button and its
   * eligibility come from the same shared resolver the server uses.
   */
  const [tenant, setTenant] = useState(null);
  const [returnRequest, setReturnRequest] = useState(null);
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [returnNote, setReturnNote] = useState("");
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      setError("Please sign in to view this order.");

      setLoading(false);

      return;
    }

    setLoading(true);

    try {
      const res = await fetch(
        `/api/customer/orders/${encodeURIComponent(id)}`,
        { headers: customerAuthHeaders(slug, stored.token), cache: "no-store" },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Could not load this order.");
      }

      setOrder(data.order);
      setError("");

      /*
       * The store's policy and any existing request are best-effort: the order
       * itself is the page, so a failed side fetch must not blank it out.
       */
      const [tenantRes, returnsRes] = await Promise.all([
        fetch(`/api/tenant/${encodeURIComponent(slug)}`, { cache: "no-store" }),
        fetch(
          `/api/customer/returns?orderId=${encodeURIComponent(id)}`,
          {
            headers: customerAuthHeaders(slug, stored.token),
            cache: "no-store",
          },
        ),
      ]);

      const tenantData = await tenantRes.json().catch(() => ({}));
      const returnsData = await returnsRes.json().catch(() => ({}));

      setTenant(tenantData.tenant || null);
      setReturnRequest(
        Array.isArray(returnsData.returns) && returnsData.returns.length > 0
          ? returnsData.returns[0]
          : null,
      );
    } catch (e) {
      setError(e.message || "Could not load this order.");
    } finally {
      setLoading(false);
    }
  }, [slug, id]);

  useEffect(() => {
    load();
  }, [load]);

  const submitReturn = async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      toast.error("Please sign in again to request a return.");
      return;
    }

    if (!returnReason.trim()) {
      toast.error("Please tell us why you want to return this order.");
      return;
    }

    setRequesting(true);

    try {
      const res = await fetch("/api/customer/returns", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...customerAuthHeaders(slug, stored.token),
        },
        body: JSON.stringify({
          orderId: id,
          reason: returnReason.trim(),
          note: returnNote.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Could not request a return.");
      }

      toast.success("Return requested. The store will review it.");

      setShowReturnForm(false);
      setReturnReason("");
      setReturnNote("");

      setReturnRequest({
        id: data.request?.id,
        status: "requested",
        reason: returnReason,
        note: returnNote,
        createdAt: data.request?.createdAt || new Date().toISOString(),
      });
    } catch (e) {
      toast.error(e.message || "Could not request a return.");
    } finally {
      setRequesting(false);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  const cancelOrder = async () => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      toast.error("Please sign in again to cancel.");
      return;
    }

    setCancelling(true);

    try {
      const res = await fetch(
        `/api/customer/orders/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...customerAuthHeaders(slug, stored.token),
          },
          body: JSON.stringify({ action: "cancel" }),
        },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not cancel the order");

      setOrder((prev) => (prev ? { ...prev, status: "cancelled" } : prev));

      toast.success(
        data.alreadyCancelled ? "This order was already cancelled" : "Order cancelled",
      );
    } catch (e) {
      toast.error(e.message || "Could not cancel the order");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        style={{ background: tint }}
      >
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  const backHref = getTenantUrl(slug, "/account");

  if (error || !order) {
    return (
      <main className="min-h-screen pb-10" style={{ background: tint }}>
        <div className="mx-auto max-w-md px-4 py-6">
          <Link
            href={backHref}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to account
          </Link>

          <Card className="p-8 text-center">
            <Package className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">
              {error || "Order not found."}
            </p>
          </Card>
        </div>
      </main>
    );
  }

  const items = billableItems(order.items);
  const bill = getOrderBill(order);
  const itemCount = items.reduce((sum, item) => sum + Number(item.qty || 1), 0);
  const messageLabel = resolveProductMessage(tenant).label;
  const pending = String(order.status || "").toLowerCase() === "pending";

  const returnEligibility = canRequestReturn(order, tenant);
  const returnSettings = resolveReturnSettings(tenant);
  const upiPayment = getUpiPaymentForOrder(tenant, order);
  const isUpiOrder =
    Boolean(upiPayment) ||
    Boolean(order.paymentScreenshot) ||
    /upi/i.test(String(order.paymentType || ""));
  /* The screenshot option follows the store's UPI setting: turning UPI off in
   * Settings must stop asking customers for proof as well. */
  const showUpiProof = isUpiEnabled(tenant) && isUpiOrder;
  const onlinePayable = canPayOnline(tenant, order);
  const onlineAmount = getOrderAmountDue(order);
  const openReturnStatuses = ["requested", "approved"];
  const hasLiveReturn =
    returnRequest && openReturnStatuses.includes(returnRequest.status);

  return (
    <main className="min-h-screen pb-10" style={{ background: tint }}>
      <div className="mx-auto max-w-md px-4 py-6">
        <Link
          href={backHref}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to account
        </Link>

        <Card className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-bold">
                #{String(order.id).slice(0, 8).toUpperCase()}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground capitalize">
                {order.mode || "order"} · {itemCount} item
                {itemCount !== 1 ? "s" : ""}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatDateTime(order.createdAt)}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${ STATUS_STYLES[order.status] || "bg-neutral-100 text-neutral-700" }`}
              >
                {getStatusLabel(
                  resolveOrderStatusSettings(tenant),
                  kindForMode(order.mode),
                  order.status,
                ) ||
                  getOrderStatusLabel(order.status) ||
                  "Pending"}
              </span>

              {order.paymentStatus && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${ PAYMENT_STYLES[order.paymentStatus] || "bg-neutral-100 text-neutral-600" }`}
                >
                  {order.paymentType
                    ? `${order.paymentType} · ${
                        order.paymentStatus === "pending"
                          ? "Pending payment"
                          : order.paymentStatus
                      }`
                    : order.paymentStatus === "pending"
                      ? "Pending payment"
                      : order.paymentStatus}
                </span>
              )}
            </div>
          </div>

          {onlinePayable && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-amber-900">
                    Pending payment · {inr(onlineAmount)}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Your order is placed. Complete payment to confirm it, or
                    pay by UPI if your store offers that option.
                  </p>
                </div>

                <OnlinePayButton
                  slug={slug}
                  orderId={order.id}
                  label="Pay Now"
                  className="border-amber-600 bg-amber-600 text-white hover:bg-amber-700"
                  onSuccess={load}
                />
              </div>
            </div>
          )}

          {!onlinePayable && upiPayment && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-emerald-900">
                    Pay {inr(upiPayment.amount)} now
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    Pay by UPI to {upiPayment.name || upiPayment.id}, then share
                    the UTR with the store to confirm your order.
                  </p>
                </div>

                <UpiPayButton
                  payment={upiPayment}
                  label="Pay Now"
                  size="sm"
                  className="border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                  orderId={order.id}
                  slug={slug}
                  themeColor={tenant?.primaryColor || ""}
                />
              </div>
            </div>
          )}

          {showUpiProof && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="mb-2 text-sm font-semibold text-slate-900">
                UPI payment screenshot
              </p>

              <PaymentProofUpload
                orderId={order.id}
                slug={slug}
                phone={order.customer?.phone}
                value={order.paymentScreenshot}
                onChange={(url, settled = {}) =>
                  setOrder((prev) => {
                    if (!prev) return prev;

                    const patch = { paymentScreenshot: url };

                    if (settled.paymentType) {
                      patch.paymentType = settled.paymentType;
                    }
                    if (settled.paymentStatus) {
                      patch.paymentStatus = settled.paymentStatus;
                    }
                    if (settled.paymentSource) {
                      patch.paymentSource = settled.paymentSource;
                    }
                    if (typeof settled.paymentAmount === "number") {
                      patch.paymentAmount = settled.paymentAmount;
                    }
                    if (Array.isArray(settled.payments)) {
                      patch.payments = settled.payments;
                    }
                    if (settled.orderStatus) patch.status = settled.orderStatus;

                    return { ...prev, ...patch };
                  })
                }
                compact
              />
            </div>
          )}

          {(() => {
            const staySummary = hasStayDetails(order)
              ? formatStaySummary(stayDetailsFromOrder(order), {
                  includeTimes: true,
                })
              : "";

            if (!staySummary) return null;

            return (
              <div className="flex items-start gap-2 rounded-lg bg-neutral-50 p-3 text-xs text-muted-foreground">
                <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{staySummary}</span>
              </div>
            );
          })()}

          {order.staffName && (
            <div className="flex items-start gap-2 rounded-lg bg-neutral-50 p-3 text-xs text-muted-foreground">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Team member: {order.staffName}</span>
            </div>
          )}

          <div className="border-t pt-4">
            <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">
              Items
            </p>

            <div className="space-y-2">
              {items.map((item, index) => {
                const unit = Number(item.unitPrice ?? item.price ?? 0);

                return (
                  <div
                    key={`${item.productId || item.name}-${index}`}
                    className="flex items-start justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{item.name}</span>

                        <ProductLabelMarker t={tenant} value={item.diet} />
                      </div>

                      <OrderItemOptions
                        item={item}
                        messageLabel={messageLabel}
                        includePrices
                        className="mt-0.5"
                      />

                      <div className="text-xs text-muted-foreground">
                        {item.qty || 1} × {inr(unit)}
                      </div>
                    </div>

                    <div className="shrink-0 font-semibold">
                      {inr(unit * Number(item.qty || 1))}
                    </div>
                  </div>
                );
              })}
            </div>

            {(order.occasion || order.cakeMessage || order.notes) && (
              <div className="mt-3 space-y-1 rounded-lg bg-muted/40 p-3 text-xs">
                {order.occasion && (
                  <div>
                    <span className="font-semibold">Occasion: </span>
                    <span className="whitespace-pre-wrap">{order.occasion}</span>
                  </div>
                )}

                {order.cakeMessage && (
                  <div>
                    <span className="font-semibold">{messageLabel}: </span>
                    <span className="whitespace-pre-wrap">
                      {order.cakeMessage}
                    </span>
                  </div>
                )}

                {order.notes && (
                  <div>
                    <span className="font-semibold">Notes: </span>
                    <span className="whitespace-pre-wrap">{order.notes}</span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{inr(order.subtotal)}</span>
              </div>

              {Number(order.deliveryFee || 0) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Delivery fee</span>
                  <span>{inr(order.deliveryFee)}</span>
                </div>
              )}

              {bill.adjustments.map((line) => (
                <div key={line.key} className="flex justify-between text-muted-foreground">
                  <span>{line.label}</span>
                  <span>
                    {line.amount < 0 ? `−${inr(-line.amount)}` : inr(line.amount)}
                  </span>
                </div>
              ))}

              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>{inr(order.total)}</span>
              </div>

              {bill.payments.map((line) => (
                <div key={line.key} className="flex justify-between text-muted-foreground">
                  <span>{line.label}</span>
                  <span>{inr(line.amount)}</span>
                </div>
              ))}

              {bill.payments.length > 0 && (
                <div className="flex justify-between font-semibold">
                  <span>Amount due</span>
                  <span>{inr(bill.amountDue)}</span>
                </div>
              )}

              {bill.note && (
                <p className="text-xs text-muted-foreground">{bill.note}</p>
              )}

              {bill.pointsEarned > 0 && (
                <p className="text-xs text-success">
                  You earned {bill.pointsEarned} loyalty points on this order.
                </p>
              )}
            </div>
          </div>

          {order.customer?.address && (
            <div className="flex items-start gap-2 border-t pt-3 text-xs text-muted-foreground">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{order.customer.address}</span>
            </div>
          )}

          {/*
            The business's delivery note - a courier tracking link, a
            dispatch time, a Speedpost reference. Rendered as a tappable
            link when it is one, because "paste the link" is how this is
            actually used and asking a phone user to copy a URL out of a
            page they cannot select is not tracking.
          */}
          {order.trackingNote && (
            <div className="flex items-start gap-2 border-t pt-3 text-xs">
              <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />

              <div className="min-w-0">
                <div className="font-medium text-foreground">
                  Delivery tracking
                </div>

                {splitTrackingNote(order.trackingNote).map((part, i) =>
                  isHttpUrl(part) ? (
                    <a
                      key={i}
                      href={part}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all text-primary hover:underline"
                    >
                      {part}
                    </a>
                  ) : (
                    <span key={i} className="break-words text-muted-foreground">
                      {part}
                    </span>
                  ),
                )}
              </div>
            </div>
          )}

          {order.invoiceId && order.invoiceStatus === "issued" && (
            <Link
              href={withInvoiceReturnTo(
                getTenantUrl(
                  slug,
                  `/invoice/${encodeURIComponent(
                    order.invoiceNumber || order.invoiceId,
                  )}`,
                ),
              )}
              className="flex items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-primary hover:underline"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Receipt className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  View invoice
                  {order.invoiceNumber ? ` · ${order.invoiceNumber}` : ""}
                </span>
              </span>
            </Link>
          )}

          {/*
            Returns. A live request shows its state and the store's answer; a
            request that was rejected can be re-opened, so the button stays.
            The window/eligibility check is the shared resolver - the same one
            the server enforces on POST.
          */}
          {returnRequest && (
            <div className="border-t pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Return request
                </span>

                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${RETURN_STYLES[returnRequest.status] || "bg-neutral-100 text-neutral-600"}`}
                >
                  {RETURN_LABELS[returnRequest.status] || returnRequest.status}
                </span>
              </div>

              {returnRequest.reason && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Reason: {returnRequest.reason}
                </p>
              )}

              {returnRequest.resolutionNote && (
                <p className="mt-1 rounded-lg bg-neutral-50 p-2 text-xs text-muted-foreground">
                  Store note: {returnRequest.resolutionNote}
                </p>
              )}

              {returnRequest.status === "rejected" && returnEligibility.allowed && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  onClick={() => setShowReturnForm(true)}
                >
                  Request again
                </Button>
              )}
            </div>
          )}

          {!returnRequest && returnEligibility.allowed && (
            <div className="border-t pt-3">
              {showReturnForm ? (
                <div className="space-y-2">
                  <div className="text-sm font-medium">Request a return</div>

                  <Input
                    value={returnReason}
                    maxLength={240}
                    disabled={requesting}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Why do you want to return this?"
                  />

                  <textarea
                    value={returnNote}
                    maxLength={1000}
                    disabled={requesting}
                    onChange={(e) => setReturnNote(e.target.value)}
                    rows={2}
                    placeholder="Anything else we should know? (optional)"
                    className="w-full"
                  />

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={requesting || !returnReason.trim()}
                      onClick={submitReturn}
                    >
                      {requesting && (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      )}
                      Submit request
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={requesting}
                      onClick={() => setShowReturnForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowReturnForm(true)}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Request a return
                </Button>
              )}
            </div>
          )}

          {!returnRequest && !returnEligibility.allowed && returnSettings.enabled && (
            <p className="border-t pt-3 text-xs text-muted-foreground">
              {returnEligibility.reason}
            </p>
          )}

          {returnSettings.enabled && returnSettings.policy && (
            <p className="mt-3 whitespace-pre-line rounded-lg bg-neutral-50 p-2.5 text-xs leading-relaxed text-muted-foreground">
              {returnSettings.policy}
            </p>
          )}

          {pending && (
            <div className="flex items-center justify-between gap-2 border-t pt-3">
              <span className="text-[11px] text-muted-foreground">
                Not confirmed yet - you can still cancel.
              </span>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={cancelling}
                onClick={cancelOrder}
                className="h-7 shrink-0 border-destructive/40 px-2 text-[11px] text-destructive hover:bg-destructive/10"
              >
                {cancelling ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <XCircle className="mr-1 h-3.5 w-3.5" />
                )}
                Cancel order
              </Button>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}

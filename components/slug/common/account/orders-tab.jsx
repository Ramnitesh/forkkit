"use client";

import { useEffect, useState } from "react";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { AccountPager } from "./account-pager";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, Loader2, XCircle, Receipt, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getTenantUrl } from "@/lib/business/navigation";
import { withInvoiceReturnTo } from "@/lib/orders/invoice-share";
import { getOrderStatusLabel } from "@/lib/orders/order-status";
import { getStatusLabel, kindForMode, resolveOrderStatusSettings } from "@/lib/orders/order-status-config";
import { canPayOnline, getOrderAmountDue, getUpiPaymentForOrder } from "@/lib/payments/payment-settings";
import { formatStaySummary, hasStayDetails, stayDetailsFromOrder } from "@/lib/bookings/stay-details";
import UpiPayButton from "@/components/payment/upi-pay-button";
import OnlinePayButton from "@/components/payment/online-pay-button";
import { formatOrderItemOptions } from "@/lib/catalog/product-options";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { inr } from "./format";

/* =========================================================
   ORDERS TAB
========================================================= */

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

/*
 * Payment state, which is deliberately separate from the order status: an
 * order can be `completed` and still `unpaid`, or `pending` and already
 * `paid` on account. Shown alongside the status so the customer can see the
 * two answers independently.
 */
const PAYMENT_STYLES = {
  paid: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  unpaid: "bg-neutral-100 text-neutral-600",
};

export function OrdersTab({ slug, scope: scopeProp, onScopeChange }) {
  const router = useRouter();
  const [orders, setOrders] = useState(null);

  /*
   * The store's payment settings decide whether an unpaid order gets a Pay
   * Now button here. Best-effort: if this public request fails, the order
   * history still renders and simply hides the button.
   */
  const [tenant, setTenant] = useState(null);

  /*
   * "Recent" is the default view: the last 30 days, which is what a shopper is
   * almost always looking for. "All" keeps the full history reachable without
   * making the common case scroll past old orders.
   *
   * Optionally controlled: the account page owns the scope so its "View all
   * orders" confirmation banner can switch this list to All. Left uncontrolled
   * (the phone section sheet) it keeps its own state, so both hosts work from
   * the same component.
   */
  const [internalScope, setInternalScope] = useState("recent");

  const scope = scopeProp ?? internalScope;

  const setScope = onScopeChange || setInternalScope;

  /*
   * Set when the request itself failed, as opposed to returning no rows.
   *
   * These two used to be the same state: any response without an `orders`
   * key - including a 500 - fell through to `setOrders([])` and rendered
   * "No orders yet." A broken history endpoint therefore looked exactly
   * like a customer who has never ordered, which is how a malformed SQL
   * join went unnoticed while orders were plainly visible to the store.
   */
  const [loadError, setLoadError] = useState(null);

  const [attempt, setAttempt] = useState(0);

  const [cancellingId, setCancellingId] = useState(null);

  /*
   * Cancelling an unconfirmed record is the one thing a customer may change
   * here. The server re-checks that the record is still `pending` (and that no
   * money has moved on it), so a stale card that has since been confirmed
   * fails closed with its message rather than silently winning the race.
   */
  const cancelOrder = async (orderId) => {
    const stored = getStoredCustomer(slug);

    if (!stored) {
      toast.error("Please sign in again to cancel.");

      return;
    }

    setCancellingId(orderId);

    try {
      const res = await fetch(
        `/api/customer/orders/${encodeURIComponent(orderId)}`,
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

      if (!res.ok) {
        throw new Error(data.error || "Could not cancel the order");
      }

      setOrders((prev) =>
        (prev || []).map((order) =>
          order.id === orderId ? { ...order, status: "cancelled" } : order,
        ),
      );

      toast.success(
        data.alreadyCancelled
          ? "This order was already cancelled"
          : "Order cancelled",
      );
    } catch (error) {
      toast.error(error.message || "Could not cancel the order");
    } finally {
      setCancellingId(null);
    }
  };

  useEffect(() => {
    const stored = getStoredCustomer(slug);

    if (!stored) return;

    let cancelled = false;

    setOrders(null);

    setLoadError(null);

    fetch("/api/customer/orders?limit=50", {
      headers: customerAuthHeaders(slug, stored.token),
    })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));

        if (cancelled) return;

        if (!r.ok) {
          setLoadError(data.error || "Could not load your orders");

          return;
        }

        setOrders(Array.isArray(data.orders) ? data.orders : []);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Could not reach the store. Check your connection.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, attempt]);

  useEffect(() => {
    if (!slug) return undefined;

    let cancelled = false;

    fetch(`/api/tenant/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then((data) => {
        if (!cancelled) setTenant(data.tenant || null);
      })
      .catch(() => {
        // The order list is the page; payment settings are an enhancement.
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const recentCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

  /*
   * An order with no usable timestamp is kept in Recent rather than hidden -
   * dropping a row because its date could not be parsed is worse than showing
   * a slightly old one.
   */
  const recentOrders = (orders || []).filter((order) => {
    if (!order.createdAt) return true;

    const created = new Date(order.createdAt).getTime();

    return Number.isNaN(created) || created >= recentCutoff;
  });

  const visibleOrders = scope === "all" ? orders || [] : recentOrders;

  const { pageRows: pagedOrders, pagination: orderPagination } =
    useClientPagination(visibleOrders, scope, 6);

  if (loadError) {
    return (
      <Card className="p-8 text-center">
        <XCircle className="mx-auto h-10 w-10 text-destructive/50" />
        <p className="mt-3 text-sm font-medium">{loadError}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This is not the same as having no orders - please try again.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Try again
        </Button>
      </Card>
    );
  }

  if (orders === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!orders.length) {
    return (
      <Card className="p-8 text-center">
        <Package className="mx-auto h-10 w-10 text-muted-foreground/40" />
        <p className="mt-3 text-sm text-muted-foreground">No orders yet.</p>
        <Link href={getTenantUrl(slug, "/")}>
          <Button size="sm" variant="outline" className="mt-4 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80">
            Start shopping
          </Button>
        </Link>
      </Card>
    );
  }


  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-lg border p-1">
        {[
          { key: "recent", label: "Recent" },
          { key: "all", label: "All" },
        ].map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => setScope(option.key)}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition ${ scope === option.key ? "bg-neutral-900 text-white" : "text-muted-foreground hover:bg-neutral-100" }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {!recentOrders.length && scope === "recent" && (
        <Card className="p-6 text-center">
          <p className="text-sm text-muted-foreground">
            No orders in the last 30 days.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={() => setScope("all")}
          >
            View all orders
          </Button>
        </Card>
      )}

      {pagedOrders.map((order) => {
        /*
         * `qty || 1` rather than `qty || 0`: a line with no quantity is
         * one of something, not none - the shape the booking route used
         * to write has no `qty` at all, and counting those as zero printed
         * "0 items" under a booking the customer had just made. The
         * business list has always read it this way (see
         * components/business/orders/order-table.jsx).
         */
        const itemCount = (order.items || []).reduce(
          (sum, item) => sum + Number(item.qty || 1),
          0,
        );

        const orderHref = getTenantUrl(slug, `/account/order/${order.id}`);

        const upiPayment = getUpiPaymentForOrder(tenant, order);
        const onlinePayable = canPayOnline(tenant, order);
        const onlineAmount = getOrderAmountDue(order);

        const isInteractiveTarget = (target) =>
          target instanceof Element && Boolean(target.closest("a, button"));

        /*
         * Long custom labels (e.g. "Pending Payment Confirmation") used to sit
         * in the right-hand amount column and squeeze the item summary into a
         * narrow vertical stack. They now live directly under the order id and
         * are clipped to one line, with the full value kept as a title.
         */
        const statusLabel =
          getStatusLabel(
            resolveOrderStatusSettings(tenant),
            kindForMode(order.mode),
            order.status,
          ) ||
          getOrderStatusLabel(order.status) ||
          "Pending";

        const paymentLabel = order.paymentStatus
          ? order.paymentType
            ? `${order.paymentType} · ${
                order.paymentStatus === "pending"
                  ? "Pending payment"
                  : order.paymentStatus
              }`
            : order.paymentStatus === "pending"
              ? "Pending payment"
              : order.paymentStatus
          : "";

        const itemSummary = (order.items || [])
          .slice(0, 3)
          .map((item) => {
            /*
             * Every option that qualifies the item - variant, add-ons,
             * message and note - folded into the summary so the card stays
             * compact but still says what was sold.
             */
            const qualifiers = formatOrderItemOptions(item, {
              messageLabel: resolveProductMessage(tenant).label,
              includeNotes: false,
            });

            return `${item.qty || 1} × ${item.name}${
              qualifiers.length > 0 ? ` (${qualifiers.join(", ")})` : ""
            }`;
          })
          .join(", ");

        const itemSummaryFull = `${itemSummary}${
          (order.items || []).length > 3
            ? ` +${order.items.length - 3} more`
            : ""
        }`;

        const orderDate = order.createdAt
          ? new Date(order.createdAt).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })
          : "";

        const modeLine = `${order.mode || "order"} · ${itemCount} item${
          itemCount !== 1 ? "s" : ""
        }`;

        const staySummary = hasStayDetails(order)
          ? formatStaySummary(stayDetailsFromOrder(order), {
              includeTimes: true,
            })
          : "";

        return (
          <Card
            key={order.id}
            role="button"
            tabIndex={0}
            aria-label={`Open order ${String(order.id).slice(0, 8).toUpperCase()}`}
            onClick={(event) => {
              if (isInteractiveTarget(event.target)) return;

              router.push(orderHref);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              if (isInteractiveTarget(event.target)) return;

              event.preventDefault();
              router.push(orderHref);
            }}
            className="cursor-pointer p-4 transition hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <div className="space-y-2">
              {/* Status stays left; amount, payment mode, paid state and proof stay right. */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold">
                    #{String(order.id).slice(0, 8).toUpperCase()}
                  </div>

                  <div className="mt-1.5 flex min-w-0 items-center">
                    <span
                      title={statusLabel}
                      className={`min-w-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase leading-tight ${ STATUS_STYLES[order.status] || "bg-neutral-100 text-neutral-700" }`}
                    >
                      <span className="block truncate">{statusLabel}</span>
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="text-sm font-bold">{inr(order.total)}</div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {paymentLabel && (
                      <span
                        title={paymentLabel}
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase leading-tight ${ PAYMENT_STYLES[order.paymentStatus] || "bg-neutral-100 text-neutral-600" }`}
                      >
                        {paymentLabel}
                      </span>
                    )}

                    {order.paymentScreenshot && (
                      <a
                        href={order.paymentScreenshot}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 hover:underline"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={order.paymentScreenshot}
                          alt=""
                          className="h-4 w-4 rounded object-cover"
                        />
                        Proof
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Items, variants and add-ons use the whole card width on one line. */}
              {itemSummaryFull && (
                <div
                  title={itemSummaryFull}
                  className="truncate text-xs leading-relaxed text-muted-foreground"
                >
                  {itemSummaryFull}
                </div>
              )}

              {/* Mode, item count and date share one full-width line. */}
              <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
                <span className="shrink-0 capitalize">{modeLine}</span>

                {orderDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="min-w-0 truncate">{orderDate}</span>
                  </>
                )}
              </div>

              {staySummary && (
                <div
                  title={staySummary}
                  className="truncate text-[11px] text-muted-foreground"
                >
                  {staySummary}
                </div>
              )}

              {(Number(order.membershipDiscount || 0) > 0 ||
                Number(order.membershipWalletPaid || 0) > 0 ||
                Number(order.walletApplied || 0) > 0 ||
                Number(order.discount || 0) > 0 ||
                order.membershipApplied === false) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                  {Number(order.membershipDiscount || 0) > 0 && (
                    <span>
                      Membership discount −{inr(order.membershipDiscount)}
                      {(order.membershipItems || []).length > 0
                        ? ` (${order.membershipItems.length} item${order.membershipItems.length !== 1 ? "s" : ""})`
                        : ""}
                    </span>
                  )}
                  {/*
                    The discount above is the benefit on the bill; this is the
                    credit actually drawn from the membership balance. They
                    differ on a short allowance, so both are shown.
                  */}
                  {Number(order.membershipWalletPaid || 0) > 0 && (
                    <span>
                      Membership credit used {inr(order.membershipWalletPaid)}
                    </span>
                  )}
                  {Number(order.membershipDiscount || 0) <= 0 &&
                    Number(order.membershipWalletPaid || 0) <= 0 &&
                    order.membershipApplied === false && (
                      <span>Membership not applied</span>
                    )}
                  {/*
                    walletApplied includes the membership draw, so the
                    general-wallet line nets it out to avoid showing the same
                    rupees twice.
                  */}
                  {Number(order.walletApplied || 0) -
                    Number(order.membershipWalletPaid || 0) >
                    0 && (
                    <span>
                      Wallet{" "}
                      {inr(
                        Number(order.walletApplied || 0) -
                          Number(order.membershipWalletPaid || 0),
                      )}
                    </span>
                  )}
                  {Number(order.discount || 0) > 0 && (
                    <span>Points −{inr(order.discount)}</span>
                  )}
                </div>
              )}
            </div>

            {onlinePayable && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 pt-3">
                <span className="text-xs font-semibold text-amber-700">
                  Pending payment · {inr(onlineAmount)}
                </span>

                <OnlinePayButton
                  slug={slug}
                  orderId={order.id}
                  label="Pay Now"
                  className="h-7 border-amber-600 bg-amber-600 px-2 text-[11px] text-white hover:bg-amber-700"
                  onSuccess={() => setAttempt((n) => n + 1)}
                />
              </div>
            )}

            {!onlinePayable && upiPayment && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <span className="text-xs font-medium text-emerald-700">
                  Pay {inr(upiPayment.amount)} by UPI
                </span>

                <UpiPayButton
                  payment={upiPayment}
                  label="Pay Now"
                  size="sm"
                  className="h-7 border-emerald-600 bg-emerald-600 px-2 text-[11px] text-white hover:bg-emerald-700"
                />
              </div>
            )}

            {/*
             * The invoice for this order, once one exists.
             *
             * Issued automatically the moment the order is completed, so this
             * is the row a customer comes back to when they want a receipt -
             * and there was nowhere to get one. The page itself has always
             * existed at /t/[slug]/invoice/[id] and already authorizes the
             * logged-in owner, but nothing in the account ever linked to it,
             * so the only way to read an invoice was for the business to send
             * the WhatsApp link.
             *
             * No `key` in the URL. The invoice route accepts the share key
             * because a business needs to reach someone with no account at
             * all; a customer standing in their own account already holds a
             * token that proves ownership, which is the stronger of the two
             * paths and does not put a shareable secret in a page URL.
             *
             * Voided invoices are deliberately not linked. A cancelled order
             * keeps its invoice row for the business's audit trail, but
             * handing the customer a document stamped CANCELLED reads as a
             * charge they still owe.
             */}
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
                className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-primary hover:underline"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    View invoice
                    {order.invoiceNumber ? ` · ${order.invoiceNumber}` : ""}
                  </span>
                </span>

                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            )}
            {String(order.status || "").toLowerCase() === "pending" && (
              <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3">
                <span className="text-[11px] text-muted-foreground">
                  Not confirmed yet - you can still cancel.
                </span>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={cancellingId === order.id}
                  onClick={() => cancelOrder(order.id)}
                  className="h-7 shrink-0 border-destructive/40 px-2 text-[11px] text-destructive hover:bg-destructive/10"
                >
                  {cancellingId === order.id ? (
                    <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="mr-1 h-3.5 w-3.5" />
                  )}
                  Cancel order
                </Button>
              </div>
            )}

            <Link
              href={orderHref}
              className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs font-medium text-primary hover:underline"
            >
              <span>View order details</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          </Card>
        );
      })}

      <AccountPager pagination={orderPagination} itemLabel="orders" />
    </div>
  );
}

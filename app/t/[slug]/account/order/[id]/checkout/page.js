"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import UpiPaymentPanel from "@/components/payment/upi-payment-panel";
import { getStoredCustomer } from "@/lib/customer-session";
import { getTenantUrl } from "@/lib/navigation";
import { getOrderPaymentState } from "@/lib/order-payment-state";
import { getUpiPaymentForOrder } from "@/lib/payment-settings";

/**
 * Standalone UPI checkout for one order.
 *
 * The cart used to open a modal immediately after placing an order. This route
 * is the same payment step at a real URL, so a shopper can refresh, come back
 * later, or send the link to someone else - and always has a clear way on to
 * the order itself or the full order list.
 */
export default function OrderCheckoutPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = params?.slug;
  const id = params?.id;
  const repay = searchParams?.get("repay") === "1";

  const [order, setOrder] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [phone, setPhone] = useState("");
  const [proofValue, setProofValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!slug || !id) return;

    setLoading(true);

    try {
      const stored = getStoredCustomer(slug);

      if (!stored?.token) {
        throw new Error("Please sign in again to view this payment.");
      }

      setPhone(String(stored.customer?.phone || ""));

      const res = await fetch(
        `/api/customer/orders/${encodeURIComponent(id)}`,
        {
          headers: { Authorization: `Bearer ${stored.token}` },
          cache: "no-store",
        },
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not load this order.");

      setOrder(data.order || null);
      setError("");

      const tenantRes = await fetch(`/api/tenant/${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });

      if (!tenantRes.ok) {
        throw new Error("Could not load this store's payment settings.");
      }

      const tenantData = await tenantRes.json().catch(() => ({}));
      setTenant(tenantData.tenant || null);
    } catch (e) {
      setError(e.message || "Could not load this payment.");
    } finally {
      setLoading(false);
    }
  }, [slug, id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setProofValue(String(order?.paymentScreenshot || ""));
  }, [order?.paymentScreenshot]);

  const payment = useMemo(
    () => getUpiPaymentForOrder(tenant, order, { allowRepay: repay }),
    [tenant, order, repay],
  );

  const paymentState = useMemo(() => getOrderPaymentState(order).key, [order]);

  if (loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Card className="p-6 text-center">
          <p className="text-sm font-semibold">
            {error || "This order could not be found."}
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              const url = getTenantUrl(slug, "/account?tab=orders");
              window.location.href = url;
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to orders
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <Link
        href={getTenantUrl(slug, "/account?tab=orders")}
        className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All orders
      </Link>

      <Card className="p-5 sm:p-6">
        <div className="mb-5">
          <h1 className="text-base font-bold">
            Checkout for order #
            {String(order.id || "")
              .slice(0, 8)
              .toUpperCase()}
          </h1>
        </div>

        {payment ? (
          <UpiPaymentPanel
            payment={payment}
            orderId={order.id}
            slug={slug}
            phone={phone}
            proofValue={proofValue}
            onProofChange={setProofValue}
            onProofUploaded={load}
            showOrderLinks
            themeColor={tenant?.primaryColor || ""}
          />
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-900">
                  {paymentState === "paid"
                    ? "Your payment has been recorded."
                    : "This order no longer needs payment."}
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  You can still review the order or return to your order list.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1">
                <Link href={getTenantUrl(slug, `/account/order/${order.id}`)}>
                  Go to order
                </Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link href={getTenantUrl(slug, "/account?tab=orders")}>
                  Order list
                </Link>
              </Button>
            </div>
          </div>
        )}
      </Card>
    </main>
  );
}

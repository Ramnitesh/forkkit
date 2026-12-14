"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PaymentProofUpload } from "@/components/payment/payment-proof-upload";
import UpiPaymentPanel from "@/components/payment/upi-payment-panel";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { getTenantUrl } from "@/lib/business/navigation";
import { getOrderPaymentState } from "@/lib/payments/order-payment-state";
import {
  getCheckoutQrImage,
  getUpiPaymentForOrder,
  uploadedQrFirst,
} from "@/lib/payments/payment-settings";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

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
          headers: customerAuthHeaders(slug, stored.token),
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

  /*
   * Both QRs are offered together on every eligible order - the generated
   * upi:// QR (inside the panel) and the business's own uploaded image - as
   * two swipeable cards. The total only decides which card leads: the upload
   * above QR_SCAN_MINIMUM, the generated QR at or below it.
   *
   * The uploaded image is dropped when there is nothing left to pay or the
   * order was cancelled; the panel only exists while a UPI link can be built.
   */
  const uploadedQr = useMemo(
    () => getCheckoutQrImage(tenant, order),
    [tenant, order],
  );

  const showGeneratedQr = Boolean(payment);
  const showUploadedQr = Boolean(uploadedQr);

  const qrOrder = (
    showUploadedQr && uploadedQrFirst(order)
      ? ["uploaded", "generated"]
      : ["generated", "uploaded"]
  ).filter((kind) => (kind === "uploaded" ? showUploadedQr : showGeneratedQr));

  /*
   * Pagination dots under the swipeable QRs. The active dot follows the
   * scroll position (which card is flush with the left edge of the track) and
   * tapping a dot scrolls that card into view - so the control works with a
   * mouse or a keyboard, not just a finger.
   */
  const qrTrackRef = useRef(null);
  const panelRef = useRef(null);
  const [qrIndex, setQrIndex] = useState(0);
  /* The panel's generated image, handed up so the strip can draw it. */
  const [generatedQr, setGeneratedQr] = useState("");

  const syncQrIndex = useCallback(() => {
    const track = qrTrackRef.current;

    if (!track) return;

    const trackLeft = track.getBoundingClientRect().left;
    let closest = 0;
    let closestDistance = Infinity;

    Array.from(track.children).forEach((child, index) => {
      const distance = Math.abs(
        child.getBoundingClientRect().left - trackLeft,
      );

      if (distance < closestDistance) {
        closestDistance = distance;
        closest = index;
      }
    });

    setQrIndex(closest);
  }, []);

  const goToQr = (index) => {
    const track = qrTrackRef.current;
    const child = track?.children[index];

    if (!track || !child) return;

    track.scrollTo({
      left:
        track.scrollLeft +
        (child.getBoundingClientRect().left -
          track.getBoundingClientRect().left),
      behavior: "smooth",
    });
  };

  /* A new set of slides always starts on the first (leading) QR. */
  const qrSlideKey = qrOrder.join(",");

  useEffect(() => {
    setQrIndex(0);
    syncQrIndex();
  }, [qrSlideKey, syncQrIndex]);

  /* What the static header/caption show for the QR currently in view. */
  const activeQrKind = qrOrder[qrIndex] || qrOrder[0] || "";
  const amountDue = payment?.amount ?? uploadedQr?.amount ?? 0;

  /* ---------------------------------------------------------------
   * Click handler for QR images - opens device share menu
   * with all available apps (UPI apps, share targets, etc.).
   * Falls back to copy link if sharing is not supported.
   * --------------------------------------------------------------- */
  const handleQrImageClick = async (e, url, type) => {
    e.stopPropagation();

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Pay with UPI",
          text: "Scan this QR code to pay via UPI",
          url,
        });
        return;
      } catch {
        /* navigator.share failed or not supported */
      }
    }

    /* Fallback: copy link to clipboard */
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const el = document.createElement("textarea");
      el.value = url;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.focus();
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    toast.success(`${type} QR link copied to clipboard`);
  };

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


        <div className="space-y-4">
          {/*
           * One card that never moves. The swipeable strip carries each QR
           * together with its own caption; the header, the dots and
           * everything the panel renders (payment details, screenshot
           * uploader, order links) stay put while you swipe. The order total
           * decides which image leads - uploaded above QR_SCAN_MINIMUM -
           * never whether one is shown.
           */}
          {qrOrder.length ? (
            <section className="rounded-xl border bg-muted/40 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Pay by Scan {String(order.id || "")
              .slice(0, 8)
              .toUpperCase()}</p>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {activeQrKind === "uploaded" ? "Business UPI QR" : "UPI QR"}
                  </p>
                </div>

                <span className="shrink-0 rounded-full border bg-background px-2.5 py-1 text-xs font-semibold">
                  {inr(amountDue)}
                </span>
              </div>

              {/* The only scrollable part of this card: the QRs + captions. */}
              <div
                ref={qrTrackRef}
                onScroll={syncQrIndex}
                className="mt-4 w-full flex snap-x snap-mandatory overflow-x-auto pb-1"
                role="group"
                aria-label="Payment QR options"
                tabIndex={qrOrder.length > 1 ? 0 : undefined}
              >
                {qrOrder.map((kind) => (
                  <div
                    key={kind}
                    className={`w-full flex shrink-0 snap-start flex-col items-center`}
                  >
                    {kind === "generated" ? (
                      <button
                        type="button"
                        onClick={() => panelRef.current?.openChooser()}
                        aria-label="Open UPI app options"
                        title="Open UPI app options"
                        className="flex aspect-square w-full max-w-xs items-center justify-center rounded-xl border bg-white p-2"
                      >
                        {generatedQr ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={generatedQr}
                            alt="UPI payment QR code"
                            className="h-full w-full"
                          />
                        ) : (
                          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        )}
                      </button>
                    ) : (
                      <div className="flex aspect-square w-full max-w-xs items-center justify-center rounded-xl border bg-white p-2"
                         onClick={handleQrImageClick}
                       >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={uploadedQr.url}
                          alt="Business UPI QR code"
                          className="h-full w-full object-contain"
                        />
                      </div>
                    )}

                    {/* Swipes along with its own QR. */}
                    <p className="text-center text-xs text-muted-foreground">
                      {kind === "generated"
                        ? "Scan QR or tap it to choose a UPI app"
                        : `Scan with any UPI app and pay ${inr(
                            uploadedQr?.amount || 0,
                          )}. ${
                            payment
                              ? "Add your payment screenshot once paid."
                              : "Add your payment screenshot below."
                          }`}
                    </p>
                  </div>
                ))}
              </div>

              {/*
               * Two dots, one per QR, placed after the strip (which ends with
               * each QR's caption): the active one tracks the scroll position,
               * so it reads as "there is another QR this way" - and each dot
               * is a button, which also gives mouse and keyboard users a way
               * to switch.
               */}
              {qrOrder.length > 1 ? (
                <div
                  className="mt-3 flex items-center justify-center gap-2"
                  role="group"
                  aria-label="Choose a QR to pay with"
                >
                  {qrOrder.map((kind, index) => (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={index === qrIndex}
                      aria-label={
                        kind === "uploaded"
                          ? "Show business UPI QR"
                          : "Show generated UPI QR"
                      }
                      title="Switch QR"
                      onClick={() => goToQr(index)}
                      className={`h-2 rounded-full transition-all duration-200 ${
                        index === qrIndex
                          ? "w-5 bg-foreground"
                          : "w-2 bg-border hover:bg-muted-foreground"
                      }`}
                    />
                  ))}
                </div>
              ) : null}

              {/*
               * Everything below the strip is fixed: the panel keeps its
               * payee/UPI details, screenshot uploader and order links, just
               * without its own QR (showQr={false}) - the strip draws that,
               * from the image the panel hands back via onQrGenerated. When
               * the UPI link is off, the uploaded QR still needs a way to
               * hand back proof of payment.
               */}
              {payment ? (
                <div className="mt-4">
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
                    showQr={false}
                    panelRef={panelRef}
                    onQrGenerated={setGeneratedQr}
                  />
                </div>
              ) : (
                <div className="mt-4 border-t pt-4">
                  <PaymentProofUpload
                    orderId={order.id}
                    slug={slug}
                    phone={phone}
                    mode="customer"
                    value={proofValue}
                    onChange={(url) => {
                      setProofValue(String(url || ""));
                      load();
                    }}
                    compact
                    themeColor={tenant?.primaryColor || ""}
                  />
                </div>
              )}
            </section>
          ) : null}

          {!payment ? (
            <div className="space-y-5">
              {qrOrder.length === 0 ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-emerald-900">
                      {paymentState === "paid"
                        ? "Your payment has been recorded."
                        : "This order no longer needs payment."}
                    </p>
                    <p className="mt-1 text-xs text-emerald-800">
                      You can still review the order or return to your order
                      list.
                    </p>
                  </div>
                </div>
              ) : null}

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
          ) : null}
        </div>
    </main>
  );
}

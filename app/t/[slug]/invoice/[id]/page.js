"use client";

import { BackLink } from "@/components/common/back-link";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, Printer, Share2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ProductLabelMarker } from "@/components/slug/common/product-label";
import { safeInvoiceReturnTo } from "@/lib/orders/invoice-share";
import { billableItems } from "@/lib/orders/order-items";
import { getUpiPaymentForOrder } from "@/lib/payments/payment-settings";
import UpiPayButton from "@/components/payment/upi-pay-button";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "-";

async function makePdfFromRgb(rgbData, pixelWidth, pixelHeight) {
  const compressedData =
    typeof CompressionStream === "function"
      ? new Uint8Array(
          await new Response(
            new Blob([rgbData])
              .stream()
              .pipeThrough(new CompressionStream("deflate")),
          ).arrayBuffer(),
        )
      : null;
  const imageData = compressedData || rgbData;
  const pageWidth = (80 * 72) / 25.4;
  const pageMargin = (6 * 72) / 25.4;
  const imageWidth = pageWidth - pageMargin * 2;
  const imageHeight = (imageWidth * pixelHeight) / pixelWidth;
  const pageHeight = imageHeight + pageMargin * 2;
  const content = `q\n${imageWidth} 0 0 ${imageHeight} ${pageMargin} ${pageMargin} cm\n/Receipt Do\nQ`;
  const encoder = new TextEncoder();
  const chunks = [];
  let byteOffset = 0;
  const objectOffsets = [0];

  const append = (chunk) => {
    chunks.push(chunk);
    byteOffset += chunk.length;
  };
  const appendText = (text) => append(encoder.encode(text));
  const appendObject = (objectNumber, body) => {
    objectOffsets[objectNumber] = byteOffset;
    appendText(`${objectNumber} 0 obj\n${body}\nendobj\n`);
  };

  appendText("%PDF-1.4\n");
  appendObject(1, "<< /Type /Catalog /Pages 2 0 R >>");
  appendObject(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  appendObject(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Receipt 4 0 R >> >> /Contents 5 0 R >>`,
  );
  objectOffsets[4] = byteOffset;
  appendText(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8${compressedData ? " /Filter /FlateDecode" : ""} /Length ${imageData.length} >>\nstream\n`,
  );
  append(imageData);
  appendText("\nendstream\nendobj\n");
  appendObject(
    5,
    `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`,
  );

  const crossReferenceOffset = byteOffset;
  appendText("xref\n0 6\n0000000000 65535 f \n");
  for (let objectNumber = 1; objectNumber <= 5; objectNumber += 1) {
    appendText(
      `${String(objectOffsets[objectNumber]).padStart(10, "0")} 00000 n \n`,
    );
  }
  appendText(
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${crossReferenceOffset}\n%%EOF`,
  );

  const pdf = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const chunk of chunks) {
    pdf.set(chunk, cursor);
    cursor += chunk.length;
  }

  return new Blob([pdf], { type: "application/pdf" });
}

export default function CustomerInvoicePage() {
  const { slug, id } = useParams();
  const router = useRouter();

  const [returnTo, setReturnTo] = useState(null);
  const [hasReturnParam, setHasReturnParam] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const printTriggered = useRef(false);
  const invoiceRef = useRef(null);
  const [sharingPdf, setSharingPdf] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const explicit = params.get("returnTo");
    setHasReturnParam(Boolean(explicit));
    setReturnTo(safeInvoiceReturnTo(explicit || document.referrer));
  }, []);

  const handleBack = () => {
    if (hasReturnParam || window.history.length > 1) {
      router.back();
      return;
    }

    if (returnTo) router.push(returnTo);
  };

  const backButton = returnTo ? (
    <div className="no-print mx-auto w-full max-w-[420px]">
      <BackLink onClick={handleBack}>Back</BackLink>
    </div>
  ) : null;

  const shareInvoice = async () => {
    const receipt = invoiceRef.current;
    if (!receipt || sharingPdf) return;

    setSharingPdf(true);

    try {
      await document.fonts.ready;
      let imageData;
      let imageWidth;
      let imageHeight;
      const receiptWidth = (80 * 96) / 25.4;

      const validateCapture = (canvas) => {
        const context = canvas.getContext("2d", {
          willReadFrequently: true,
        });
        if (!context) {
          throw new Error("Unable to verify the rendered invoice.");
        }
        const { data: pixels } = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const rgb = new Uint8Array(canvas.width * canvas.height * 3);
        let darkPixelCount = 0;
        for (
          let pixel = 0, source = 0, target = 0;
          pixel < canvas.width * canvas.height;
          pixel += 1, source += 4, target += 3
        ) {
          rgb[target] = pixels[source];
          rgb[target + 1] = pixels[source + 1];
          rgb[target + 2] = pixels[source + 2];
          if (pixel % 16 !== 0) continue;

          if (
            pixels[source] < 80 &&
            pixels[source + 1] < 80 &&
            pixels[source + 2] < 80
          ) {
            darkPixelCount += 1;
          }
        }
        if (darkPixelCount < 20) {
          throw new Error("The rendered invoice appears blank.");
        }

        return {
          rgb,
          width: canvas.width,
          height: canvas.height,
        };
      };

      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(receipt, {
        backgroundColor: "#ffffff",
        imageTimeout: 15000,
        logging: false,
        onclone: (clonedDocument) => {
          const receiptClone = clonedDocument.querySelector(".invoice-sheet");
          const pdfStyles = clonedDocument.createElement("style");
          pdfStyles.textContent = `
            .invoice-sheet {
              box-sizing: border-box !important;
              width: ${receiptWidth}px !important;
              min-width: ${receiptWidth}px !important;
              max-width: ${receiptWidth}px !important;
              overflow: hidden !important;
            }
            .invoice-sheet * { box-sizing: border-box !important; }
            .invoice-sheet .flex.justify-between {
              width: 100% !important;
              min-width: 0 !important;
            }
            .invoice-sheet .flex.justify-between > span:first-child,
            .invoice-sheet .flex.justify-between > div:first-child {
              flex: 1 1 0% !important;
              min-width: 0 !important;
              max-width: none !important;
              overflow-wrap: anywhere !important;
              word-break: break-word !important;
              white-space: normal !important;
            }
            .invoice-sheet .flex.justify-between > span:last-child,
            .invoice-sheet .flex.justify-between > div:last-child {
              flex: 0 1 48% !important;
              min-width: 0 !important;
              max-width: 48% !important;
              overflow-wrap: anywhere !important;
              word-break: break-word !important;
              white-space: normal !important;
              text-align: right !important;
            }
            .invoice-sheet table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .invoice-sheet th,
            .invoice-sheet td {
              min-width: 0 !important;
              overflow-wrap: anywhere !important;
              word-break: break-word !important;
            }
          `;
          receiptClone?.prepend(pdfStyles);
        },
        scale: 4,
        useCORS: true,
      });
      ({
        rgb: imageData,
        width: imageWidth,
        height: imageHeight,
      } = validateCapture(canvas));

      const pdf = await makePdfFromRgb(imageData, imageWidth, imageHeight);
      const invoiceNumber = String(data?.invoice?.number || "invoice").replace(
        /[^a-z0-9_-]/gi,
        "-",
      );
      const filename = `invoice-${invoiceNumber}.pdf`;
      const file = new File([pdf], filename, { type: "application/pdf" });
      const shareData = {
        files: [file],
        title: `Invoice ${data?.invoice?.number || ""}`.trim(),
        text: `Invoice from ${data?.tenant?.name || "our business"}`,
      };

      let canShareFile = false;
      try {
        canShareFile =
          typeof navigator.share === "function" &&
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: shareData.files });
      } catch (shareCapabilityError) {
        console.warn(
          "Could not check PDF sharing support:",
          shareCapabilityError,
        );
      }

      if (canShareFile) {
        try {
          await navigator.share(shareData);
          return;
        } catch (shareError) {
          if (shareError.name === "AbortError") return;
          console.error("Sharing invoice PDF failed:", shareError);
        }
      }

      const downloadUrl = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
      toast.success(
        "PDF downloaded. File sharing is not supported here; share the downloaded PDF from your device.",
      );
    } catch (shareError) {
      console.error("Could not create or share invoice PDF:", shareError);
      toast.error("Unable to prepare the invoice PDF. Please try again.");
    } finally {
      setSharingPdf(false);
    }
  };

  useEffect(() => {
    if (!slug || !id) return;

    const url = new URL(window.location.href);

    const key = url.searchParams.get("key") || "";

    fetch(`/api/tenant/${slug}/invoice/${id}?key=${encodeURIComponent(key)}`)
      .then(async (r) => {
        const payload = await r.json();

        if (!r.ok) throw new Error(payload.error || "Failed to load invoice");

        return payload;
      })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug, id]);

  /*
   * ?print=1 - opened by the dashboard Print button as a fallback when
   * no direct printer is connected. Waits for the invoice data, then
   * opens the print dialog once.
   */
  useEffect(() => {
    if (printTriggered.current || loading || !data) return;

    const params = new URL(window.location.href).searchParams;

    if (params.get("print") !== "1") return;

    printTriggered.current = true;

    const timer = setTimeout(() => window.print(), 250);

    return () => clearTimeout(timer);
  }, [loading, data]);

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-neutral-100 p-4">
        {backButton}
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-neutral-100 p-4">
        {backButton}
        <div className="rounded-2xl bg-white p-8 text-center shadow">
          <XCircle className="mx-auto h-10 w-10 text-red-400" />
          <p className="mt-3 text-sm font-medium">
            {error || "Invoice not found"}
          </p>
        </div>
      </main>
    );
  }

  const { invoice, tenant, settlement } = data;

  const itemQuantity = billableItems(invoice.items).reduce(
    (sum, item) => sum + Number(item.qty || 0),
    0,
  );
  const itemCount = billableItems(invoice.items).length;
  const walletDeducted = Number(settlement?.wallet?.deducted || 0);
  const membershipDeducted = Number(settlement?.membership?.deducted || 0);
  const separatelyPaid = Number(settlement?.paymentAmount || 0);
  const onAccount = Number(settlement?.outstanding?.onAccount || 0);
  const duesCleared = Number(settlement?.outstanding?.duesCollected || 0);
  const customerOwes = Number(settlement?.outstanding?.customerBalance || 0);

  /*
   * The invoice link is the one shareable URL customers keep, so the Pay Now
   * button lives here too. It disappears once the business marks the order
   * paid (or if the UPI ID has not been configured yet).
   */
  const upiPayment = getUpiPaymentForOrder(tenant, {
    id: invoice.orderId,
    status: invoice.status === "cancelled" ? "cancelled" : undefined,
    total: invoice.total,
    pointsRedeemed: settlement?.loyalty?.pointsRedeemed,
    discount: settlement?.loyalty?.pointsValue,
    paymentAmount: settlement?.paymentAmount,
    walletApplied: walletDeducted,
    membershipWalletPaid: membershipDeducted,
    paymentStatus: settlement?.paymentStatus,
  });

  return (
    <main className="min-h-screen bg-neutral-800 px-3 py-6 font-mono text-neutral-900 print:bg-white print:px-0 print:py-0">
      <style>{`
        @media print {
          @page { margin: 5mm; }
          body { background: white !important; padding: 0 !important; }
          .no-print { display: none !important; }
          .invoice-sheet {
            box-shadow: none !important;
            border: 1px solid #111827 !important;
            border-radius: 0 !important;
            margin: 0 auto !important;
            max-width: 80mm !important;
            width: 80mm !important;
          }
          .invoice-sheet,
          .invoice-sheet * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
        .receipt-perforation {
          background: linear-gradient(135deg, transparent 5px, #fff 5px),
                      linear-gradient(-135deg, transparent 5px, #fff 5px);
          background-size: 10px 10px;
          background-repeat: repeat-x;
        }
        .invoice-sheet .flex.justify-between > span {
          min-width: 0;
        }
        .invoice-sheet .flex.justify-between > span:first-child {
          flex: 1 1 0%;
          overflow-wrap: anywhere;
        }
        .invoice-sheet .flex.justify-between > span:last-child {
          max-width: 55%;
          overflow-wrap: anywhere;
        }
      `}</style>

      {backButton}
      {upiPayment && (
        <div className="no-print mx-auto mb-3 w-full max-w-[420px]">
          <UpiPayButton
            payment={upiPayment}
            label={`Pay Now · ${inr(upiPayment.amount)}`}
            size="lg"
            className="w-full border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
          />
        </div>
      )}

      <div className="no-print mx-auto mb-4 grid w-full max-w-[420px] grid-cols-2 gap-2">
        <Button
          onClick={() => window.print()}
          className="w-full bg-neutral-950 hover:bg-neutral-700"
        >
          <Printer className="mr-2 h-4 w-4" />
          Print Invoice
        </Button>

        <Button
          onClick={shareInvoice}
          disabled={sharingPdf}
          variant="outline"
          className="w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          {sharingPdf ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Share2 className="mr-2 h-4 w-4" />
          )}
          {sharingPdf ? "Preparing PDF…" : "Share Invoice PDF"}
        </Button>
      </div>
      <p className="no-print mx-auto mb-3 max-w-[420px] text-center font-sans text-xs text-neutral-300">
        For a receipt printer, select the connected 80 mm printer in the print
        dialog.
      </p>

      <div className="receipt-perforation mx-auto h-2.5 w-full max-w-[80mm]" />
      <article
        ref={invoiceRef}
        className="invoice-sheet mx-auto w-full max-w-[80mm] border-x border-neutral-300 bg-white px-4 py-5 text-[11px] leading-relaxed shadow-2xl print:shadow-none"
      >
        <header className="border-b-2 border-dashed border-neutral-900 pb-3 pt-1 text-center">
          <h1 className="font-sans text-base font-black uppercase tracking-tight text-neutral-950">
            {tenant?.name || "Invoice"}
          </h1>
          {tenant?.address && (
            <p className="mx-auto mt-1 max-w-[340px] text-[10px] leading-snug text-neutral-600">
              {tenant.address}
            </p>
          )}
          {tenant?.tagline && (
            <p className="mt-1 text-[10px] font-semibold text-neutral-700">
              {tenant.tagline}
            </p>
          )}
          {tenant?.phone && (
            <p className="mt-1 text-[10px] text-neutral-700">
              Phone: {tenant.phone}
            </p>
          )}
          {tenant?.whatsappNumber && tenant.whatsappNumber !== tenant.phone && (
            <p className="text-[10px] text-neutral-700">
              WhatsApp: {tenant.whatsappNumber}
            </p>
          )}
          {/* {tenant?.email && (
            <p className="text-[10px] text-neutral-700">{tenant.email}</p>
          }) */}

          <div className="invoice-tax-label mx-auto mt-2 table border-2 border-neutral-900 bg-neutral-50 px-3 py-0.5 text-center font-sans text-[10px] font-black uppercase tracking-widest">
            Tax Invoice
          </div>
        </header>

        <section className="space-y-1 border-b-2 border-dashed border-neutral-800 py-2 font-mono text-[10px]">
          <div className="flex justify-between gap-3">
            <span className="text-neutral-600">INVOICE NO:</span>
            <span className="text-right font-bold text-neutral-950">
              {invoice.number}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-neutral-600">DATE:</span>
            <span className="text-right font-bold text-neutral-950">
              {invoice.issuedAt
                ? new Date(invoice.issuedAt).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "-"}
            </span>
          </div>
          <div className="flex justify-between gap-3 border-t border-dotted border-neutral-300 pt-1">
            <span className="text-neutral-600">CUSTOMER:</span>
            <span className="text-right font-bold uppercase text-neutral-950">
              {invoice.customer?.name || "Customer"}
            </span>
          </div>
          {invoice.customer?.phone && (
            <div className="flex justify-between gap-3">
              <span className="text-neutral-600">PHONE:</span>
              <span className="text-right font-bold text-neutral-950">
                {invoice.customer.phone}
              </span>
            </div>
          )}
          {/* {invoice.customer?.email && (
            <div className="flex justify-between gap-3">
              <span className="text-neutral-600">EMAIL:</span>
              <span className="break-all text-right text-neutral-800">
                {invoice.customer.email}
              </span>
            </div>
          }) */}

          {invoice.customer?.address && (
            <div className="flex justify-between gap-3">
              <span className="shrink-0 text-neutral-600">ADDRESS:</span>
              <span className="text-right text-neutral-800">
                {invoice.customer.address}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <span className="text-neutral-600">ORDER TYPE:</span>
            <span className="text-right font-bold uppercase text-neutral-950">
              {String(invoice.mode || "Order").replaceAll("_", " ")}
            </span>
          </div>
        </section>

        <table className="mt-2 w-full table-fixed border-collapse font-mono text-[10px]">
          <thead>
            <tr className="border-b-2 border-neutral-950 text-left font-sans font-black uppercase text-neutral-950">
              <th className="w-[40%] py-1">Item / Service</th>
              <th className="w-[16%] py-1 text-center">Qty</th>
              <th className="w-[22%] py-1 text-right">Rate</th>
              <th className="w-[22%] py-1 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-neutral-300">
            {billableItems(invoice.items).map((item, index) => (
              <tr key={index}>
                <td className="break-words py-2 pr-1 font-sans font-bold text-neutral-950">
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {item.name}

                    <ProductLabelMarker t={tenant} value={item.diet} />
                  </span>
                </td>
                <td className="py-2 text-center font-semibold">{item.qty}</td>
                <td className="py-2 text-right text-neutral-700">
                  {inr(item.unitPrice)}
                </td>
                <td className="py-2 text-right font-bold text-neutral-950">
                  {inr(Number(item.unitPrice || 0) * Number(item.qty || 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="space-y-1 border-t-2 border-neutral-950 pt-2 font-mono text-[10px]">
          <div className="flex justify-between text-neutral-700">
            <span>
              SUBTOTAL ({itemCount} {itemCount === 1 ? "ITEM" : "ITEMS"} /{" "}
              {itemQuantity} QTY):
            </span>
            <span>{inr(invoice.subtotal)}</span>
          </div>
          {Number(invoice.deliveryFee) > 0 && (
            <div className="flex justify-between text-neutral-700">
              <span>DELIVERY:</span>
              <span>{inr(invoice.deliveryFee)}</span>
            </div>
          )}
          {Number(invoice.discount) > 0 && (
            <div className="flex justify-between font-bold text-neutral-900">
              <span>DISCOUNT:</span>
              <span>-{inr(invoice.discount)}</span>
            </div>
          )}
          {Number(invoice.membershipDiscount) > 0 && (
            <div className="flex justify-between pl-2 text-[9px] text-neutral-600">
              <span>Membership discount:</span>
              <span>{inr(invoice.membershipDiscount)}</span>
            </div>
          )}
          {Number(invoice.manualDiscount) > 0 && (
            <div className="flex justify-between pl-2 text-[9px] text-neutral-600">
              <span>Manual discount:</span>
              <span>{inr(invoice.manualDiscount)}</span>
            </div>
          )}
          {Number(invoice.taxAmount) > 0 && (
            <div className="flex justify-between text-neutral-700">
              <span>GST ({Number(invoice.taxRate || 0)}%):</span>
              <span>{inr(invoice.taxAmount)}</span>
            </div>
          )}
        </section>

        <section className="mt-2.5 flex items-center justify-between border-y-2 border-neutral-950 bg-neutral-50 px-2 py-2.5">
          <div>
            <div className="font-sans text-xs font-black uppercase tracking-wide text-neutral-950">
              Total
            </div>
            <div className="font-mono text-[9px] text-neutral-600">
              {invoice.status === "issued"
                ? "INVOICE ISSUED"
                : "INVOICE CANCELLED"}
            </div>
          </div>
          <div className="text-right font-sans text-2xl font-black tracking-tight text-neutral-950">
            {inr(invoice.total)}
          </div>
        </section>

        <section className="mt-2 space-y-1 border border-dashed border-neutral-400 bg-neutral-50/70 p-2 font-mono text-[9px]">
          <div className="border-b border-dashed border-neutral-400 pb-1 font-sans text-[10px] font-black uppercase tracking-wide text-neutral-950">
            Payment &amp; balance details
          </div>
          <div className="flex justify-between gap-2 text-neutral-700">
            <span>PAYMENT SOURCE:</span>
            <span className="text-right font-bold uppercase text-neutral-950">
              {settlement?.paymentStatusLabel === "Outstanding"
                ? "on account"
                : String(settlement?.paymentSource || "external").replaceAll(
                    "_",
                    " ",
                  )}
            </span>
          </div>
          {settlement?.paymentType && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>PAYMENT METHOD:</span>
              <span className="text-right font-bold uppercase text-neutral-950">
                {String(settlement.paymentType).replaceAll("_", " ")}
              </span>
            </div>
          )}
          {settlement?.paymentStatus && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>PAYMENT STATUS:</span>
              <span className="text-right font-bold uppercase text-neutral-950">
                {settlement.paymentStatusLabel || settlement.paymentStatus}
              </span>
            </div>
          )}
          {(invoice.payments || [])
            .filter((payment) => payment.method !== "outstanding")
            .map((payment, index) => (
            <div
              key={`${payment.method}-${index}`}
              className="flex justify-between gap-2 text-neutral-700"
            >
              <span>{String(payment.method || "payment").toUpperCase()}:</span>
              <span className="font-bold text-neutral-950">
                {inr(payment.amount)}
              </span>
            </div>
          ))}
          {onAccount > 0 && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>ON ACCOUNT (OUTSTANDING):</span>
              <span className="font-bold text-neutral-950">{inr(onAccount)}</span>
            </div>
          )}
          {duesCleared > 0 && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>PREVIOUS OUTSTANDING CLEARED:</span>
              <span className="font-bold text-neutral-950">{inr(duesCleared)}</span>
            </div>
          )}
          {(onAccount > 0 || duesCleared > 0 || customerOwes > 0) && (
            <div className="flex justify-between gap-2 border-t border-dotted border-neutral-300 pt-1 font-bold text-neutral-950">
              <span>CUSTOMER OUTSTANDING BALANCE:</span>
              <span>{inr(customerOwes)}</span>
            </div>
          )}
          {(invoice.payments || []).map((payment, index) =>
            Number(payment.tendered || 0) > 0 ? (
              <div
                key={`tender-${index}`}
                className="flex justify-between gap-2 pl-2 text-[9px] text-neutral-600"
              >
                <span>
                  Tendered / change ({String(payment.method || "cash")}):
                </span>
                <span>
                  {inr(payment.tendered)} / {inr(payment.change)}
                </span>
              </div>
            ) : null,
          )}
          {walletDeducted > 0 &&
            settlement?.wallet?.previousBalance !== null &&
            settlement?.wallet?.previousBalance !== undefined && (
              <div className="flex justify-between gap-2 text-neutral-700">
                <span>PREVIOUS WALLET BALANCE:</span>
                <span className="font-semibold text-neutral-950">
                  {inr(settlement.wallet.previousBalance)}
                </span>
              </div>
            )}
          {walletDeducted > 0 && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>DEDUCTED FROM WALLET:</span>
              <span className="font-bold text-neutral-950">
                {inr(walletDeducted)}
              </span>
            </div>
          )}
          {settlement?.wallet?.balanceRemaining !== null &&
            settlement?.wallet?.balanceRemaining !== undefined && (
              <div className="flex justify-between gap-2 border-t border-dotted border-neutral-300 pt-1 font-bold text-neutral-950">
                <span>
                  {walletDeducted > 0
                    ? "REMAINING WALLET BALANCE:"
                    : "CURRENT WALLET BALANCE:"}
                </span>
                <span>{inr(settlement.wallet.balanceRemaining)}</span>
              </div>
            )}
          {(membershipDeducted > 0 ||
            Number(settlement?.membership?.discount || 0) > 0 ||
            settlement?.membership?.planName) && (
            <>
              {settlement?.membership?.planName && (
                <div className="flex justify-between gap-2 text-neutral-700">
                  <span>MEMBERSHIP PLAN:</span>
                  <span className="text-right font-bold text-neutral-950">
                    {settlement.membership.planName}
                  </span>
                </div>
              )}
              {settlement?.membership?.balanceBefore !== null &&
                settlement?.membership?.balanceBefore !== undefined && (
                  <div className="flex justify-between gap-2 text-neutral-700">
                    <span>PREVIOUS MEMBERSHIP BALANCE:</span>
                    <span className="font-semibold text-neutral-950">
                      {inr(settlement.membership.balanceBefore)}
                    </span>
                  </div>
                )}
              {membershipDeducted > 0 && (
                <div className="flex justify-between gap-2 text-neutral-700">
                  <span>DEDUCTED FROM MEMBERSHIP:</span>
                  <span className="font-bold text-neutral-950">
                    {inr(membershipDeducted)}
                  </span>
                </div>
              )}
              {Number(settlement?.membership?.discount || 0) > 0 && (
                <div className="flex justify-between gap-2 text-neutral-700">
                  <span>MEMBERSHIP DISCOUNT:</span>
                  <span className="font-bold text-neutral-950">
                    {inr(settlement.membership.discount)}
                  </span>
                </div>
              )}
              {settlement?.membership?.balanceRemaining !== null &&
                settlement?.membership?.balanceRemaining !== undefined && (
                  <div className="flex justify-between gap-2 border-t border-dotted border-neutral-300 pt-1 font-bold text-neutral-950">
                    <span>MEMBERSHIP CREDIT LEFT:</span>
                    <span>{inr(settlement.membership.balanceRemaining)}</span>
                  </div>
                )}
            </>
          )}
          {Number(settlement?.loyalty?.pointsRedeemed || 0) > 0 && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>POINTS REDEEMED ({settlement.loyalty.pointsRedeemed} Pts):</span>
              <span className="font-bold text-neutral-950">
                -{inr(settlement.loyalty.pointsValue)}
              </span>
            </div>
          )}
          {settlement?.loyalty?.pointsBalance !== null &&
            settlement?.loyalty?.pointsBalance !== undefined && (
              <div className="flex justify-between gap-2 border-t border-dotted border-neutral-300 pt-1 text-neutral-700">
                <span>LOYALTY POINTS EARNED:</span>
                <span className="text-right font-bold text-neutral-950">
                  {settlement.loyalty.pointsEarned} Pts (Bal:{" "}
                  {settlement.loyalty.pointsBalance} Pts)
                </span>
              </div>
            )}
          {settlement?.loyalty?.lifetimeVisits !== null &&
            settlement?.loyalty?.lifetimeVisits !== undefined && (
              <div className="flex justify-between gap-2 text-neutral-700">
                <span>TOTAL LIFETIME VISITS:</span>
                <span className="font-semibold text-neutral-950">
                  {settlement.loyalty.lifetimeVisits} Visits
                </span>
              </div>
            )}
          {settlement?.loyalty?.lastVisitAt && (
            <div className="flex justify-between gap-2 text-neutral-700">
              <span>LAST VISIT RECORDED:</span>
              <span className="text-right text-neutral-800">
                {formatDateTime(settlement.loyalty.lastVisitAt)}
              </span>
            </div>
          )}
          {separatelyPaid > 0 && (
            <div className="flex justify-between gap-2 border-t border-dotted border-neutral-300 pt-1 text-neutral-700">
              <span>PAID BY OTHER METHOD:</span>
              <span className="font-bold text-neutral-950">
                {inr(separatelyPaid)}
              </span>
            </div>
          )}
        </section>

        <footer className="mt-3 text-center font-mono text-[10px] text-neutral-700">
          <div className="mt-2 space-y-1 border-t-2 border-dashed border-neutral-900 pt-2">
            <p className="font-sans text-[10px] font-black uppercase tracking-wide text-neutral-950">
              Thank you for choosing {tenant?.name || "our business"}!
            </p>
            <p className="text-[9px] text-neutral-800">
              Have a wonderful day &amp; see you soon.
            </p>
            <p className="pt-1 text-[8px] leading-snug text-neutral-500">
              Goods &amp; services once rendered cannot be refunded.
              <br />
              Wallet balance is non-transferable &amp; non-refundable.
            </p>
            <p className="pt-1 text-[8px] leading-snug text-neutral-500">
              *** COMPUTER GENERATED TAX INVOICE ***
              <br />
              NO PHYSICAL SIGNATURE REQUIRED
            </p>
            <p className="pt-1 text-[8px] text-neutral-400">
              Invoice {invoice.number} &bull; Printed:{" "}
              {formatDateTime(new Date())}
            </p>
          </div>
        </footer>
      </article>
      <div className="receipt-perforation mx-auto h-2.5 w-full max-w-[80mm]" />
    </main>
  );
}

"use client";

import { useMemo } from "react";
import { qrRows, upiPayUri } from "@/lib/printing/upi-qr";

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const day = (value) =>
  value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";

/* The business logo at the top of the invoice page. */
export function InvoiceLogo({ invoice }) {
  const url = invoice?.seller?.logoUrl;

  if (!url) return null;

  return <img src={url} alt="" className="mx-auto mb-2 max-h-14 max-w-[60%] object-contain" />;
}

/* A UPI QR as an inline SVG, so it prints sharply at any size. */
function UpiQr({ link }) {
  const rows = useMemo(() => qrRows(link), [link]);

  if (!rows) return null;

  const size = rows.length;

  return (
    <svg viewBox={`-1 -1 ${size + 2} ${size + 2}`} className="mx-auto h-32 w-32" shapeRendering="crispEdges" role="img" aria-label="UPI payment QR code">
      <rect x="-1" y="-1" width={size + 2} height={size + 2} fill="#fff" />
      {rows.map((row, r) =>
        row.map((dark, c) => (dark ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#000" /> : null)),
      )}
    </svg>
  );
}

/* What is still to pay, how to pay it (UPI QR, bank transfer) and by when. */
export function InvoicePayBlock({ invoice }) {
  const seller = invoice?.seller || {};
  const pay = invoice?.payment || {};
  const due = Number(pay.due) > 0.005 && invoice?.status === "issued" ? Number(pay.due) : 0;
  const bank = seller.bank || {};
  const bankLines = [
    bank.accountName && ["Account name", bank.accountName],
    bank.accountNumber && ["Account no", bank.accountNumber],
    bank.ifsc && ["IFSC", bank.ifsc],
    bank.bankName && ["Bank", bank.bankName],
  ].filter(Boolean);
  const link =
    due > 0 && seller.showUpiQr && seller.upiId
      ? upiPayUri({ upiId: seller.upiId, name: seller.upiName || seller.tradeName || seller.name, amount: due, note: invoice.number })
      : "";

  if (!due && !bankLines.length) return null;

  return (
    <section className="space-y-2 border-b-2 border-dashed border-neutral-800 py-2 font-mono text-[10px]" aria-label="Payment">
      {due > 0 && (
        <div>
          <div className="flex justify-between gap-3 text-[11px] font-black text-neutral-950">
            <span>BALANCE DUE</span>
            <span>{money(due)}</span>
          </div>
          {pay.dueDate && (
            <p className={pay.overdue ? "font-bold text-red-700" : "text-neutral-700"}>
              Due by {day(pay.dueDate)}
              {pay.overdue ? ` (${pay.daysOverdue} days overdue)` : ""}
            </p>
          )}
        </div>
      )}

      {link && (
        <div className="text-center">
          <p className="mb-1 text-[9px] font-bold uppercase tracking-wide text-neutral-600">Scan to pay</p>
          <UpiQr link={link} />
          <p className="mt-0.5 text-[9px] text-neutral-600">{seller.upiId}</p>
        </div>
      )}

      {bankLines.length > 0 && (
        <div>
          <p className="mb-0.5 text-[9px] font-bold uppercase tracking-wide text-neutral-600">Bank transfer</p>
          {bankLines.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <span className="text-neutral-600">{label}</span>
              <span className="text-right font-bold text-neutral-950">{value}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

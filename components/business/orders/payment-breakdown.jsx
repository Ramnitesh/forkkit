import { getOrderBill } from "@/lib/payments/order-bill";
import { inr } from "./format";

/* Under a row's payment badge: what made up a part or split payment. */
export default function PaymentBreakdown({ order }) {
  if (String(order.status || "").toLowerCase() === "cancelled") return null;

  const bill = getOrderBill(order);
  const paid = bill.payments.filter((line) => line.key !== "points");
  const due = paid.length ? bill.amountDue : 0;

  if (paid.length < 2 && !due) return null;

  return (
    <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
      {paid.map((line) => (
        <span key={line.key} className="block">
          {line.label.replace(/^Paid (by|from) /, "")} {inr(line.amount)}
        </span>
      ))}
      {due > 0 && <span className="block font-semibold text-danger">Due {inr(due)}</span>}
    </span>
  );
}

import { getDb } from "@/lib/core/mongodb";
import { withTransaction } from "@/lib/core/transaction.mjs";
import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";
import { moveCustomerOutstanding } from "@/lib/payments/customer-outstanding";

const METHODS = new Set(["cash", "upi", "card", "other"]);

/**
 * POST /api/business/customers/:id/outstanding
 *
 * Takes money from a customer against what they owe, outside a bill: the
 * customer details page. Collecting with a bill goes through the order's
 * payment instead. Never takes more than the customer owes right now.
 */
export async function POST(request, { params }) {
  const { user, error } = await requirePermission(request, ["orders", "customers"]);
  if (error) return error;

  const { id } = await params;
  if (!id) return err("Customer id is required", 400);

  let body;
  try {
    body = await request.json();
  } catch {
    return err("Invalid request body", 400);
  }
  const invalid = refuseBody(privateBodies.customerOutstanding, body);
  if (invalid) return invalid;

  const amount = Math.round(Number(body?.amount) * 100) / 100;
  const method = String(body?.method || "").trim().toLowerCase();

  if (!Number.isFinite(amount) || amount <= 0) {
    return err("Enter an amount greater than zero", 400);
  }
  if (!METHODS.has(method)) {
    return err("Choose cash, UPI, card or other", 400);
  }

  try {
    const balance = await withTransaction(getDb(), (client) =>
      moveCustomerOutstanding(client, {
        tenantId: user.tenantId,
        customerId: String(id),
        delta: -amount,
        clearing: amount,
        kind: "collected",
        method,
        note: body?.note,
        userId: user.userId,
      }),
    );

    return json({ success: true, outstandingAmount: balance });
  } catch (caught) {
    if (caught.status) return err(caught.message, caught.status);
    console.error("Outstanding collection failed:", caught);
    return err("Could not record the payment", 500);
  }
}

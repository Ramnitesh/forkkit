import { ensureSchema, getDb } from "@/lib/core/mongodb";

import { json, err, refuseBody } from "@/api/_lib/helpers";
import { requirePermission } from "@/api/_lib/auth";
import { normalizeOrderItems } from "@/lib/orders/order-items";
import { normalizeReturnStatus } from "@/lib/business/return-settings";
import { getStaffRecordScope } from "@/lib/auth/staff-access";
import { privateBodies } from "@/lib/core/private-body-schemas.mjs";

/*
 * PATCH /api/business/returns/:id
 *
 * The one thing the business does with a return request: decide it. Status
 * moves from `requested` to approved / rejected (and later completed), with an
 * optional note the customer sees on their order page. Scoped by tenant so a
 * request from another store can never be touched.
 */
export async function PATCH(request, { params }) {
  const { user, error } = await requirePermission(request, "orders", "write");

  if (error) return error;

  try {
    await ensureSchema();

    const db = getDb();

    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const invalid = refuseBody(privateBodies.returnReview, body);
    if (invalid) return invalid;

    const status = normalizeReturnStatus(body.status);

    if (!status) {
      return err("Choose a valid return status", 400);
    }

    const resolutionNote = String(body.resolutionNote || "")
      .trim()
      .slice(0, 1000);

    /*
     * A scoped staff user may only decide returns attached to their own
     * assigned orders. The EXISTS is part of the UPDATE predicate, so a
     * direct API call cannot widen the scope by guessing a return id.
     */
    const staffScopeId = await getStaffRecordScope(user);

    const { rows } = await db.query(
      `
        UPDATE return_requests
        SET
          status = $1,
          "resolutionNote" = $2,
          "updatedAt" = $3
        WHERE id = $4
          AND "tenantId" = $5
          AND (
            $6::text IS NULL
            OR EXISTS (
              SELECT 1
              FROM orders o
              WHERE o.id = return_requests."orderId"
                AND o."tenantId" = return_requests."tenantId"
                AND o."assignedStaffId" = $6
            )
          )
        RETURNING
          id,
          "orderId",
          status,
          reason,
          note,
          "resolutionNote",
          items,
          "createdAt",
          "updatedAt"
      `,
      [
        status,
        resolutionNote || null,
        new Date().toISOString(),
        id,
        user.tenantId,
        staffScopeId,
      ],
    );

    const updated = rows[0];

    if (!updated) {
      return err("Return request not found", 404);
    }

    return json({
      success: true,
      request: { ...updated, items: normalizeOrderItems(updated.items) },
    });
  } catch (e) {
    console.error("Business return update error:", e);

    return err("Failed to update the return request", 500);
  }
}

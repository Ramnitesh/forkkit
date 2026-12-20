"use client";

/*
 * Held items from any business page: the same list the POS shows, without opening the POS.
 * Recalling one goes to the POS, which opens it there; the x takes one off the list right here.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HeldOrdersDialog } from "@/components/pos/shared/dialogs/held-orders-dialog";
import { ConfirmDialog } from "@/components/pos/shared/dialogs/confirm-dialog";
import { refreshHeldOrders } from "@/lib/pos/api";
import { readHeldIds, readLocalHeld, writeHeldIds, writeLocalHeld } from "@/lib/pos/local-held";
import { resolveOrderStatusSettings } from "@/lib/orders/order-status-config";

export default function HeldItemsModal({ open, onOpenChange, tenant, tenantId }) {
  const router = useRouter();
  /* The register's own confirmation (a Radix dialog), so it stacks above this one and is clickable. */
  const [pending, setPending] = useState(null);
  const [orders, setOrders] = useState([]);

  const load = useCallback(async () => {
    const local = readLocalHeld(tenantId);
    const ids = new Set(readHeldIds(tenantId));
    setOrders(local);
    try {
      const pending = await refreshHeldOrders();
      setOrders([...local, ...pending.filter((order) => ids.has(String(order.id)))]);
    } catch {
      /* The drafts on this device still show. */
    }
  }, [tenantId]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const recall = (order) => {
    onOpenChange(false);
    router.push(`/business/orders?view=pos&recallHeld=${encodeURIComponent(order.id)}`);
    return true;
  };

  /* The x only takes the item off this list (after a confirmation): a record stays as it is, a local draft is deleted. */
  const discard = (order) => {
    const draftOnly = Boolean(order.isLocal);
    setPending({
      title: draftOnly ? "Delete this draft?" : "Remove from held items?",
      description: draftOnly
        ? "It is only kept on this device and will be deleted."
        : `${order.token || "This item"} will be taken off the held list. The order itself is not cancelled.`,
      confirmLabel: draftOnly ? "Delete draft" : "Remove",
      onConfirm: () => {
        setPending(null);
        if (draftOnly) {
          writeLocalHeld(tenantId, readLocalHeld(tenantId).filter((entry) => entry.id !== order.id));
          toast.success("Draft deleted");
        } else {
          writeHeldIds(tenantId, readHeldIds(tenantId).filter((id) => id !== String(order.id)));
          toast.success("Removed from held items");
        }
        setOrders((current) => current.filter((item) => item.id !== order.id));
      },
    });
  };

  return (
    <>
      <HeldOrdersDialog
        open={open}
        onOpenChange={onOpenChange}
        orders={orders}
        statusConfig={resolveOrderStatusSettings(tenant)}
        onRecall={recall}
        onDiscard={discard}
      />
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(next) => {
          if (!next) setPending(null);
        }}
        title={pending?.title}
        description={pending?.description}
        confirmLabel={pending?.confirmLabel}
        onConfirm={pending?.onConfirm}
      />
    </>
  );
}

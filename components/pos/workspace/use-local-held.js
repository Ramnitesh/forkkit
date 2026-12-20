"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTenantStore } from "@/lib/business/tenant-store";
import { newLocalId, readHeldIds, readLocalHeld, writeHeldIds, writeLocalHeld } from "@/lib/pos/local-held";

/*
 * What Held items lists: the records the operator put on hold (their ids are remembered on this device)
 * plus unsaved bills kept on this device (see lib/pos/local-held.js). Pending records that were never
 * put on hold are not listed. `stashCurrentCart` sets the bill on screen aside; `restoreLocalHeld`
 * puts one back in the register.
 */
export function useLocalHeld({
  heldOrders,
  loading,
  visibleHeldOrders,
  cartRef,
  draftRef,
  mode,
  customer,
  manualDiscount,
  taxRate,
  posAddress,
  posSchedule,
  posNotes,
  pricing,
  clearCart,
  setCart,
  setManualDiscount,
  setTaxRate,
  setPosAddress,
  setPosSchedule,
  setPosNotes,
  setMobilePane,
  selectCustomer,
}) {
  /* The same id the header uses, so both read one set of held items. */
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const [localHeld, setLocalHeld] = useState([]);
  const [heldIds, setHeldIds] = useState([]);

  useEffect(() => {
    setLocalHeld(readLocalHeld(tenantId));
    setHeldIds(readHeldIds(tenantId));
  }, [tenantId]);

  const recentlyHeld = useRef(new Map());

  const markHeld = useCallback(
    (id) => {
      if (!id) return;
      recentlyHeld.current.set(String(id), Date.now());
      setHeldIds((current) => {
        const next = [String(id), ...current.filter((item) => item !== String(id))];
        writeHeldIds(tenantId, next);
        return next;
      });
    },
    [tenantId],
  );

  const unmarkHeld = useCallback(
    (id) => {
      setHeldIds((current) => {
        const next = current.filter((item) => item !== String(id));
        writeHeldIds(tenantId, next);
        return next;
      });
    },
    [tenantId],
  );

  /* Records that are no longer pending (paid, cancelled elsewhere) stop counting as held. */
  useEffect(() => {
    if (loading) return;
    const pending = new Set((heldOrders || []).map((order) => String(order.id)));
    setHeldIds((current) => {
      const next = current.filter(
        (id) => pending.has(id) || Date.now() - (recentlyHeld.current.get(id) || 0) < 15000,
      );
      if (next.length === current.length) return current;
      writeHeldIds(tenantId, next);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldOrders, loading]);

  /* Replaces the register's own list, which holds every pending record. */
  const heldList = useMemo(
    () => [...localHeld, ...(visibleHeldOrders || []).filter((order) => heldIds.includes(String(order.id)))],
    [localHeld, visibleHeldOrders, heldIds],
  );

  const commit = useCallback(
    (updater) => {
      setLocalHeld((current) => {
        const next = updater(current);
        writeLocalHeld(tenantId, next);
        return next;
      });
    },
    [tenantId],
  );

  /* Sets the bill on screen aside, if it has items and is not already saved as a record. */
  const stashCurrentCart = useCallback(
    ({ force = false } = {}) => {
      const lines = cartRef.current || [];
      if (!lines.length || (!force && draftRef.current?.id)) return false;

      commit((current) => [
        {
          id: newLocalId(),
          isLocal: true,
          createdAt: new Date().toISOString(),
          mode,
          customer: customer || null,
          items: lines,
          manualDiscount,
          taxRate,
          posAddress,
          posSchedule,
          posNotes,
          total: Number(pricing?.total || 0),
        },
        ...current,
      ]);
      return true;
    },
    [commit, cartRef, draftRef, mode, customer, manualDiscount, taxRate, posAddress, posSchedule, posNotes, pricing?.total],
  );

  const dropLocalHeld = useCallback((id) => commit((current) => current.filter((entry) => entry.id !== id)), [commit]);

  const restoreLocalHeld = useCallback(
    (entry) => {
      stashCurrentCart();
      dropLocalHeld(entry.id);
      clearCart(entry.mode);
      cartRef.current = entry.items;
      setCart(entry.items);
      setManualDiscount(Number(entry.manualDiscount || 0));
      setTaxRate(Number(entry.taxRate || 0));
      setPosAddress(entry.posAddress || "");
      setPosSchedule(entry.posSchedule || "");
      setPosNotes(entry.posNotes || "");
      if (entry.customer) selectCustomer(entry.customer);
      setMobilePane("cart");
    },
    [stashCurrentCart, dropLocalHeld, clearCart, cartRef, setCart, setManualDiscount, setTaxRate, setPosAddress, setPosSchedule, setPosNotes, selectCustomer, setMobilePane],
  );

  return { visibleHeldOrders: heldList, localHeld, markHeld, unmarkHeld, stashCurrentCart, dropLocalHeld, restoreLocalHeld };
}

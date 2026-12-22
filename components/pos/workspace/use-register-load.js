"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { loadPosBootstrap, apiJson } from "@/lib/pos/api";
import { cartLineFromOrderItem, firstImageUrl, cartLineFromResource } from "@/components/pos/shared/pos-utils";
import { getRecordKind } from "@/lib/auth/record-access";
import { hasSavedPrinter } from "@/lib/printing/printer-transport";
import {
  cartSnapshot,
  DEFAULT_TAX_RATE,
  toLocalInput,
  orderEditSnapshot,
} from "./helpers";

/* Loads the register and, when one is opened, the saved order. */
export function useRegisterLoad({
  setLoading,
  setLoadError,
  outletId,
  setTenant,
  setUser,
  setModules,
  modulesRef,
  setAccess,
  setProducts,
  setCategories,
  setResources,
  setHeldOrders,
  loadOrderId,
  setCart,
  markSavedCartSnapshot,
  setDraft,
  setAssignedStaffId,
  setMode,
  setManualDiscount,
  setTaxRate,
  setSplitPayments,
  setTender,
  setPaymentMode,
  setPosAddress,
  setPosSchedule,
  setPosNotes,
  setStatusNote,
  setPendingStatus,
  markSavedEditSnapshot,
  selectCustomer,
  setCustomer,
  setMembership,
  setWalletInfo,
  canAssignStaff,
  teamsEnabled,
  setStaffList,
  setPrinterReady,
  paymentMode,
  membership,
  setFullscreen,
}) {
  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError(null);

    loadPosBootstrap(outletId)
      .then(async (payload) => {
        if (!active) return;

        setTenant(payload.tenant);
        setUser(payload.me?.user || null);
        const enabledModules =
          payload.me?.business?.enabledModules ||
          payload.me?.tenant?.enabledModules ||
          [];

        setModules(enabledModules);
        modulesRef.current = enabledModules;
        setAccess(payload.access);
        setProducts(payload.products);
        setCategories(payload.categories);
        setResources(payload.resources || []);
        setHeldOrders(payload.heldOrders);

        if (loadOrderId) {
          try {
            const token =
              typeof window !== "undefined"
                ? localStorage.getItem("indocia-token")
                : null;
            const res = await fetch(`/api/business/orders/${loadOrderId}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!res.ok) {
              const body = await res.json().catch(() => ({}));

              if (active) {
                toast.error(body.error || "Could not open that order");
              }
            } else if (res.ok && active) {
              const data = await res.json();
              const order = data.order;
              if (order) {
                const items = Array.isArray(order.items) ? order.items : [];
                const nextCart = items.map(cartLineFromOrderItem);
                const productImageById = new Map(
                  (payload.products || []).map((product) => [
                    product.id,
                    firstImageUrl(product?.images),
                  ]),
                );
                for (const line of nextCart) {
                  if (!line.image && line.productId) {
                    line.image = productImageById.get(line.productId) || null;
                  }
                }
                const linkedResourceIds =
                  getRecordKind(order) === "booking"
                    ? [
                        ...(Array.isArray(order.resourceIds)
                          ? order.resourceIds
                          : []),
                        order.resourceId,
                      ].filter(Boolean)
                    : [];
                const storedResourceQuantities = {
                  ...(order.customer?.resourceQuantities || {}),
                  ...(order.resourceQuantities || {}),
                };

                const represented = new Set(
                  nextCart
                    .filter((item) => item._resource)
                    .map((item) => item.resourceId),
                );

                /*
                 * Records created before resource lines were stored as
                 * order items still carry their resource on the booking.
                 * Rebuild those lines so opening the record in the
                 * register preserves the link instead of clearing it.
                 */
                for (const resourceId of linkedResourceIds) {
                  if (represented.has(resourceId)) continue;

                  const resource = (payload.resources || []).find(
                    (item) => item.id === resourceId,
                  );

                  if (resource) {
                    nextCart.push({
                      ...cartLineFromResource(resource),
                      qty: Math.max(
                        1,
                        Math.floor(
                          Number(storedResourceQuantities[resourceId] || 1),
                        ),
                      ),
                    });
                    represented.add(resourceId);
                  }
                }

                setCart(nextCart);
                markSavedCartSnapshot(cartSnapshot(nextCart));
                setDraft(order);
                setAssignedStaffId(order.assignedStaffId || "");
                const savedMode =
                  order.mode ||
                  (getRecordKind(order) === "booking" ? "booking" : "dine-in");
                setMode(savedMode);
                setManualDiscount(Number(order.manualDiscount || 0));
                setTaxRate(Number(order.taxRate ?? DEFAULT_TAX_RATE));
                setSplitPayments([]);
                setTender("");
                setPaymentMode("cash");
                // Same as applyRecall: the order's own location, slot and
                // notes read back for editing.
                const savedAddress = order.customer?.address || "";
                const savedSchedule = toLocalInput(order.scheduledAt);
                const savedNotes = order.notes || "";
                const nextCustomer = order.customer
                  ? {
                      id: order.customerId || null,
                      ...order.customer,
                    }
                  : null;

                setPosAddress(savedAddress);
                setPosSchedule(savedSchedule);
                setPosNotes(savedNotes);
                setStatusNote(order.trackingNote || "");
                setPendingStatus(String(order.status || ""));
                markSavedEditSnapshot(
                  orderEditSnapshot({
                    mode: savedMode,
                    customer: nextCustomer,
                    posAddress: savedAddress,
                    posSchedule: savedSchedule,
                    posNotes: savedNotes,
                    manualDiscount: Number(order.manualDiscount || 0),
                    taxRate: Number(order.taxRate ?? DEFAULT_TAX_RATE),
                  }),
                );

                if (nextCustomer) {
                  // Route through selectCustomer so the wallet balance and
                  // membership credit are fetched too, not just the name.
                  selectCustomer(nextCustomer);
                } else {
                  setCustomer(null);
                  setMembership(null);
                  setWalletInfo(null);
                }
              }
            }
          } catch (error) {
            console.error("Failed to load order:", error);
          }
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [outletId, loadOrderId, markSavedCartSnapshot, markSavedEditSnapshot]);

  useEffect(() => {
    /* Everyone on a team-enabled store needs the names, to read who is tagged on a line. */
    if (!canAssignStaff && !teamsEnabled) {
      setStaffList([]);
      return;
    }

    let active = true;

    apiJson("/api/business/staff")
      .then((data) => {
        if (!active) return;

        setStaffList(
          Array.isArray(data.staff)
            ? data.staff.map((member) => ({
                id: member.id,
                name: member.name,
              }))
            : [],
        );
      })
      .catch(() => {
        if (active) setStaffList([]);
      });

    return () => {
      active = false;
    };
  }, [canAssignStaff, teamsEnabled]);

  useEffect(() => {
    setPrinterReady(hasSavedPrinter());
  }, []);

  useEffect(() => {
    if (paymentMode === "membership" && !membership) {
      setPaymentMode("cash");
    }
  }, [paymentMode, membership]);

  useEffect(() => {
    const handler = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);

    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  return {  };
}

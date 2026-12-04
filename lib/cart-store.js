"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createId } from "@/lib/id";

function sameCartSelection(left, right) {
  return (
    left.productId &&
    left.productId === right.productId &&
    (left.variantKey || left.variantLabel || null) ===
      (right.variantKey || right.variantLabel || null) &&
    (left.cakeMessage || null) === (right.cakeMessage || null) &&
    Number(left.unitPrice) === Number(right.unitPrice) &&
    JSON.stringify(left.addons || []) === JSON.stringify(right.addons || [])
  );
}

function mergeCartItems(items) {
  return items.reduce((merged, item) => {
    const index = merged.findIndex((existing) =>
      sameCartSelection(existing, item),
    );

    if (index === -1) {
      merged.push(item);
      return merged;
    }

    merged[index] = {
      ...merged[index],
      qty: Number(merged[index].qty || 0) + Number(item.qty || 0),
    };

    return merged;
  }, []);
}

export const useCart = create(
  persist(
    (set, get) => ({
      tenantSlug: null,
      items: [],
      setTenant: (slug) => {
        if (get().tenantSlug && get().tenantSlug !== slug)
          set({ items: [], tenantSlug: slug });
        else set({ tenantSlug: slug });
      },
      addItem: (item) =>
        set((state) => {
          const matchingItem = state.items.find((existing) =>
            sameCartSelection(existing, item),
          );

          if (matchingItem) {
            return {
              items: state.items.map((existing) =>
                existing.lineId === matchingItem.lineId
                  ? {
                      ...existing,
                      qty:
                        Number(existing.qty || 0) + Number(item.qty || 1),
                    }
                  : existing,
              ),
            };
          }

          return {
            items: [...state.items, { ...item, lineId: createId() }],
          };
        }),
      updateQty: (lineId, qty) =>
        set({
          items: get().items.map((i) =>
            i.lineId === lineId ? { ...i, qty: Math.max(1, qty) } : i,
          ),
        }),
      removeItem: (lineId) =>
        set({ items: get().items.filter((i) => i.lineId !== lineId) }),
      clear: () => set({ items: [] }),
    }),
    {
      name: "indocia-cart",
      merge: (persistedState, currentState) => {
        const persisted =
          persistedState && typeof persistedState === "object"
            ? persistedState
            : {};

        return {
          ...currentState,
          ...persisted,
          items: mergeCartItems(
            Array.isArray(persisted.items)
              ? persisted.items
              : currentState.items,
          ),
        };
      },
    },
  ),
);

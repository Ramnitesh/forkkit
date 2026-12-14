"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Package, Plus, Minus } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/** The price a product is added at: the discounted one when there is one. */
const priceOf = (product) =>
  product?.discountPrice != null
    ? Number(product.discountPrice)
    : Number(product?.price);

/**
 * Searchable catalog picker, with the quantity chosen here rather than
 * afterwards.
 *
 * Opens a dialog listing the tenant's products/services grouped by category.
 * Picking one stages it at the foot of the dialog with a quantity stepper and a
 * running line total; "Add" calls `onSelect(product, qty)`.
 *
 *
 * WHY THE QUANTITY LIVES HERE
 * --------------------------
 *
 * It used to be added at 1 and then corrected on the order line, which put
 * two editable numbers on the same fact in two places. The line was edited
 * after the fact and never re-checked, so a quantity typed on the order
 * disagreed with the one the owner meant when they picked the item - and the
 * price beside it had to stay read-only anyway, because it is the catalogue's
 * number and not the order's to change.
 *
 * So the choice is made once, where the choice is being made: you choose an
 * item *and* how many, and the line on the order is then a statement of what
 * was chosen rather than a form to be filled in.
 *
 *
 * WHY THE DIALOG STAYS OPEN
 * -------------------------
 *
 * An order is rarely one item, and closing after each add turns building a
 * four-line order into four open-search-close cycles. It stays open, the staged
 * item clears, and the row that was just added says so - so "did that go in?"
 * has a visible answer without closing anything.
 */

/** Guard on the stepper so a held-down button cannot reach an absurd figure. */
const MAX_QTY = 999;

export default function ServiceProductPicker({
  open,
  onOpenChange,
  products = [],
  categories = [],
  onSelect,
  title = "Add item",
  emptyText = "No items found.",
  messageLabel = "Message",
}) {
  const [query, setQuery] = useState("");

  /*
   * The item awaiting confirmation, and how many of it. Staged rather than
   * added on click so a mis-click costs a tap on Cancel, not an undo.
   */
  const [staged, setStaged] = useState(null);
  const [stagedQty, setStagedQty] = useState(1);

  /*
   * The variant option chosen per variant (keyed by variant id, or its index)
   * and the add-ons ticked, for the item currently staged.
   *
   * They are chosen here, where the item is chosen, for the same reason the
   * quantity is: the line on the order is a statement of what was sold, and an
   * option picked anywhere else would be a second, disagreeing answer to the
   * same question.
   */
  const [stagedVariantIdx, setStagedVariantIdx] = useState({});
  const [stagedAddons, setStagedAddons] = useState({});
  const [stagedMessage, setStagedMessage] = useState("");

  /*
   * Ids added during this visit, so each row can confirm itself. Reset with the
   * dialog - the next time it opens the order has usually been saved, and a
   * stale tick would be a lie.
   */
  const [addedIds, setAddedIds] = useState([]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setStaged(null);
      setStagedQty(1);
      setStagedVariantIdx({});
      setStagedAddons({});
      setStagedMessage("");
      setAddedIds([]);
    }
  }, [open]);

  /*
   * Stage a product, starting its variants on the first option and its add-ons
   * on none. A second pick is about a different item, so carrying the previous
   * one's choices over is exactly the mistake nobody would notice on the bill.
   */
  const stageProduct = (product) => {
    setStaged(product);
    setStagedQty(1);

    const initialVariants = {};

    (product.variants || []).forEach((variant, index) => {
      initialVariants[variant.id || `variant-${index}`] = 0;
    });

    setStagedVariantIdx(initialVariants);
    setStagedAddons({});
    setStagedMessage("");
  };

  const categoryName = useMemo(() => {
    const map = {};

    (categories || []).forEach((category) => {
      map[category.id] = category.name;
    });

    return map;
  }, [categories]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();

    const filtered = (products || []).filter((product) => {
      if (!q) return true;

      return String(product.name || "")
        .toLowerCase()
        .includes(q);
    });

    const byCategory = {};

    filtered.forEach((product) => {
      const key = categoryName[product.categoryId] || "Other";

      if (!byCategory[key]) {
        byCategory[key] = [];
      }

      byCategory[key].push(product);
    });

    return byCategory;
  }, [products, query, categoryName]);

  const stepQty = (delta) => {
    setStagedQty((current) =>
      Math.min(MAX_QTY, Math.max(1, (Number(current) || 1) + delta)),
    );
  };

  const stagedBase = staged ? priceOf(staged) : 0;

  const stagedVariantList = staged?.variants || [];
  const stagedAddonList = staged?.addons || [];

  const stagedVariantLabels = [];

  let stagedVariantDelta = 0;

  stagedVariantList.forEach((variant, index) => {
    const key = variant.id || `variant-${index}`;

    const option = (variant.options || [])[stagedVariantIdx[key] ?? 0];

    if (!option) return;

    stagedVariantDelta += Number(option.priceDelta || 0);

    stagedVariantLabels.push(`${variant.name}: ${option.label}`);
  });

  const stagedPickedAddons = stagedAddonList.filter(
    (addon, index) => !!stagedAddons[addon.id || `addon-${index}`],
  );

  const stagedAddonTotal = stagedPickedAddons.reduce(
    (sum, addon) => sum + Number(addon.price || 0),
    0,
  );

  /* What one unit actually costs once the options are folded in. */
  const stagedPrice = stagedBase + stagedVariantDelta + stagedAddonTotal;

  const stagedLineTotal = stagedPrice * stagedQty;

  const confirmAdd = () => {
    if (!staged) return;

    /*
     * The line carries the base price with the chosen options folded in - one
     * unitPrice, because that is what the bill arithmetic reads - plus the
     * variant label and add-ons, which qualify the name rather than the price.
     */
    onSelect?.(staged, stagedQty, {
      unitPrice: stagedPrice,
      variantLabel: stagedVariantLabels.join(" | ") || null,
      variantKey: stagedVariantLabels.join(" | ") || null,
      cakeMessage: stagedMessage.trim() || null,
      addons: stagedPickedAddons.map((addon) => ({
        name: addon.name,
        price: Number(addon.price || 0),
      })),
    });

    setAddedIds((ids) => [...new Set([...ids, staged.id])]);
    setStaged(null);
    setStagedQty(1);
    setStagedVariantIdx({});
    setStagedAddons({});
    setStagedMessage("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search services / products..."
            className="pl-9"
          />
        </div>

        <div className="max-h-[42vh] space-y-4 overflow-y-auto pr-1">
          {Object.keys(grouped).length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
              <Package className="h-8 w-8 text-muted-foreground/50" />

              <p className="text-sm">{emptyText}</p>
            </div>
          ) : (
            Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {category}
                </div>

                <div className="space-y-1.5">
                  {items.map((product) => {
                    const price = priceOf(product);
                    const wasAdded = addedIds.includes(product.id);
                    const isStaged = staged?.id === product.id;

                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => stageProduct(product)}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition ${ isStaged ? "border-primary bg-muted/50" : "hover:border-primary/50 hover:bg-muted/50" }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {product.name}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {inr(price)}
                            {product.discountPrice != null && (
                              <span className="line-through opacity-70">
                                {" "}
                                {inr(product.price)}
                              </span>
                            )}
                          </div>

                          {wasAdded && (
                            <div className="mt-0.5 text-[11px] font-medium text-primary">
                              Added
                            </div>
                          )}
                        </div>

                        <span
                          aria-hidden="true"
                          className="pointer-events-none inline-flex h-9 w-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0"
                        >
                          {wasAdded ? (
                            <span className="text-xs font-medium text-primary">
                              ✓
                            </span>
                          ) : (
                            <Plus className="h-4 w-4" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/*
            The quantity, here rather than on the order line.

            The line total is shown beside it because the number about to be
            committed is the one worth confirming - "3 × ₹99" is a decision,
            "3" on its own is a number that only means something once you
            remember the price.
        */}
        <DialogFooter className="flex-col gap-2 sm:space-x-0">
          {staged ? (
            <div className="rounded-lg border bg-muted/40 p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {staged.name}
                  </div>

                  <div className="text-[11px] text-muted-foreground">
                    {inr(stagedPrice)} each
                  </div>
                </div>

                <div className="text-right text-sm font-semibold tabular-nums">
                  {inr(stagedLineTotal)}
                </div>
              </div>

              {/*
                Variants and add-ons, when the item offers them.

                They fold into the line's unitPrice, so the choice has to be
                made before the line exists - which is why they live with the
                quantity rather than on the order row afterwards.
              */}
              {stagedVariantList.length > 0 && (
                <div className="mt-2 max-h-[30vh] space-y-2 overflow-y-auto border-t pt-2">
                  {stagedVariantList.map((variant, variantIndex) => {
                    const key = variant.id || `variant-${variantIndex}`;

                    const options = variant.options || [];

                    const selectedIndex = stagedVariantIdx[key] ?? 0;

                    return (
                      <div key={key}>
                        <div className="text-[11px] font-semibold text-muted-foreground">
                          {variant.name}
                        </div>

                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {options.map((option, optionIndex) => {
                            const active = selectedIndex === optionIndex;

                            const delta = Number(option.priceDelta || 0);

                            return (
                              <button
                                key={option.id || optionIndex}
                                type="button"
                                onClick={() =>
                                  setStagedVariantIdx((previous) => ({
                                    ...previous,
                                    [key]: optionIndex,
                                  }))
                                }
                                className={`rounded-md border px-2 py-1 text-xs transition ${ active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted" }`}
                              >
                                {option.label}
                                {delta !== 0 ? ` +${inr(delta)}` : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {stagedAddonList.length > 0 && (
                <div className="mt-2 max-h-[24vh] space-y-1 overflow-y-auto border-t pt-2">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    Add-ons
                  </div>

                  {stagedAddonList.map((addon, addonIndex) => {
                    const key = addon.id || `addon-${addonIndex}`;

                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1 text-xs hover:bg-muted/50"
                      >
                        <span className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={!!stagedAddons[key]}
                            onChange={(event) =>
                              setStagedAddons((previous) => ({
                                ...previous,
                                [key]: event.target.checked,
                              }))
                            }
                          />
                          {addon.name}
                        </span>

                        <span className="text-muted-foreground">
                          +{inr(addon.price)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {staged?.allowCakeMessage && (
                <div className="mt-2 space-y-1 border-t pt-2">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    {messageLabel}
                  </div>
                  <Textarea
                    value={stagedMessage}
                    maxLength={40}
                    rows={2}
                    onChange={(event) => setStagedMessage(event.target.value)}
                    className="min-h-0 text-xs"
                  />
                </div>
              )}

              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="mr-1 text-xs text-muted-foreground">
                    Qty
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => stepQty(-1)}
                    disabled={stagedQty <= 1}
                    aria-label="Decrease quantity"
                    className="h-8 w-8"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>

                  <Input
                    type="number"
                    min={1}
                    max={MAX_QTY}
                    value={stagedQty}
                    onChange={(e) => {
                      const next = Number(e.target.value);

                      // An empty or half-typed field is not a quantity of 0.
                      // Holding the last good figure keeps the line total
                      // meaningful while the field is being retyped.
                      if (!Number.isFinite(next)) return;

                      setStagedQty(Math.min(MAX_QTY, Math.max(1, Math.trunc(next))));
                    }}
                    aria-label={`Quantity for ${staged.name}`}
                    className="h-8 w-16 text-center text-sm"
                  />

                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => stepQty(1)}
                    disabled={stagedQty >= MAX_QTY}
                    aria-label="Increase quantity"
                    className="h-8 w-8"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStaged(null);
                      setStagedQty(1);
                      setStagedVariantIdx({});
                      setStagedAddons({});
                      setStagedMessage("");
                    }}
                    className="h-8 text-xs"
                  >
                    Cancel
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={confirmAdd}
                    className="h-8 text-xs border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                  >
                    Add{stagedQty > 1 ? ` ${stagedQty}` : ""}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">
                {addedIds.length > 0
                  ? `${addedIds.length} added. Pick another, or close.`
                  : "Pick an item to set how many."}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-8 text-xs"
              >
                Done
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
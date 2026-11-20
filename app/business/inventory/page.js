"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useOutletStore } from "@/lib/outlet-context";
import { featureUpgradeHref } from "@/lib/feature-upgrade";
import {
  Boxes,
  Loader2,
  Plus,
  Trash2,
  Crown,
  AlertTriangle,
  CalendarClock,
  PackageX,
  History,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

const UNITS = ["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"];

const STATUS_STYLES = {
  ok: "bg-green-100 text-green-700",
  low: "bg-amber-100 text-amber-700",
  out: "bg-red-100 text-red-700",
  expired: "bg-red-100 text-red-700",
};

const STATUS_LABELS = {
  ok: "In stock",
  low: "Low",
  out: "Out of stock",
  expired: "Expired",
};

const ADJUST_TYPES = [
  { value: "purchase", label: "Add stock (+)", sign: 1 },
  { value: "waste", label: "Waste (−)", sign: -1 },
  { value: "damage", label: "Damage (−)", sign: -1 },
  { value: "expiry", label: "Expiry write-off (−)", sign: -1 },
  { value: "adjustment", label: "Correction (±)", sign: 0 },
];

const EMPTY_FORM = {
  name: "",
  productId: "",
  sku: "",
  unit: "pcs",
  stockQty: "0",
  lowStockThreshold: "0",
  expiryDate: "",
};

export default function BusinessInventoryPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);

  /* Edit dialog state */
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  /* Adjust dialog state */
  const [adjusting, setAdjusting] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    type: "purchase",
    qty: "",
    note: "",
  });
  const [savingAdjust, setSavingAdjust] = useState(false);

  /* History dialog state */
  const [history, setHistory] = useState(null);
  const [historyItem, setHistoryItem] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const outletId = useOutletStore((s) => s.outletId);

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch(
        `/api/business/inventory${
          outletId && outletId !== "all"
            ? `?outletId=${encodeURIComponent(outletId)}`
            : ""
        }`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data.hasInventory) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Boxes className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Inventory</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Track stock levels, low-stock alerts and expiry dates on the Growth
          plan.
        </p>
        <Link href={featureUpgradeHref("inventory")}>
          <Button className="mt-5 bg-primary text-primary-foreground">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const items = data.items || [];
  const alerts = data.alerts || { low: 0, expiringSoon: 0 };

  const addItem = async () => {
    setAdding(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/inventory", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          productId: form.productId || undefined,
          sku: form.sku.trim() || undefined,
          unit: form.unit,
          stockQty: Number(form.stockQty || 0),
          lowStockThreshold: Number(form.lowStockThreshold || 0),
          expiryDate: form.expiryDate || undefined,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Item added");

      setShowAdd(false);
      setForm(EMPTY_FORM);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (item) => {
    setEditing(item);
    setEditForm({
      name: item.name || "",
      productId: item.productId || "",
      sku: item.sku || "",
      unit: item.unit || "pcs",
      stockQty: String(item.stockQty ?? 0),
      lowStockThreshold: String(item.lowStockThreshold ?? 0),
      expiryDate: item.expiryDate ? String(item.expiryDate).slice(0, 10) : "",
    });
  };

  const saveEdit = async () => {
    setSavingEdit(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/inventory/${editing.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editForm.name.trim(),
          sku: editForm.sku.trim(),
          unit: editForm.unit,
          productId: editForm.productId || null,
          lowStockThreshold: Number(editForm.lowStockThreshold || 0),
          expiryDate: editForm.expiryDate || null,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Item updated");

      setEditing(null);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const openAdjust = (item) => {
    setAdjusting(item);
    setAdjustForm({ type: "purchase", qty: "", note: "" });
  };

  const saveAdjust = async () => {
    setSavingAdjust(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/inventory/${adjusting.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          adjust: {
            type: adjustForm.type,
            qty: Number(adjustForm.qty),
            note: adjustForm.note.trim() || undefined,
          },
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Stock updated");

      setAdjusting(null);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingAdjust(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/inventory/${item.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !item.isActive }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const deleteItem = async (item) => {
    if (
      !window.confirm(
        `Delete "${item.name}"? Its stock history is removed too.`,
      )
    ) {
      return;
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/inventory/${item.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Item deleted");

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openHistory = async (item) => {
    setHistoryItem(item);
    setHistory(null);
    setLoadingHistory(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/inventory/${item.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      setHistory(payload.movements || []);
    } catch (error) {
      toast.error(error.message);
      setHistoryItem(null);
    } finally {
      setLoadingHistory(false);
    }
  };

  const productName = (productId) =>
    data.products?.find((p) => p.id === productId)?.name || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {items.length} item{items.length !== 1 ? "s" : ""} · stock is
            deducted automatically when orders complete
          </p>
        </div>

        <Button
          className="bg-primary text-primary-foreground"
          onClick={() => setShowAdd(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add item
        </Button>
      </div>

      {alerts.low + alerts.expiringSoon > 0 && (
        <div className="flex flex-wrap gap-2">
          {alerts.low > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700">
              <PackageX className="h-3.5 w-3.5" />
              {alerts.low} need attention
            </span>
          )}
          {alerts.expiringSoon > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700">
              <CalendarClock className="h-3.5 w-3.5" />
              {alerts.expiringSoon} expiring within 7 days
            </span>
          )}
        </div>
      )}

      <Card className="p-5">
        {!items.length ? (
          <div className="py-10 text-center">
            <Boxes className="mx-auto h-10 w-10 text-muted-foreground/30" />
            <p className="mt-3 text-sm text-muted-foreground">
              No items yet. Add stock items and optionally link them to products
              so quantities deduct on every completed order.
            </p>
          </div>
        ) : (
          <div className="divide-y">
            {items.map((item) => {
              const linked = productName(item.productId);

              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">{item.name}</span>

                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[item.status] || STATUS_STYLES.ok}`}
                      >
                        {STATUS_LABELS[item.status] || "In stock"}
                      </span>

                      {!item.isActive && (
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-500">
                          Disabled
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {item.stockQty} {item.unit}
                      {item.lowStockThreshold > 0 &&
                        ` · alert at ≤ ${item.lowStockThreshold}`}
                      {linked && ` · linked: ${linked}`}
                      {item.sku && ` · ${item.sku}`}
                      {item.expiryDate &&
                        ` · exp ${String(item.expiryDate).slice(0, 10)}`}
                    </div>
                  </div>

                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openAdjust(item)}
                    >
                      Adjust
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openHistory(item)}
                      className="text-neutral-500"
                      title="Stock history"
                    >
                      <History className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEdit(item)}
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleActive(item)}
                    >
                      {item.isActive ? "Disable" : "Enable"}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteItem(item)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* ADD DIALOG */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowAdd(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">Add inventory item</h3>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="inv-name">Name</Label>
                <Input
                  id="inv-name"
                  placeholder="Milk / Cake box / Ribbon roll"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="inv-product">Linked product (optional)</Label>
                <select
                  id="inv-product"
                  className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                  value={form.productId}
                  onChange={(e) =>
                    setForm({ ...form, productId: e.target.value })
                  }
                >
                  <option value=""> - none - </option>
                  {(data.products || []).map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Stock deducts automatically when an order containing this
                  product completes.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="inv-unit">Unit</Label>
                  <select
                    id="inv-unit"
                    className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  >
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="inv-qty">Opening stock</Label>
                  <Input
                    id="inv-qty"
                    type="number"
                    min="0"
                    step="any"
                    value={form.stockQty}
                    onChange={(e) =>
                      setForm({ ...form, stockQty: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="inv-threshold">Low-stock alert at</Label>
                  <Input
                    id="inv-threshold"
                    type="number"
                    min="0"
                    step="any"
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm({ ...form, lowStockThreshold: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="inv-expiry">Expiry date</Label>
                  <Input
                    id="inv-expiry"
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) =>
                      setForm({ ...form, expiryDate: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="inv-sku">SKU (optional)</Label>
                <Input
                  id="inv-sku"
                  placeholder="SKU-001"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                onClick={() => setShowAdd(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1 bg-primary text-primary-foreground"
                onClick={addItem}
                disabled={adding}
              >
                {adding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT DIALOG */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setEditing(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">Edit item</h3>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-product">Linked product</Label>
                <select
                  id="edit-product"
                  className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                  value={editForm.productId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, productId: e.target.value })
                  }
                >
                  <option value=""> - none - </option>
                  {(data.products || []).map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="edit-unit">Unit</Label>
                  <select
                    id="edit-unit"
                    className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                    value={editForm.unit}
                    onChange={(e) =>
                      setEditForm({ ...editForm, unit: e.target.value })
                    }
                  >
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-threshold">Low-stock alert at</Label>
                  <Input
                    id="edit-threshold"
                    type="number"
                    min="0"
                    step="any"
                    value={editForm.lowStockThreshold}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        lowStockThreshold: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="edit-expiry">Expiry date</Label>
                  <Input
                    id="edit-expiry"
                    type="date"
                    value={editForm.expiryDate}
                    onChange={(e) =>
                      setEditForm({ ...editForm, expiryDate: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-sku">SKU</Label>
                  <Input
                    id="edit-sku"
                    value={editForm.sku}
                    onChange={(e) =>
                      setEditForm({ ...editForm, sku: e.target.value })
                    }
                  />
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Current stock: {editing.stockQty} {editing.unit} - use Adjust to
                change quantities.
              </p>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1 bg-primary text-primary-foreground"
                onClick={saveEdit}
                disabled={savingEdit}
              >
                {savingEdit && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Save
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ADJUST DIALOG */}
      {adjusting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setAdjusting(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">Adjust stock</h3>
            <p className="text-xs text-muted-foreground">
              {adjusting.name} · current {adjusting.stockQty} {adjusting.unit}
            </p>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="adj-type">Type</Label>
                <select
                  id="adj-type"
                  className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                  value={adjustForm.type}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, type: e.target.value })
                  }
                >
                  {ADJUST_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="adj-qty">Quantity</Label>
                <Input
                  id="adj-qty"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="e.g. 5"
                  value={adjustForm.qty}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, qty: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="adj-note">Note (optional)</Label>
                <Input
                  id="adj-note"
                  placeholder="Supplier delivery / spilled / …"
                  value={adjustForm.note}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, note: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
                onClick={() => setAdjusting(null)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1 bg-primary text-primary-foreground"
                onClick={saveAdjust}
                disabled={savingAdjust || !adjustForm.qty}
              >
                {savingAdjust && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Apply
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* HISTORY DIALOG */}
      {historyItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setHistoryItem(null)}
        >
          <div
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-bold">Stock history - {historyItem.name}</h3>
            </div>

            {loadingHistory ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : !history?.length ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No movements recorded yet.
              </p>
            ) : (
              <div className="mt-3 divide-y">
                {history.map((movement) => (
                  <div
                    key={movement.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div>
                      <div className="text-xs font-semibold capitalize">
                        {movement.type === "sale_cancel"
                          ? "sale restored"
                          : movement.type}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {movement.note || (movement.refOrderId ? "Order" : "-")}{" "}
                        ·{" "}
                        {new Date(movement.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </div>
                    </div>

                    <span
                      className={`text-sm font-bold ${ Number(movement.qty) >= 0 ? "text-green-600" : "text-red-600" }`}
                    >
                      {Number(movement.qty) >= 0 ? "+" : ""}
                      {movement.qty}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <Button
              variant="outline"
              className="mt-4 w-full border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
              onClick={() => setHistoryItem(null)}
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

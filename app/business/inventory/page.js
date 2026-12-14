"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useOutletStore } from "@/lib/business/outlet-context";
import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import { Boxes, Trash2, Crown, AlertTriangle, CalendarClock, PackageX, History, Pencil, SlidersHorizontal, Power } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import Modal from "@/components/ui/modal";
import { useConfirm } from "@/components/ui/use-confirm";
import FormField from "@/components/common/form-field";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import SelectField from "@/components/common/select-field";
import ListSkeleton from "@/components/common/list-skeleton";

const UNITS = ["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"];

const STATUS_TONES = { ok: "success", low: "warning", out: "danger", expired: "danger" };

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
  const [confirm, confirmDialog] = useConfirm();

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

  const canAddInventoryItem = !!data?.hasInventory && !loading;

  useEffect(() => {
    if (!canAddInventoryItem) return undefined;

    const action = {
      label: "New Item",
      onClick: () => setShowAdd(true),
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [canAddInventoryItem]);

  if (loading || !data) {
    return (
      <ListSkeleton />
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
          <Button variant="primary" className="mt-5">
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
      !(await confirm({
        title: "Delete this inventory item?",
        message: `"${item.name}" and its stock history will be removed.`,
        confirmText: "Delete item",
      }))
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

  const columns = [
    {
      key: "item",
      header: "Item",
      cell: (item) => {
        const linked = productName(item.productId);
        return (
          <>
            <div className="font-semibold">{item.name}</div>
            <div className="text-xs text-muted-foreground">
              {[linked && `linked: ${linked}`, item.sku].filter(Boolean).join(" · ")}
            </div>
          </>
        );
      },
    },
    {
      key: "stock",
      header: "Stock",
      cell: (item) => (
        <>
          <div className="font-medium">
            {item.stockQty} {item.unit}
          </div>
          {item.lowStockThreshold > 0 && (
            <div className="text-xs text-muted-foreground">alert at ≤ {item.lowStockThreshold}</div>
          )}
        </>
      ),
    },
    {
      key: "expiry",
      header: "Expiry",
      className: "text-xs text-muted-foreground",
      cell: (item) => (item.expiryDate ? String(item.expiryDate).slice(0, 10) : "-"),
    },
    {
      key: "status",
      header: "Status",
      cell: (item) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge tone={STATUS_TONES[item.status] || "success"}>
            {STATUS_LABELS[item.status] || "In stock"}
          </StatusBadge>
          {!item.isActive && <StatusBadge>Disabled</StatusBadge>}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (item) => (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => openAdjust(item)}>
            Adjust
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openHistory(item)} title="Stock history" aria-label={`Stock history of ${item.name}`}>
            <History className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openEdit(item)} title="Edit" aria-label={`Edit ${item.name}`}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => toggleActive(item)}>
            {item.isActive ? "Disable" : "Enable"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => deleteItem(item)}
            className="text-danger hover:bg-danger-surface"
            aria-label={`Delete ${item.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {alerts.low + alerts.expiringSoon > 0 && (
        <div className="flex flex-wrap gap-2">
          {alerts.low > 0 && (
            <StatusBadge tone="danger">
              <PackageX className="h-3.5 w-3.5" />
              {alerts.low} need attention
            </StatusBadge>
          )}
          {alerts.expiringSoon > 0 && (
            <StatusBadge tone="warning">
              <CalendarClock className="h-3.5 w-3.5" />
              {alerts.expiringSoon} expiring within 7 days
            </StatusBadge>
          )}
        </div>
      )}

      <DataList
        columns={columns}
        rows={items}
        rowActions={(item) => [
          { label: "Adjust", icon: SlidersHorizontal, onSelect: () => openAdjust(item) },
          { label: "Stock history", icon: History, onSelect: () => openHistory(item) },
          { label: "Edit", icon: Pencil, onSelect: () => openEdit(item) },
          { label: item.isActive ? "Disable" : "Enable", icon: Power, onSelect: () => toggleActive(item) },
          { label: "Delete", icon: Trash2, onSelect: () => deleteItem(item), destructive: true },
        ]}
        empty={{
          icon: Boxes,
          title: "No items yet",
          description: "Add stock items and optionally link them to products so quantities deduct on every completed order.",
        }}
      />

      {/* ADD DIALOG */}
      {showAdd && (
        <Modal
          open={showAdd}
          onClose={adding ? undefined : () => setShowAdd(false)}
          closeDisabled={adding}
          maxWidth="max-w-sm"
          title="Add inventory item"
          onSave={addItem}
          saving={adding}
          saveLabel="Add"
          bodyClassName="space-y-3"
        >
            <div className="space-y-3">
              <FormField label="Name" htmlFor="inv-name">
                <Input
                  id="inv-name"
                  placeholder="Milk / Cake box / Ribbon roll"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </FormField>

              <div className="space-y-1.5">
                <SelectField
                  form
                  label="Linked product (optional)"
                  value={form.productId}
                  onChange={(productId) => setForm({ ...form, productId })}
                  options={[["", " - none - "], ...(data.products || []).map((product) => [product.id, product.name])]}
                />
                <p className="text-xs text-muted-foreground">Stock deducts automatically when an order containing this product completes.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  form
                  label="Unit"
                  value={form.unit}
                  onChange={(unit) => setForm({ ...form, unit })}
                  options={UNITS.map((unit) => [unit, unit])}
                />

                <FormField label="Opening stock" htmlFor="inv-qty">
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
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField label="Low-stock alert at" htmlFor="inv-threshold">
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
                </FormField>

                <FormField label="Expiry date" htmlFor="inv-expiry">
                  <Input
                    id="inv-expiry"
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) =>
                      setForm({ ...form, expiryDate: e.target.value })
                    }
                  />
                </FormField>
              </div>

              <FormField label="SKU (optional)" htmlFor="inv-sku">
                <Input
                  id="inv-sku"
                  placeholder="SKU-001"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                />
              </FormField>
            </div>

        </Modal>
      )}

      {/* EDIT DIALOG */}
      {editing && (
        <Modal
          open={Boolean(editing)}
          onClose={savingEdit ? undefined : () => setEditing(null)}
          closeDisabled={savingEdit}
          maxWidth="max-w-sm"
          title="Edit item"
          onSave={saveEdit}
          saving={savingEdit}
          saveLabel="Save Changes"
          bodyClassName="space-y-3"
        >
            <div className="space-y-3">
              <FormField label="Name" htmlFor="edit-name">
                <Input
                  id="edit-name"
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                />
              </FormField>

              <SelectField
                  form
                  label="Linked product"
                  value={editForm.productId}
                  onChange={(productId) => setEditForm({ ...editForm, productId })}
                  options={[["", " - none - "], ...(data.products || []).map((product) => [product.id, product.name])]}
                />

              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  form
                  label="Unit"
                  value={editForm.unit}
                  onChange={(unit) => setEditForm({ ...editForm, unit })}
                  options={UNITS.map((unit) => [unit, unit])}
                />

                <FormField label="Low-stock alert at" htmlFor="edit-threshold">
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
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField label="Expiry date" htmlFor="edit-expiry">
                  <Input
                    id="edit-expiry"
                    type="date"
                    value={editForm.expiryDate}
                    onChange={(e) =>
                      setEditForm({ ...editForm, expiryDate: e.target.value })
                    }
                  />
                </FormField>

                <FormField label="SKU" htmlFor="edit-sku">
                  <Input
                    id="edit-sku"
                    value={editForm.sku}
                    onChange={(e) =>
                      setEditForm({ ...editForm, sku: e.target.value })
                    }
                  />
                </FormField>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Current stock: {editing.stockQty} {editing.unit} - use Adjust to
                change quantities.
              </p>
            </div>

        </Modal>
      )}

      {/* ADJUST DIALOG */}
      {adjusting && (
        <Modal
          open={Boolean(adjusting)}
          onClose={savingAdjust ? undefined : () => setAdjusting(null)}
          closeDisabled={savingAdjust}
          maxWidth="max-w-sm"
          title="Adjust stock"
          description={`${adjusting.name} · current ${adjusting.stockQty} ${adjusting.unit}`}
          onSave={saveAdjust}
          saving={savingAdjust}
          saveLabel="Apply"
          saveDisabled={!adjustForm.qty}
          bodyClassName="space-y-3"
        >
            <div className="space-y-3">
              <SelectField
                  form
                  label="Type"
                  value={adjustForm.type}
                  onChange={(type) => setAdjustForm({ ...adjustForm, type })}
                  options={ADJUST_TYPES.map((type) => [type.value, type.label])}
                />

              <FormField label="Quantity" htmlFor="adj-qty">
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
              </FormField>

              <FormField label="Note (optional)" htmlFor="adj-note">
                <Input
                  id="adj-note"
                  placeholder="Supplier delivery / spilled / …"
                  value={adjustForm.note}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, note: e.target.value })
                  }
                />
              </FormField>
            </div>

        </Modal>
      )}

      {/* HISTORY DIALOG */}
      {historyItem && (
        <Modal
          open={Boolean(historyItem)}
          onClose={() => setHistoryItem(null)}
          maxWidth="max-w-md"
          title={
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              Stock history - {historyItem.name}
            </span>
          }
          footer={
            <Button
              variant="outline"
              onClick={() => setHistoryItem(null)}
            >
              Close
            </Button>
          }
        >
            {loadingHistory ? (
              <ListSkeleton />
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
                      className={`text-sm font-bold ${ Number(movement.qty) >= 0 ? "text-success" : "text-danger" }`}
                    >
                      {Number(movement.qty) >= 0 ? "+" : ""}
                      {movement.qty}
                    </span>
                  </div>
                ))}
              </div>
            )}

        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}

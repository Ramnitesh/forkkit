"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Plus, Trash2, Crown, MapPin, Phone, Pencil, Power } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { PhoneInput } from "@/components/ui/phone-input";
import { useConfirm } from "@/components/ui/use-confirm";

import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import DataList from "@/components/common/data-list";
import StatusBadge from "@/components/common/status-badge";
import Modal from "@/components/ui/modal";
import FormField from "@/components/common/form-field";
import ListSkeleton from "@/components/common/list-skeleton";

const EMPTY_FORM = {
  name: "",
  slug: "",
  address: "",
  phone: "",
};

export default function BusinessOutletsPage() {
  const [confirm, confirmDialog] = useConfirm();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);

  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch("/api/business/outlets", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed to load");

      setData(payload);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) {
    return (
      <ListSkeleton />
    );
  }

  if (!data.hasOutlets) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Building2 className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Multi-Outlet</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Run multiple branches under one business on the Growth plan.
        </p>
        <Link href={featureUpgradeHref("multiOutlet")}>
          <Button variant="primary" className="mt-5">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const outlets = data.outlets || [];
  const limit = data.allowance?.limit;

  const addOutlet = async () => {
    setAdding(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/outlets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim() || undefined,
          address: form.address.trim() || undefined,
          phone: form.phone.trim() || undefined,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Outlet added");

      setShowAdd(false);
      setForm(EMPTY_FORM);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (outlet) => {
    setEditing(outlet);
    setEditForm({
      name: outlet.name || "",
      slug: outlet.slug || "",
      address: outlet.address || "",
      phone: outlet.phone || "",
    });
  };

  const saveEdit = async () => {
    setSavingEdit(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/outlets/${editing.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editForm.name.trim(),
          slug: editForm.slug.trim(),
          address: editForm.address.trim(),
          phone: editForm.phone.trim(),
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Outlet updated");

      setEditing(null);

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleActive = async (outlet) => {
    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/outlets/${outlet.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !outlet.isActive }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const deleteOutlet = async (outlet) => {
    const message =
      limit === 1
        ? `Disable "${outlet.name}"? You can re-enable it later.`
        : `Delete "${outlet.name}"? Products and orders keep their records but lose the outlet link.`;

    if (
      !(await confirm({
        title: limit === 1 ? "Disable this outlet?" : "Delete this outlet?",
        message,
        confirmText: limit === 1 ? "Disable" : "Delete",
      }))
    ) {
      return;
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/outlets/${outlet.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(payload.deactivated ? "Outlet disabled" : "Outlet deleted");

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const columns = [
    {
      key: "outlet",
      header: "Outlet",
      cell: (outlet) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{outlet.name}</span>
          {outlet.slug && <StatusBadge>{outlet.slug}</StatusBadge>}
          {!outlet.isActive && <StatusBadge tone="danger">Disabled</StatusBadge>}
        </div>
      ),
    },
    {
      key: "contact",
      header: "Address and phone",
      className: "text-xs text-muted-foreground",
      cell: (outlet) => (
        <div className="space-y-1">
          {outlet.address && (
            <div className="flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0" />
              {outlet.address}
            </div>
          )}
          {outlet.phone && (
            <div className="flex items-center gap-1">
              <Phone className="h-3 w-3 shrink-0" />
              {outlet.phone}
            </div>
          )}
          {!outlet.address && !outlet.phone && "-"}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (outlet) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => openEdit(outlet)} title="Edit" aria-label={`Edit ${outlet.name}`}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => toggleActive(outlet)}>
            {outlet.isActive ? "Disable" : "Enable"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => deleteOutlet(outlet)}
            className="text-danger hover:bg-danger-surface"
            aria-label={`Delete ${outlet.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            {outlets.filter((o) => o.isActive).length} active
            {limit !== null ? ` · your plan allows ${limit}` : " · unlimited"}
          </p>
        </div>

        <Button
          className="bg-primary text-primary-foreground"
          onClick={() => setShowAdd(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add outlet
        </Button>
      </div>

      <DataList
        columns={columns}
        rows={outlets}
        rowActions={(outlet) => [
          { label: "Edit", icon: Pencil, onSelect: () => openEdit(outlet) },
          { label: outlet.isActive ? "Disable" : "Enable", icon: Power, onSelect: () => toggleActive(outlet) },
          { label: "Delete", icon: Trash2, onSelect: () => deleteOutlet(outlet), destructive: true },
        ]}
        empty={{
          icon: Building2,
          title: "No outlets yet",
          description: "Add your branches - products, orders and bookings can then be scoped per outlet.",
        }}
      />

      {/* ADD DIALOG */}
      {showAdd && (
        <Modal
          title="Add outlet"
          maxWidth="max-w-sm"
          onClose={() => setShowAdd(false)}
          onSave={addOutlet}
          saving={adding}
          saveLabel="Add"
        >
          <div className="space-y-3">
          <FormField label="Name" htmlFor="out-name">
            <Input
              id="out-name"
              placeholder="Downtown branch"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </FormField>
          <FormField label="Slug (optional)" htmlFor="out-slug">
            <Input
              id="out-slug"
              placeholder="downtown"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
            />
          </FormField>
          <FormField label="Address" htmlFor="out-address">
            <Input
              id="out-address"
              placeholder="12 MG Road, Bengaluru"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </FormField>
          <FormField label="Phone" htmlFor="out-phone">
            <PhoneInput id="out-phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
          </FormField>
          </div>
        </Modal>
      )}

      {/* EDIT DIALOG */}
      {editing && (
        <Modal
          title="Edit outlet"
          maxWidth="max-w-sm"
          onClose={() => setEditing(null)}
          onSave={saveEdit}
          saving={savingEdit}
          saveLabel="Save"
        >
          <div className="space-y-3">
          <FormField label="Name" htmlFor="edit-out-name">
            <Input
              id="edit-out-name"
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            />
          </FormField>
          <FormField label="Slug" htmlFor="edit-out-slug">
            <Input
              id="edit-out-slug"
              value={editForm.slug}
              onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })}
            />
          </FormField>
          <FormField label="Address" htmlFor="edit-out-address">
            <Input
              id="edit-out-address"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
            />
          </FormField>
          <FormField label="Phone" htmlFor="edit-out-phone">
            <Input
              id="edit-out-phone"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
          </FormField>
          </div>
        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}

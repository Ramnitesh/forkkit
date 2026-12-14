"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Loader2,
  Plus,
  Trash2,
  Crown,
  MapPin,
  Phone,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { PhoneInput } from "@/components/ui/phone-input";
import { useConfirm } from "@/components/ui/use-confirm";

import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";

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
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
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

      <Card className="p-5">
        {!outlets.length ? (
          <div className="py-10 text-center">
            <Building2 className="mx-auto h-10 w-10 text-muted-foreground/30" />
            <p className="mt-3 text-sm text-muted-foreground">
              No outlets yet. Add your branches - products, orders and bookings
              can then be scoped per outlet.
            </p>
          </div>
        ) : (
          <div className="divide-y">
            {outlets.map((outlet) => (
              <div
                key={outlet.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">{outlet.name}</span>

                    {outlet.slug && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {outlet.slug}
                      </span>
                    )}

                    {!outlet.isActive && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground/70">
                        Disabled
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {outlet.address && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {outlet.address}
                      </span>
                    )}
                    {outlet.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {outlet.phone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => openEdit(outlet)}
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleActive(outlet)}
                  >
                    {outlet.isActive ? "Disable" : "Enable"}
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteOutlet(outlet)}
                    className="text-danger hover:bg-danger-surface"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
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
            className="w-full max-w-sm rounded-2xl bg-card p-5 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">Add outlet</h3>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="out-name">Name</Label>
                <Input
                  id="out-name"
                  placeholder="Downtown branch"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="out-slug">Slug (optional)</Label>
                <Input
                  id="out-slug"
                  placeholder="downtown"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="out-address">Address</Label>
                <Input
                  id="out-address"
                  placeholder="12 MG Road, Bengaluru"
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="out-phone">Phone</Label>
                <PhoneInput
                  id="out-phone"
                  value={form.phone}
                  onChange={(phone) => setForm({ ...form, phone })}
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setShowAdd(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary" className="flex-1"
                onClick={addOutlet}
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
            className="w-full max-w-sm rounded-2xl bg-card p-5 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">Edit outlet</h3>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="edit-out-name">Name</Label>
                <Input
                  id="edit-out-name"
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-out-slug">Slug</Label>
                <Input
                  id="edit-out-slug"
                  value={editForm.slug}
                  onChange={(e) =>
                    setEditForm({ ...editForm, slug: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-out-address">Address</Label>
                <Input
                  id="edit-out-address"
                  value={editForm.address}
                  onChange={(e) =>
                    setEditForm({ ...editForm, address: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-out-phone">Phone</Label>
                <Input
                  id="edit-out-phone"
                  value={editForm.phone}
                  onChange={(e) =>
                    setEditForm({ ...editForm, phone: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary" className="flex-1"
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
      {confirmDialog}
    </div>
  );
}

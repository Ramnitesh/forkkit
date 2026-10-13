"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useOutletStore } from "@/lib/outlet-context";
import {
  Armchair,
  Loader2,
  Plus,
  Trash2,
  Crown,
  BedDouble,
  Car,
  Monitor,
  Utensils,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";

const TYPES = [
  { value: "table", label: "Table", icon: Utensils },
  { value: "room", label: "Room", icon: BedDouble },
  { value: "bed", label: "Bed", icon: BedDouble },
  { value: "seat", label: "Seat", icon: Armchair },
  { value: "chair", label: "Chair", icon: Armchair },
  { value: "parking", label: "Parking", icon: Car },
  { value: "workstation", label: "Workstation", icon: Monitor },
  { value: "other", label: "Other", icon: Armchair },
];

const TYPE_ICONS = Object.fromEntries(TYPES.map((t) => [t.value, t.icon]));

export default function BusinessResourcesPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: "table",
    zone: "",
    capacity: "2",
    stockQty: "1",
    price: "",
    images: [],
    outletId: "",
  });
  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [outlets, setOutlets] = useState([]);

  const outletId = useOutletStore((s) => s.outletId);

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const res = await fetch(
        `/api/business/resources${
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

  /*
   * Outlet list for the per-resource binding dropdown (shown when the
   * tenant has outlets).
   */
  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    fetch("/api/business/outlets", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : { outlets: [] }))
      .then((result) => setOutlets(result.outlets || []))
      .catch(() => setOutlets([]));
  }, []);

  async function uploadImages(files) {
    if (!files?.length) return;

    setUploading(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const tenant = JSON.parse(
        localStorage.getItem("indocia-tenant") ||
          localStorage.getItem("indocia-user") ||
          "{}",
      );

      const storefrontId =
        tenant.tenantId || tenant.tenant?.id || tenant.id || "";

      const uploaded = [];

      for (const file of Array.from(files).slice(
        0,
        8 - form.images.length,
      )) {
        const body = new FormData();

        body.append("file", file);

        body.append("storefrontId", storefrontId);

        body.append("type", "resource");

        body.append("folder", "resources");

        const res = await fetch("/api/business/upload-image", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
        });

        const payload = await res.json();

        if (!res.ok) throw new Error(payload.error || "Upload failed");

        uploaded.push(payload.url || payload.secure_url || payload.imageUrl);
      }

      setForm((current) => ({
        ...current,
        images: [...current.images, ...uploaded.filter(Boolean)].slice(0, 8),
      }));
    } catch (error) {
      toast.error(error.message || "Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data.hasResources) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Armchair className="mx-auto h-12 w-12 text-muted-foreground/40" />
        <h2 className="mt-4 text-lg font-bold">Resources</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Manage tables, rooms, beds and other bookable assets on the
          Business plan and above.
        </p>
        <Link href="/business/features">
          <Button className="mt-5 bg-gradient-to-r from-orange-500 to-rose-500">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const addResource = async () => {
    setAdding(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/resources", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: form.name.trim(),
          type: form.type,
          zone: form.zone.trim() || undefined,
          capacity: Number(form.capacity || 1),
          stockQty: Number(form.stockQty || 1),
          price: Number(form.price || 0),
          images: form.images,
          outletId: form.outletId || undefined,
        }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Resource added");

      setShowAdd(false);
      setForm({
        name: "",
        type: "table",
        zone: "",
        capacity: "2",
        stockQty: "1",
        price: "",
        images: [],
        outletId: "",
      });

      load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setAdding(false);
    }
  };

  const toggleActive = async (resource) => {
    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/resources/${resource.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive: !resource.isActive }),
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const deleteResource = async (resource) => {
    if (!window.confirm(`Delete "${resource.name}"? Existing bookings keep their record.`)) {
      return;
    }

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/resources/${resource.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success("Resource deleted");

      load();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const resources = data.resources || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Resources</h1>
          <p className="text-sm text-muted-foreground">
            {resources.filter((r) => r.isActive).length} active · customers
            pick one when booking
          </p>
        </div>

        <Button
          className="bg-gradient-to-r from-orange-500 to-rose-500"
          onClick={() => setShowAdd(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          Add resource
        </Button>
      </div>

      <Card className="p-5">
        {!resources.length ? (
          <div className="py-10 text-center">
            <Armchair className="mx-auto h-10 w-10 text-muted-foreground/30" />
            <p className="mt-3 text-sm text-muted-foreground">
              No resources yet. Add tables, rooms, beds, seats or parking
              spots — customers choose one during booking.
            </p>
          </div>
        ) : (
          <div className="divide-y">
            {resources.map((resource) => {
              const Icon = TYPE_ICONS[resource.type] || Armchair;

              return (
                <div
                  key={resource.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                        resource.isActive
                          ? "bg-orange-100 text-orange-700"
                          : "bg-neutral-100 text-neutral-400"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div>
                      <div className="text-sm font-bold">
                        {resource.name}
                        {resource.zone && (
                          <span className="ml-2 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-600">
                            {resource.zone}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground capitalize">
                        {resource.type} · {resource.capacity} seat
                        {resource.capacity !== 1 ? "s" : ""} · qty{" "}
                        {resource.stockQty ?? 1}
                        {Number(resource.price) > 0
                          ? ` · ₹${Number(resource.price).toLocaleString(
                              "en-IN",
                            )}/night`
                          : ""}{" "}
                        · {resource.bookingsToday} booking
                        {resource.bookingsToday !== 1 ? "s" : ""} today
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActive(resource)}
                    >
                      {resource.isActive ? "Disable" : "Enable"}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteResource(resource)}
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
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">Add resource</h3>

            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="res-name">Name</Label>
                <Input
                  id="res-name"
                  placeholder="Table 4 / Room 2 / Bed A"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="res-type">Type</Label>
                  <select
                    id="res-type"
                    className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    {TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="res-capacity">Seats / capacity</Label>
                  <Input
                    id="res-capacity"
                    type="number"
                    min="1"
                    value={form.capacity}
                    onChange={(e) =>
                      setForm({ ...form, capacity: e.target.value })
                    }
                  />
                </div>
              </div>

              {/*
               * Quantity is how many identical units exist (rooms of this
               * type, tables in a zone). The storefront blocks one unit per
               * night for a hotel stay, so a single "Room" row can sell
               * several rooms without duplicating the row.
               */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="res-stock">Quantity</Label>
                  <Input
                    id="res-stock"
                    type="number"
                    min="1"
                    value={form.stockQty}
                    onChange={(e) =>
                      setForm({ ...form, stockQty: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="res-price">Price / night</Label>
                  <Input
                    id="res-price"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={form.price}
                    onChange={(e) =>
                      setForm({ ...form, price: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="res-zone">Zone (optional)</Label>
                <Input
                  id="res-zone"
                  placeholder="Indoor / Outdoor / 1st floor"
                  value={form.zone}
                  onChange={(e) => setForm({ ...form, zone: e.target.value })}
                />
              </div>

              {outlets.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="res-outlet">Outlet</Label>
                  <select
                    id="res-outlet"
                    className="h-9 w-full rounded-lg border bg-white px-2 text-sm"
                    value={form.outletId}
                    onChange={(e) =>
                      setForm({ ...form, outletId: e.target.value })
                    }
                  >
                    <option value="">All outlets</option>
                    {outlets.map((outlet) => (
                      <option key={outlet.id} value={outlet.id}>
                        {outlet.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* PHOTOS */}
              <div className="space-y-2">
                <Label>Photos</Label>

                {form.images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {form.images.map((src, index) => (
                      <div key={index} className="relative">
                        <img
                          src={src}
                          alt=""
                          className="h-16 w-20 rounded-lg border object-cover"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              images: form.images.filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-neutral-900 text-xs text-white"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {form.images.length < 8 && (
                  <label className="flex h-16 cursor-pointer items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-neutral-50">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "+ Add photo"
                    )}

                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => uploadImages(e.target.files)}
                    />
                  </label>
                )}

                <p className="text-[11px] text-muted-foreground">
                  Photos show on the storefront booking page.
                </p>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowAdd(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1 bg-gradient-to-r from-orange-500 to-rose-500"
                onClick={addResource}
                disabled={adding}
              >
                {adding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useOutletStore } from "@/lib/outlet-context";
import { featureUpgradeHref } from "@/lib/feature-upgrade";
import {
  Armchair,
  Loader2,
  Trash2,
  Crown,
  BedDouble,
  Car,
  Monitor,
  Utensils,
  Pencil,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { normalizeResourceSettings } from "@/lib/resource-settings";
import { useConfirm } from "@/components/ui/use-confirm";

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

const EMPTY_RESOURCE_FORM = {
  name: "",
  type: "table",
  zone: "",
  capacity: "2",
  stockQty: "1",
  price: "",
  description: "",
  amenities: [],
  images: [],
  outletId: "",
};

/**
 * Copy a stored resource into the dialog's form shape. The API returns the
 * merged amenity list, so shared labels are stripped here to keep them from
 * being written onto the individual row when the form is saved.
 */
const resourceToForm = (resource, settings) => {
  const common = settings?.applyCommonAmenities
    ? new Set(
        (settings.commonAmenities || []).map((label) =>
          label.toLowerCase(),
        ),
      )
    : new Set();

  return {
    name: resource.name || "",
    type: resource.type || "table",
    zone: resource.zone || "",
    capacity: String(resource.capacity ?? 2),
    stockQty: String(resource.stockQty ?? 1),
    price: resource.price ? String(resource.price) : "",
    description: resource.description || "",
    amenities: Array.isArray(resource.amenities)
      ? resource.amenities.filter(
          (label) => !common.has(String(label).toLowerCase()),
        )
      : [],
    images: Array.isArray(resource.images) ? [...resource.images] : [],
    outletId: resource.outletId || "",
  };
};

export default function BusinessResourcesPage() {
  const [confirm, confirmDialog] = useConfirm();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);

  /*
   * The resource being edited, or null when the dialog is creating a new
   * one. A single dialog serves both flows so the field set (and its
   * validation) can never drift between add and edit.
   */
  const [editing, setEditing] = useState(null);

  const [amenityDraft, setAmenityDraft] = useState("");

  /*
   * Property-wide amenity list. The server merges it into every resource
   * on read, so this editor never has to touch each room/table row.
   */
  const [resourceSettings, setResourceSettings] = useState(() =>
    normalizeResourceSettings(null),
  );
  const [commonAmenityDraft, setCommonAmenityDraft] = useState("");
  const [savingCommon, setSavingCommon] = useState(false);

  const [form, setForm] = useState(EMPTY_RESOURCE_FORM);

  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [outlets, setOutlets] = useState([]);

  const outletId = useOutletStore((s) => s.outletId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const openedEditRef = useRef(null);

  const openCreateRef = useRef(() => {});
  const canCreateResource = !!data?.hasResources && !loading;

  /*
   * Hotels and guest houses are capped at a small number of room types.
   * The API enforces the cap; these values let the UI reflect it before a
   * request is ever sent.
   */
  const resourceLimit = data?.resourceLimit ?? null;
  const resourceCount = data?.resources?.length ?? 0;
  const atResourceLimit =
    resourceLimit != null && resourceCount >= resourceLimit;

  useEffect(() => {
    if (!canCreateResource) return undefined;

    const action = atResourceLimit
      ? {
          label: `Limit reached (${resourceCount}/${resourceLimit})`,
          disabled: true,
          onClick: () => {},
        }
      : {
          label: "New Resource",
          onClick: () => openCreateRef.current(),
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
  }, [canCreateResource, atResourceLimit, resourceCount, resourceLimit]);

  const load = useCallback(async () => {
    const token = localStorage.getItem("indocia-token");

    try {
      const [resourcesResponse, tenantResponse] = await Promise.all([
        fetch(
          `/api/business/resources${
            outletId && outletId !== "all"
              ? `?outletId=${encodeURIComponent(outletId)}`
              : ""
          }`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        ),
        fetch("/api/business/me", {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const payload = await resourcesResponse.json();

      if (!resourcesResponse.ok) {
        throw new Error(payload.error || "Failed to load");
      }

      const tenantPayload = tenantResponse.ok
        ? await tenantResponse.json().catch(() => ({}))
        : {};

      setData(payload);
      setResourceSettings(
        normalizeResourceSettings(tenantPayload.tenant?.resourceSettings),
      );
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

  /*
   * Deep link from the Orders → Resources tab: `?edit=<resourceId>`
   * opens the existing edit dialog once the resource directory finishes
   * loading, then removes the param so a refresh does not reopen it.
   */
  useEffect(() => {
    const editId = searchParams.get("edit");

    if (
      !editId ||
      openedEditRef.current === editId ||
      !data?.resources?.length
    ) {
      return;
    }

    const resource = data.resources.find((item) => item.id === editId);

    if (!resource) return;

    openedEditRef.current = editId;
    setEditing(resource);
    setForm(resourceToForm(resource, resourceSettings));
    setAmenityDraft("");
    setShowAdd(true);

    router.replace("/business/resources", { scroll: false });
  }, [data, searchParams, router]);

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
          Manage tables, rooms, beds and other bookable assets with the
          Bookings, Appointments & Resources feature.
        </p>
        <Link href={featureUpgradeHref("bookings")}>
          <Button variant="primary" className="mt-5">
            <Crown className="mr-2 h-4 w-4" />
            Upgrade plan
          </Button>
        </Link>
      </Card>
    );
  }

  const openCreate = () => {
    if (atResourceLimit) {
      toast.error(
        `You can list up to ${resourceLimit} room types. Remove one to add another.`,
      );

      return;
    }

    setEditing(null);
    setForm(EMPTY_RESOURCE_FORM);
    setAmenityDraft("");
    setShowAdd(true);
  };

  openCreateRef.current = openCreate;

  /*
   * Edit shares the add dialog. The stored amenity list is copied into a
   * fresh array so editing one resource cannot mutate another's state.
   */
  const openEdit = (resource) => {
    setEditing(resource);
    setForm(resourceToForm(resource, resourceSettings));
    setAmenityDraft("");
    setShowAdd(true);
  };

  const closeDialog = () => {
    setShowAdd(false);
    setEditing(null);
    setAmenityDraft("");
    setForm(EMPTY_RESOURCE_FORM);
  };

  const addAmenity = () => {
    const label = amenityDraft.trim();

    if (!label) return;

    setForm((current) => {
      const exists = current.amenities.some(
        (entry) => entry.toLowerCase() === label.toLowerCase(),
      );

      if (exists) return current;

      return { ...current, amenities: [...current.amenities, label] };
    });

    setAmenityDraft("");
  };

  const removeAmenity = (label) => {
    setForm((current) => ({
      ...current,
      amenities: current.amenities.filter((entry) => entry !== label),
    }));
  };

  const addCommonAmenity = () => {
    const label = commonAmenityDraft.trim();

    if (!label) return;

    setResourceSettings((current) => {
      const exists = current.commonAmenities.some(
        (entry) => entry.toLowerCase() === label.toLowerCase(),
      );

      if (exists) return current;

      return {
        ...current,
        commonAmenities: [...current.commonAmenities, label].slice(0, 16),
      };
    });

    setCommonAmenityDraft("");
  };

  const removeCommonAmenity = (label) => {
    setResourceSettings((current) => ({
      ...current,
      commonAmenities: current.commonAmenities.filter(
        (entry) => entry !== label,
      ),
    }));
  };

  /*
   * The shared list lives on the tenant row, not on any one resource. Save
   * it through the same settings endpoint the other JSONB preferences use.
   */
  const saveCommonAmenities = async (patch) => {
    const next = { ...resourceSettings, ...patch };

    setSavingCommon(true);
    setResourceSettings(next);

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch("/api/business/tenant", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ resourceSettings: next }),
      });

      const payload = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(payload.error || "Failed to save");

      setResourceSettings(
        normalizeResourceSettings(payload.tenant?.resourceSettings || next),
      );

      /* Refresh the cached per-resource amenity list after a toggle. */
      load();

      toast.success("Common amenities saved");
    } catch (error) {
      toast.error(error.message || "Failed to save common amenities");
      setResourceSettings(resourceSettings);
    } finally {
      setSavingCommon(false);
    }
  };

  const saveResource = async () => {
    if (!form.name.trim()) {
      toast.error("Please enter a name.");

      return;
    }

    setAdding(true);

    try {
      const token = localStorage.getItem("indocia-token");

      const body = {
        name: form.name.trim(),
        type: form.type,
        zone: form.zone.trim() || undefined,
        capacity: Number(form.capacity || 1),
        stockQty: Number(form.stockQty || 1),
        price: Number(form.price || 0),
        description: form.description.trim(),
        amenities: form.amenities,
        images: form.images,
        ...(form.outletId ? { outletId: form.outletId } : {}),
      };

      const res = await fetch(
        editing
          ? `/api/business/resources/${editing.id}`
          : "/api/business/resources",
        {
          method: editing ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        },
      );

      const payload = await res.json();

      if (!res.ok) throw new Error(payload.error || "Failed");

      toast.success(editing ? "Resource updated" : "Resource added");

      closeDialog();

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
    if (
      !(await confirm({
        title: "Delete this resource?",
        message: `"${resource.name}" will be removed. Existing bookings keep their record.`,
        confirmText: "Delete resource",
      }))
    ) {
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
      {/*
        SHARED AMENITIES
        Hotels usually advertise the same facilities on every room. Keep one
        list here and the storefront sees it on each resource card.
      */}
      <Card className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>

            <div>
              <h2 className="text-sm font-bold">Common amenities</h2>
              <p className="mt-0.5 max-w-xl text-xs text-muted-foreground">
                Add facilities shared by every room or table, then switch them
                on to show them on all resources. Resource-specific amenities
                are still added while creating or editing a resource.
              </p>
            </div>
          </div>

          <label className="flex shrink-0 items-center gap-2 text-xs font-medium">
            <Switch
              checked={resourceSettings.applyCommonAmenities}
              disabled={savingCommon}
              onCheckedChange={(checked) =>
                saveCommonAmenities({ applyCommonAmenities: checked })
              }
            />
            Use for all resources
          </label>
        </div>

        <div className="mt-4 space-y-3">
          {resourceSettings.commonAmenities.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {resourceSettings.commonAmenities.map((amenity) => (
                <span
                  key={amenity}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
                >
                  {amenity}
                  <button
                    type="button"
                    disabled={savingCommon}
                    onClick={() => removeCommonAmenity(amenity)}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                    aria-label={`Remove ${amenity}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              placeholder="Free Wi-Fi / Air conditioning"
              value={commonAmenityDraft}
              disabled={savingCommon}
              onChange={(event) => setCommonAmenityDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCommonAmenity();
                }
              }}
            />

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!commonAmenityDraft.trim() || savingCommon}
                onClick={addCommonAmenity}
              >
                Add
              </Button>

              <Button
                type="button"
                variant="primary"
                disabled={
                  savingCommon ||
                  JSON.stringify(resourceSettings.commonAmenities) ===
                    JSON.stringify(
                      normalizeResourceSettings(null).commonAmenities,
                    ) &&
                    !resourceSettings.commonAmenities.length
                }
                onClick={() => saveCommonAmenities({})}
              >
                {savingCommon && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Save
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        {resourceLimit != null && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Rooms &amp; room types</h2>
              <p className="text-xs text-muted-foreground">
                {atResourceLimit
                  ? `You have used all ${resourceLimit} room types. Remove one to add another.`
                  : `${resourceCount} of ${resourceLimit} room types used.`}
              </p>
            </div>

            <Button
              size="sm"
              variant="outline"
              disabled={atResourceLimit}
              onClick={openCreate}
            >
              Add room type
            </Button>
          </div>
        )}

        {!resources.length ? (
          <div className="py-10 text-center">
            <Armchair className="mx-auto h-10 w-10 text-muted-foreground/30" />
            <p className="mt-3 text-sm text-muted-foreground">
              {resourceLimit != null
                ? "No room types yet. Add the rooms or suites guests can book."
                : "No resources yet. Add tables, rooms, beds, seats or parking spots - customers choose one during booking."}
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
                      className={`flex h-9 w-9 items-center justify-center rounded-lg ${ resource.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground" }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div>
                      <div className="text-sm font-bold">
                        {resource.name}
                        {resource.zone && (
                          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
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

                      {resource.description && (
                        <div className="mt-1 line-clamp-1 max-w-md text-xs text-muted-foreground">
                          {resource.description}
                        </div>
                      )}

                      {Array.isArray(resource.amenities) &&
                        resource.amenities.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {resource.amenities.slice(0, 5).map((amenity) => (
                              <span
                                key={amenity}
                                className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                              >
                                {amenity}
                              </span>
                            ))}

                            {resource.amenities.length > 5 && (
                              <span className="px-1 text-[10px] font-medium text-muted-foreground">
                                +{resource.amenities.length - 5} more
                              </span>
                            )}
                          </div>
                        )}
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
                      onClick={() => openEdit(resource)}
                      aria-label={`Edit ${resource.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteResource(resource)}
                      className="text-danger hover:bg-danger-surface"
                      aria-label={`Delete ${resource.name}`}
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

      {/* ADD / EDIT DIALOG */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={closeDialog}
        >
          <div
            className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-card p-5 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold">
              {editing ? "Edit resource" : "Add resource"}
            </h3>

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
                    className="h-9 w-full rounded-lg border bg-card px-2 text-sm"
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

              <div className="space-y-2">
                <Label htmlFor="res-description">
                  Description (optional)
                </Label>
                <Textarea
                  id="res-description"
                  rows={3}
                  maxLength={600}
                  placeholder="A short blurb shown on the storefront room card."
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
                <p className="text-[11px] text-muted-foreground">
                  Shown under the room name on the booking page.
                </p>
              </div>

              {resourceSettings.applyCommonAmenities &&
                resourceSettings.commonAmenities.length > 0 && (
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-xs font-semibold">
                      Common amenities are added automatically
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {resourceSettings.commonAmenities.join(" · ")}
                    </p>
                  </div>
                )}

              <div className="space-y-2">
                <Label htmlFor="res-amenity">
                  Amenities (optional)
                </Label>

                {form.amenities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {form.amenities.map((amenity) => (
                      <span
                        key={amenity}
                        className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
                      >
                        {amenity}
                        <button
                          type="button"
                          onClick={() => removeAmenity(amenity)}
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={`Remove ${amenity}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <Input
                    id="res-amenity"
                    placeholder="Free Wi-Fi / Air conditioning"
                    value={amenityDraft}
                    onChange={(e) => setAmenityDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addAmenity();
                      }
                    }}
                  />

                  <Button
                    type="button"
                    variant="outline"
                    onClick={addAmenity}
                    disabled={!amenityDraft.trim()}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {outlets.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="res-outlet">Outlet</Label>
                  <select
                    id="res-outlet"
                    className="h-9 w-full rounded-lg border bg-card px-2 text-sm"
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
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-xs text-background"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {form.images.length < 8 && (
                  <label className="flex h-16 cursor-pointer items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted">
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
                variant="secondary"
                className="flex-1"
                onClick={closeDialog}
              >
                Cancel
              </Button>
              <Button
                variant="primary" className="flex-1"
                onClick={saveResource}
                disabled={adding}
              >
                {adding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save changes" : "Add"}
              </Button>
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}

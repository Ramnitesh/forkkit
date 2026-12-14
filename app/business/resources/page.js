"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useOutletStore } from "@/lib/business/outlet-context";
import { featureUpgradeHref } from "@/lib/growth/feature-upgrade";
import { Armchair, Crown } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { normalizeResourceSettings } from "@/lib/bookings/resource-settings";
import { useConfirm } from "@/components/ui/use-confirm";
import {
  EMPTY_RESOURCE_FORM,
  resourceToForm,
} from "@/components/business/resources/resource-form";
import { CommonAmenitiesCard } from "@/components/business/resources/common-amenities-card";
import { ResourceList } from "@/components/business/resources/resource-list";
import { ResourceDialog } from "@/components/business/resources/resource-dialog";
import { ResourceQrDialog, copyText } from "@/components/business/resources/resource-qr-dialog";
import { getRecordCapabilities } from "@/lib/business/business-capabilities";
import { getTenantOrigin, ROOT_DOMAIN } from "@/lib/business/navigation";
import { resourceLinkPath } from "@/lib/storefront/resource-link";
import ListSkeleton from "@/components/common/list-skeleton";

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

  /* The store the links and QR codes point to, and the resources to show codes for. */
  const [store, setStore] = useState(null);
  const [qrResources, setQrResources] = useState(null);

  const linkFor = useCallback(
    (resource) => {
      const path = resourceLinkPath(resource, getRecordCapabilities(store?.template).hasOrders);
      /* Off the live domain (local, preview) the store is served under /t/. */
      return window.location.hostname.endsWith(ROOT_DOMAIN)
        ? getTenantOrigin(store.slug, path)
        : `${window.location.origin}/t/${store.slug}${path.replace(/^\/\?/, "?")}`;
    },
    [store],
  );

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
      setStore(tenantPayload.tenant || null);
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
      <ListSkeleton />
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
      <CommonAmenitiesCard
        resourceSettings={resourceSettings}
        savingCommon={savingCommon}
        commonAmenityDraft={commonAmenityDraft}
        setCommonAmenityDraft={setCommonAmenityDraft}
        addCommonAmenity={addCommonAmenity}
        removeCommonAmenity={removeCommonAmenity}
        saveCommonAmenities={saveCommonAmenities}
      />

      <ResourceList
        resources={resources}
        resourceLimit={resourceLimit}
        resourceCount={resourceCount}
        atResourceLimit={atResourceLimit}
        openCreate={openCreate}
        openEdit={openEdit}
        copyLink={(resource) => (store?.slug ? copyText(linkFor(resource)) : toast.error("Store link is not ready. Reload the page."))}
        showQr={(resource) => store?.slug && setQrResources([resource])}
        showAllQr={() => store?.slug && setQrResources(resources.filter((resource) => resource.isActive))}
        toggleActive={toggleActive}
        deleteResource={deleteResource}
      />

      {/* ADD / EDIT DIALOG */}
      {showAdd && (
        <ResourceDialog
          showAdd={showAdd}
          adding={adding}
          editing={editing}
          closeDialog={closeDialog}
          saveResource={saveResource}
          form={form}
          setForm={setForm}
          resourceSettings={resourceSettings}
          amenityDraft={amenityDraft}
          setAmenityDraft={setAmenityDraft}
          addAmenity={addAmenity}
          removeAmenity={removeAmenity}
          outlets={outlets}
          uploading={uploading}
          uploadImages={uploadImages}
        />
      )}
      {qrResources && (
        <ResourceQrDialog
          resources={qrResources}
          linkFor={linkFor}
          businessName={store?.name}
          onClose={() => setQrResources(null)}
        />
      )}
      {confirmDialog}
    </div>
  );
}

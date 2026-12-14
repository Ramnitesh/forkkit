"use client";

/* The dialog that adds a resource or edits one. */

import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { TYPES } from "./resource-form";

export function ResourceDialog({
  showAdd,
  adding,
  editing,
  closeDialog,
  saveResource,
  form,
  setForm,
  resourceSettings,
  amenityDraft,
  setAmenityDraft,
  addAmenity,
  removeAmenity,
  outlets,
  uploading,
  uploadImages,
}) {
  return (
    <Modal
      open={showAdd}
      onClose={adding ? undefined : closeDialog}
      closeDisabled={adding}
      maxWidth="max-w-sm"
      title={editing ? "Edit resource" : "Add resource"}
      onSave={saveResource}
      saving={adding}
      saveLabel={editing ? "Save Changes" : "Add"}
      bodyClassName="space-y-3"
    >
        <div className="space-y-3">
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
    </Modal>
  );
}

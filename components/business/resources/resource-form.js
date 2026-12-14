/* Resource types, and the shape of the add/edit form. */

import { Armchair, BedDouble, Car, Monitor, Utensils } from "lucide-react";

export const TYPES = [
  { value: "table", label: "Table", icon: Utensils },
  { value: "room", label: "Room", icon: BedDouble },
  { value: "bed", label: "Bed", icon: BedDouble },
  { value: "seat", label: "Seat", icon: Armchair },
  { value: "chair", label: "Chair", icon: Armchair },
  { value: "parking", label: "Parking", icon: Car },
  { value: "workstation", label: "Workstation", icon: Monitor },
  { value: "other", label: "Other", icon: Armchair },
];

export const TYPE_ICONS = Object.fromEntries(TYPES.map((t) => [t.value, t.icon]));

export const EMPTY_RESOURCE_FORM = {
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
export const resourceToForm = (resource, settings) => {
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

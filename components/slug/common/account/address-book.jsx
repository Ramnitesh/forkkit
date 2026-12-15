"use client";

import { useState } from "react";
import { useClientPagination } from "@/components/common/use-client-pagination";
import { AccountPager } from "./account-pager";
import { Pencil, Plus, MapPin, Trash2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { newAddressId } from "@/lib/core/addresses";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";

/* =========================================================
   ADDRESS BOOK

   The saved-address editor used inside Profile. Kept local to the card so it
   can be published with the name/email in the same PATCH, rather than each row
   firing its own request.
   ========================================================= */

export function AddressBook({ value, onChange }) {
  const { primary } = useTenantTheme();

  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({ label: "", line: "" });

  const { pageRows: addressRows, pagination: addressPagination } =
    useClientPagination(value, "", 5);

  const beginAdd = () => {
    setEditingId("new");
    setDraft({ label: "", line: "" });
  };

  const beginEdit = (address) => {
    setEditingId(address.id);
    setDraft({ label: address.label || "", line: address.line || "" });
  };

  const cancel = () => {
    setEditingId(null);
    setDraft({ label: "", line: "" });
  };

  const commit = () => {
    const line = draft.line.trim();

    if (!line) {
      toast.error("Enter the full address");
      return;
    }

    const label = draft.label.trim();

    if (editingId === "new") {
      onChange([
        ...value,
        {
          id: newAddressId(),
          label,
          line,
          /* The first address becomes the default automatically. */
          isDefault: value.length === 0,
        },
      ]);
    } else {
      onChange(
        value.map((address) => {
          if (address.id !== editingId) return address;

          const updatedAddress = { ...address, label, line };

          if (address.line.trim() !== line) {
            delete updatedAddress.latitude;
            delete updatedAddress.longitude;
          }

          return updatedAddress;
        }),
      );
    }

    cancel();
  };

  const remove = (id) => {
    const next = value.filter((address) => address.id !== id);

    /* Never leave the list without a default when it is non-empty. */
    if (next.length && !next.some((address) => address.isDefault)) {
      next[0] = { ...next[0], isDefault: true };
    }

    onChange(next);
  };

  const makeDefault = (id) => {
    onChange(
      value.map((address) => ({ ...address, isDefault: address.id === id })),
    );
  };

  const draftFields = (
    <div className="space-y-2 rounded-lg border bg-neutral-50 p-3">
      <Input
        placeholder="Label (Home, Office)"
        value={draft.label}
        maxLength={40}
        onChange={(e) =>
          setDraft((current) => ({ ...current, label: e.target.value }))
        }
      />

      <textarea
        rows={2}
        maxLength={500}
        placeholder="Full address with area, city, state and PIN code"
        value={draft.line}
        onChange={(e) =>
          setDraft((current) => ({ ...current, line: e.target.value }))
        }
        className="w-full resize-none"
      />

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={cancel}
          style={{
            backgroundColor: `${primary}12`,
            borderColor: `${primary}70`,
            color: primary,
          }}
        >
          Cancel
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={commit}
          style={{
            backgroundColor: primary,
            borderColor: primary,
            color: getReadableColor(primary),
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1.5">
          <MapPin className="h-4 w-4" />
          Saved addresses
        </Label>

        {editingId === null && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={beginAdd}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add
          </Button>
        )}
      </div>

      {value.length === 0 && editingId === null && (
        <p className="text-xs text-muted-foreground">
          No saved addresses yet. Add one for faster checkout.
        </p>
      )}

      {addressRows.map((address) =>
        editingId === address.id ? (
          <div key={address.id}>{draftFields}</div>
        ) : (
          <div
            key={address.id}
            className="flex items-start justify-between gap-3 rounded-lg border p-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {address.label || "Address"}

                {address.isDefault && (
                  <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                    Default
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-xs text-muted-foreground">
                {address.line}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {!address.isDefault && (
                <button
                  type="button"
                  title="Set as default"
                  aria-label="Set as default"
                  onClick={() => makeDefault(address.id)}
                  className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-neutral-100 hover:text-foreground"
                >
                  <Star className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                title="Edit address"
                aria-label="Edit address"
                onClick={() => beginEdit(address)}
                className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-neutral-100 hover:text-foreground"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                title="Delete address"
                aria-label="Delete address"
                onClick={() => remove(address.id)}
                className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ),
      )}

      <AccountPager pagination={addressPagination} itemLabel="addresses" />

      {editingId === "new" && draftFields}
    </div>
  );
}

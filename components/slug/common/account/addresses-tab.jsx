"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { normalizeAddresses } from "@/lib/core/addresses";
import { getReadableColor } from "@/lib/utils";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { AddressBook } from "./address-book";

/* =========================================================
   ADDRESSES TAB

   The standalone “Manage addresses” entry.

   The saved-address book used to live only inside Profile, and the menu does
   not list Profile at all - the menu's profile entry is the “Edit profile”
   button in the identity card - so a customer looking for an Addresses row
   in the profile menu found nothing.

   This section surfaces the same book (and the same editor) as a first-class
   menu item: keep as many addresses as you need for delivery and mark exactly
   one as the default. `normalizeAddresses` guarantees the list never holds
   two defaults; the star on a row picks which one it is. The default is what
   the header's “Deliver to” line and the checkout prefill both read, so
   moving it here takes effect everywhere at once.
   ========================================================= */

export function AddressesTab({ customer, slug, onSaved }) {
  const { primary } = useTenantTheme();

  const { adoptSession } = useStorefrontSession();

  const [addresses, setAddresses] = useState(() =>
    normalizeAddresses(customer.addresses),
  );
  const [saving, setSaving] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState(() =>
    normalizeAddresses(customer.addresses),
  );

  /*
   * Re-synced when the account page refreshes the profile from the server and
   * replaces the `customer` prop - `useState` only reads its initializer once,
   * so without this an address added in another tab would never appear here.
   */
  useEffect(() => {
    setAddresses(normalizeAddresses(customer.addresses));
    setSavedAddresses(normalizeAddresses(customer.addresses));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.id, customer.addresses]);

  const isDirty = JSON.stringify(addresses) !== JSON.stringify(savedAddresses);

  const save = async () => {
    setSaving(true);

    try {
      const stored = getStoredCustomer(slug || customer._slug);

      if (!stored) {
        throw new Error("Please sign in again to save your addresses");
      }

      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...customerAuthHeaders(slug || customer._slug, stored.token),
        },
        body: JSON.stringify({ addresses }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to save");

      /*
       * Published through the shared session so the header's "Deliver to"
       * line and the avatar menu update now rather than on the next
       * navigation - same reason ProfileTab does it this way.
       */
      adoptSession({ accessToken: stored.token, customer: data.customer });

      setSavedAddresses(
        normalizeAddresses(data.customer?.addresses ?? addresses),
      );

      toast.success("Addresses saved");
      onSaved?.(data.customer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => setAddresses(savedAddresses);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Save every place you order to. The one marked{" "}
        <span className="font-semibold text-foreground">Default</span> is
        prefilled at checkout and shown as your delivery address - tap the star
        on any other address to move it.
      </p>

      <Card className="space-y-4 p-5">
        <AddressBook value={addresses} onChange={setAddresses} />

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            className="h-11 flex-1 rounded-xl border-0 text-xs font-extrabold disabled:cursor-not-allowed"
            style={{
              backgroundColor: primary,
              borderColor: primary,
              color: getReadableColor(primary),
            }}
            onClick={save}
            disabled={saving || !isDirty}
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <MapPin className="mr-2 h-4 w-4" />
            )}
            Save Changes
          </Button>

          {isDirty && (
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl text-xs font-extrabold"
              style={{
                backgroundColor: `${primary}12`,
                borderColor: `${primary}55`,
                color: primary,
              }}
              onClick={discard}
              disabled={saving}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Discard
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Phone, ArrowLeft, Pencil, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { normalizeAddresses } from "@/lib/core/addresses";
import { getReadableColor } from "@/lib/utils";
import { normalizePhone } from "@/lib/core/phone";
import { useTenantTheme } from "@/components/slug/common/tenant-theme-provider";
import { useStorefrontSession } from "@/components/slug/common/storefront-session-provider";
import {
  getStoredCustomer,
  customerAuthHeaders,
} from "@/lib/auth/customer-session";
import { CustomerQrAction } from "./customer-qr-action";
import { AddressBook } from "./address-book";

/* =========================================================
   PROFILE TAB
========================================================= */

export function ProfileTab({ customer, onSaved, onBack, backLabel }) {
  /*
   * Saving a name has to go through the shared session too. Writing the key
   * here alone is what left the account header showing the old name until the
   * next page load, while this screen already showed the new one.
   */
  const { adoptSession } = useStorefrontSession();
  const { primary } = useTenantTheme();

  const [name, setName] = useState(customer.name || "");
  const [email, setEmail] = useState(customer.email || "");
  const [addresses, setAddresses] = useState(() =>
    normalizeAddresses(customer.addresses),
  );
  const [saving, setSaving] = useState(false);

  /*
   * The account page mounts with the cached session and then refreshes the
   * profile from the server, which replaces the `customer` prop. `useState`
   * only reads its initializer once, so without this the fields would keep the
   * cached values - most visibly the address list, which arrives empty in a
   * session saved before the first address was added and never appeared.
   */
  useEffect(() => {
    setName(customer.name || "");
    setEmail(customer.email || "");
    setAddresses(normalizeAddresses(customer.addresses));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.id, customer.name, customer.email, customer.addresses]);

  const save = async () => {
    setSaving(true);

    try {
      const { token } = getStoredCustomer(customer._slug);

      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...customerAuthHeaders(customer._slug, token),
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          addresses,
        }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to save");

      adoptSession({ accessToken: token, customer: data.customer });

      toast.success("Profile saved");
      onSaved(data.customer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/*
        Profile has no button in the tab strip or the bottom bar any more, so
        it needs its own way out when it is shown as a section of the account
        page. Inside the mobile section sheet the down-arrow already closes it,
        so no back button is rendered there.
      */}
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="mb-3 flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {backLabel || "account"}
        </button>
      ) : null}

      <Card className="space-y-4 p-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="profile-name">Name</Label>
            <CustomerQrAction
              slug={customer._slug}
              customer={customer}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input px-3 text-sm font-medium hover:bg-secondary"
            />
          </div>
          <Input
            id="profile-name"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {/* <Label htmlFor="profile-email">Email (optional)</Label>
        <Input
          id="profile-email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        /> */}

        <div className="space-y-2">
          <Label>Phone</Label>
          <div className="flex items-center gap-2 rounded-lg border bg-neutral-50 px-3 py-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" />
            {normalizePhone(customer.phone)}
          </div>
        </div>

        <div className="border-t pt-4">
          <AddressBook value={addresses} onChange={setAddresses} />
        </div>

        <Button
          variant="outline"
          className="w-full border-0 text-sm font-extrabold disabled:cursor-not-allowed"
          style={{
            backgroundColor: primary,
            borderColor: primary,
            color: getReadableColor(primary),
          }}
          onClick={save}
          disabled={saving}
        >
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Pencil className="mr-2 h-4 w-4" />
          )}
          Save changes
        </Button>
      </Card>
    </>
  );
}

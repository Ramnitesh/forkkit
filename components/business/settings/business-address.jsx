"use client";

import { Loader2, LocateFixed, MapPin } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DeliveryLocationPicker from "@/components/slug/common/delivery-location-picker";
import { Required } from "./settings-fields";

export function BusinessAddress({
  isBusy,
  locatingStore,
  captureStoreLocation,
  setAddressLocationPickerOpen,
  t,
  setStoreAddress,
  storeCoordinates,
  addressLocationPickerOpen,
  setStoreCoordinates,
}) {
  return (
    <div className="md:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label>
          Address
          <Required />
        </Label>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy || locatingStore}
            onClick={captureStoreLocation}
          >
            {locatingStore ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5" />
            )}
            {locatingStore ? "Locating..." : "Use current location"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => setAddressLocationPickerOpen(true)}
          >
            <MapPin className="h-3.5 w-3.5" />
            Select from map
          </Button>
        </div>
      </div>

      <Input
        value={t.address || ""}
        maxLength={150}
        disabled={isBusy}
        onChange={(e) => setStoreAddress(e.target.value)}
        placeholder="Outlet address"
        className="mt-1.5"
      />

      <p className="mt-1 text-xs text-muted-foreground">
        This is also your store location for delivery-radius checks.
        {storeCoordinates
          ? " A map pin is saved."
          : " Capture it with the buttons above."}
      </p>

      {addressLocationPickerOpen && (
        <DeliveryLocationPicker
          initialLocation={storeCoordinates}
          fallbackCenter={storeCoordinates}
          onClose={() => setAddressLocationPickerOpen(false)}
          onSelect={(location) => {
            setStoreCoordinates(
              {
                latitude: Number(location.latitude),
                longitude: Number(location.longitude),
              },
              location.address || "",
            );
            setAddressLocationPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}

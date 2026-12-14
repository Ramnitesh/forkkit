"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import DeliveryLocationPicker from "@/components/slug/common/delivery-location-picker";
import { Textarea } from "@/components/ui/textarea";

export function StoreOrdering({
  orderTypesOpen,
  setOrderTypesOpen,
  showPrepTime,
  t,
  isBusy,
  setBusinessField,
  posModeOptions,
  selectedPosModes,
  togglePosMode,
  deliverySettings,
  setDeliverySettings,
  resolvedVerificationMode,
  storeCoordinates,
  storeLocationAddress,
  locatingStore,
  captureStoreLocation,
  setStoreLocationPickerOpen,
  storeLocationPickerOpen,
  setStoreCoordinates,
  setStoreSelectedLocation,
  deliveryPincodeDraft,
  setDeliveryPincodeDraft,
}) {
  return (
    <div className="md:col-span-2 mt-2 border-t border-border pt-4">
      <button
        type="button"
        aria-expanded={orderTypesOpen}
        aria-controls="order-types-settings"
        className="flex w-full items-center justify-between gap-3 text-left"
        onClick={() => setOrderTypesOpen((open) => !open)}
      >
        <span>
          <span className="block text-sm font-semibold">
            Order types
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Choose which order types appear in the Point of Sale and
            the customer cart. At least one stays enabled.
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            orderTypesOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {orderTypesOpen && (
        <div id="order-types-settings" className="mt-3 pt-3">
          {/* Avg time for preparation and service */}
          {showPrepTime && (
            <div>
              <Label>Avg time (mins)</Label>

              <Input
                type="number"
                min={0}
                max={999}
                value={t.prepTimeMins ?? 0}
                disabled={isBusy}
                onChange={(e) => {
                  const value = Number(e.target.value);

                  if (value < 0 || value > 999) {
                    return;
                  }

                  setBusinessField("prepTimeMins", value);
                }}
                className="mt-1.5"
              />
            </div>
          )}

          <div className="mt-3 rounded-lg border">
            {posModeOptions.map((option) => {
              const checked = selectedPosModes.includes(option.id);
              const isLastEnabled =
                checked && selectedPosModes.length === 1;

              return (
                <div key={option.id} className="border-b last:border-b-0">
                <label className="flex cursor-pointer items-center justify-between gap-3 p-3 hover:bg-muted">
                  <div>
                    <div className="text-sm font-medium">
                      {option.label}
                    </div>

                    <div className="text-xs text-muted-foreground">
                      {option.description}
                    </div>
                  </div>

                  <Switch
                    checked={checked}
                    disabled={isBusy || isLastEnabled}
                    onCheckedChange={(value) =>
                      togglePosMode(option.id, value)
                    }
                  />
                </label>

                {/* Dine-in's own setting sits within its section. */}
                {option.id === "dine-in" && checked && (
                  <label className="mb-3 ml-6 mr-3 flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-muted/50 p-3">
                    <div>
                      <div className="text-sm font-medium">Dine-in without sign-in</div>
                      <div className="text-xs text-muted-foreground">
                        Customers order from the cart with only a table number:
                        no name, mobile number or OTP. Wallet, points and
                        membership still need sign-in.
                      </div>
                    </div>

                    <Switch
                      checked={t.posSettings?.guestDineIn === true}
                      disabled={isBusy}
                      onCheckedChange={(value) =>
                        setBusinessField("posSettings", {
                          ...(t.posSettings || {}),
                          modes: selectedPosModes,
                          guestDineIn: value,
                        })
                      }
                    />
                  </label>
                )}
                </div>
              );
            })}

            {selectedPosModes.includes("delivery") && (
              <div className="grid grid-cols-1 gap-4 border-t p-4 md:grid-cols-2">
                <div>
                  <Label>Delivery fee (₹)</Label>

                  <Input
                    type="number"
                    min={0}
                    max={99999}
                    value={t.deliveryFee ?? 0}
                    disabled={isBusy}
                    onChange={(e) => {
                      const value = Number(e.target.value);

                      if (value < 0 || value > 99999) {
                        return;
                      }

                      setBusinessField("deliveryFee", value);
                    }}
                    className="mt-1.5"
                  />
                </div>

                <div>
                  <Label>Minimum order (₹)</Label>

                  <Input
                    type="number"
                    min={0}
                    max={99999}
                    value={t.minOrder ?? 0}
                    disabled={isBusy}
                    onChange={(e) => {
                      const value = Number(e.target.value);

                      if (value < 0 || value > 99999) {
                        return;
                      }

                      setBusinessField("minOrder", value);
                    }}
                    className="mt-1.5"
                  />
                </div>

                <div className="md:col-span-2">
                  <Label>
                    How customers verify their delivery address
                  </Label>

                  <Select
                    value={deliverySettings.verificationMode}
                    disabled={isBusy}
                    onValueChange={(value) =>
                      setDeliverySettings({
                        verificationMode: value,
                      })
                    }
                  >
                    <SelectTrigger className="mt-1.5">
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="auto">
                        Automatic
                      </SelectItem>
                      <SelectItem value="geo">
                        Require current location
                      </SelectItem>
                      <SelectItem value="pincode">
                        Require PIN code
                      </SelectItem>
                    </SelectContent>
                  </Select>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {deliverySettings.verificationMode === "auto"
                      ? `Your business type currently uses ${
                          resolvedVerificationMode === "geo"
                            ? "the customer's current location"
                            : "a PIN code"
                        }. Food businesses ask for location; retail shops ask for a PIN code.`
                      : resolvedVerificationMode === "geo"
                        ? "Customers must share their current location before placing a delivery order. Used for radius checks and distance fees."
                        : "Customers must enter a 6-digit PIN code before placing a delivery order. Use the serviceable PIN list below to control the area."}
                  </p>

                  {resolvedVerificationMode === "geo" &&
                    !storeCoordinates && (
                      <p className="mt-1 text-xs font-medium text-amber-700">
                        Set your store location below so radius
                        checks and distance fees can work.
                      </p>
                    )}
                </div>

                {(resolvedVerificationMode === "geo" ||
                  storeCoordinates) && (
                  <div className="md:col-span-2 rounded-lg border p-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="text-sm font-medium">
                          Store location
                        </div>

                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Used to measure the delivery radius.{" "}
                          {storeCoordinates
                            ? "Location saved."
                            : "Not captured yet - use the button to set it."}
                        </p>

                        {storeLocationAddress && (
                          <p className="mt-1 break-words text-xs font-medium text-foreground">
                            {storeLocationAddress}
                          </p>
                        )}

                        {storeCoordinates && (
                          <a
                            href={`https://www.google.com/maps?q=${storeCoordinates.latitude},${storeCoordinates.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-block text-xs font-medium text-primary underline"
                          >
                            {storeCoordinates.latitude.toFixed(5)},{" "}
                            {storeCoordinates.longitude.toFixed(5)}
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={isBusy || locatingStore}
                          onClick={captureStoreLocation}
                          className="shrink-0"
                        >
                          {locatingStore ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : null}
                          Use current location
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            setStoreLocationPickerOpen(true)
                          }
                          className="shrink-0"
                        >
                          Select from map
                        </Button>
                        {storeLocationPickerOpen ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              setStoreLocationPickerOpen(false)
                            }
                            className="shrink-0"
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {storeLocationPickerOpen && (
                      <DeliveryLocationPicker
                        initialLocation={storeCoordinates}
                        fallbackCenter={storeCoordinates}
                        onClose={() =>
                          setStoreLocationPickerOpen(false)
                        }
                        onSelect={(location) => {
                          const point = {
                            latitude: Number(location.latitude),
                            longitude: Number(location.longitude),
                          };
                          setStoreCoordinates(
                            point,
                            location.address || "",
                          );
                          setStoreSelectedLocation(location);
                          setStoreLocationPickerOpen(false);
                        }}
                      />
                    )}
                  </div>
                )}

                {resolvedVerificationMode === "geo" && (
                  <>
                    <div>
                      <Label>Maximum delivery radius (km)</Label>

                      <Input
                        type="number"
                        min={0}
                        max={500}
                        step="0.5"
                        value={deliverySettings.radiusKm}
                        disabled={isBusy}
                        onChange={(e) =>
                          setDeliverySettings({
                            radiusKm: Number(e.target.value),
                          })
                        }
                        className="mt-1.5"
                      />

                      <p className="mt-1 text-xs text-muted-foreground">
                        0 = no maximum. Customers beyond this radius
                        follow the out-of-range rule below.
                      </p>
                    </div>

                    <div>
                      <Label>Free delivery within (km)</Label>

                      <Input
                        type="number"
                        min={0}
                        max={500}
                        step="0.5"
                        value={deliverySettings.freeRadiusKm}
                        disabled={isBusy}
                        onChange={(e) =>
                          setDeliverySettings({
                            freeRadiusKm: Number(e.target.value),
                          })
                        }
                        className="mt-1.5"
                      />

                      <p className="mt-1 text-xs text-muted-foreground">
                        Orders inside this distance pay no delivery
                        fee.
                      </p>
                    </div>

                    <div>
                      <Label>
                        Charge per km beyond free radius (₹)
                      </Label>

                      <Input
                        type="number"
                        min={0}
                        max={100000}
                        value={deliverySettings.perKmFee}
                        disabled={isBusy}
                        onChange={(e) =>
                          setDeliverySettings({
                            perKmFee: Number(e.target.value),
                          })
                        }
                        className="mt-1.5"
                      />

                      <p className="mt-1 text-xs text-muted-foreground">
                        0 = use the flat delivery fee above for
                        every distance.
                      </p>
                    </div>
                  </>
                )}

                <div>
                  <Label>
                    {resolvedVerificationMode === "geo"
                      ? "When the address is out of range"
                      : "When the PIN code is not serviceable"}
                  </Label>

                  <Select
                    value={deliverySettings.outOfRangeAction}
                    disabled={isBusy}
                    onValueChange={(value) =>
                      setDeliverySettings({
                        outOfRangeAction: value,
                      })
                    }
                  >
                    <SelectTrigger className="mt-1.5">
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="block">
                        Block delivery
                      </SelectItem>
                      <SelectItem value="warn">
                        Allow with a warning
                      </SelectItem>
                      <SelectItem value="pickup">
                        Switch the customer to pickup
                      </SelectItem>
                    </SelectContent>
                  </Select>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Applies when the customer is beyond the radius
                    or their PIN code is not serviceable.
                  </p>
                </div>

                <div className="md:col-span-2">
                  <Label>
                    Serviceable PIN codes
                    {resolvedVerificationMode === "pincode"
                      ? ""
                      : " (optional)"}
                  </Label>

                  <Input
                    value={deliveryPincodeDraft}
                    disabled={isBusy}
                    onChange={(e) => {
                      const value = e.target.value;

                      setDeliveryPincodeDraft(value);
                      setDeliverySettings({
                        servicePincodes: value,
                      });
                    }}
                    placeholder="560001, 560002, 560003"
                    className="mt-1.5"
                  />

                  <p className="mt-1 text-xs text-muted-foreground">
                    Comma separated.{" "}
                    {resolvedVerificationMode === "pincode"
                      ? "Customers outside this list follow the rule above. Leave empty to accept every valid PIN code."
                      : "Optional extra check when a PIN code is known; the radius above is the primary limit."}
                  </p>
                </div>

                <div className="md:col-span-2">
                  <Label>
                    Delivery note shown in the cart (optional)
                  </Label>

                  <Textarea
                    value={deliverySettings.note}
                    disabled={isBusy}
                    onChange={(e) =>
                      setDeliverySettings({ note: e.target.value })
                    }
                    placeholder="e.g. Delivery in 30-45 mins"
                    className="mt-1.5 w-full"
                    rows={3}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

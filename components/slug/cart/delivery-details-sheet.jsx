"use client";

import { X, Plus, MapPin, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { inr } from "./format";

export function DeliveryDetailsSheet({
  setDeliveryDetailsOpen,
  enterNewAddress,
  brandSolidStyle,
  useNewAddress,
  isLinked,
  savedAddresses,
  fullDeliveryAddress,
  brandColor,
  displayDeliveryAddress,
  setLocationPickerOpen,
  form,
  setForm,
  selectSavedAddress,
  brandSoftStyle,
  deliveryVerificationMode,
  deliveryEvaluation,
  needsPinnedDeliveryLocation,
  deliveryCoords,
  deliverySettings,
  deliveryLocationRequired,
  handleDeliveryDetailsDone,
  savingAddress,
  shouldSaveDeliveryAddress,
}) {
  return (
    <div
      className="fixed inset-0 z-[55] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
      onClick={() => setDeliveryDetailsOpen(false)}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-details-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[calc(100dvh-5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[min(86dvh,720px)] sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div>
            <h2
              id="delivery-details-title"
              className="text-base font-bold text-slate-900"
            >
              Delivery details
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Address, location checks and delivery fees.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close delivery details"
            onClick={() => setDeliveryDetailsOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 [-ms-overflow-style:none] [scrollbar-width:none] sm:p-5 [&::-webkit-scrollbar]:hidden">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                onClick={enterNewAddress}
                className="shrink-0 rounded-lg text-xs font-semibold"
                style={brandSolidStyle}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add new address
              </Button>
            </div>

            {(useNewAddress ||
              !isLinked ||
              savedAddresses.length === 0) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                {fullDeliveryAddress.trim() ? (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: brandColor }}
                      />

                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-400">
                          Selected address
                        </p>
                        <p className="break-words text-sm font-semibold text-slate-900">
                          {displayDeliveryAddress}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      onClick={() =>
                        setLocationPickerOpen(true)
                      }
                      className="shrink-0 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        No address pinned yet
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Search or tap the map to place the
                        delivery pin.
                      </p>
                    </div>

                    <Button
                      type="button"
                      onClick={enterNewAddress}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <MapPin className="mr-2 h-4 w-4" />
                      Pin on map
                    </Button>
                  </div>
                )}

                <div className="mt-3">
                  <Label htmlFor="delivery-address-details">
                    Address details
                  </Label>

                  <Input
                    id="delivery-address-details"
                    value={form.addressDetails}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        addressDetails: e.target.value,
                      }))
                    }
                    placeholder="Flat / unit, building, floor, landmark"
                    className="mt-1.5"
                  />

                  <p className="mt-1 text-[11px] text-slate-500">
                    Added before the pinned address on
                    your order.
                  </p>
                </div>

                {!form.address.trim() && (
                  <div className="mt-3">
                    <Label htmlFor="delivery-address-input">
                      Address line
                    </Label>

                    <Textarea
                      id="delivery-address-input"
                      value={form.address}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          address: e.target.value,
                        }))
                      }
                      rows={2}
                      className="mt-1.5"
                      placeholder="Street, area, city and PIN code"
                    />
                  </div>
                )}
              </div>
            )}

            {isLinked && savedAddresses.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Saved addresses
                </p>

                {savedAddresses.map((address) => {
                  const active =
                    address.line.trim() ===
                    fullDeliveryAddress.trim();

                  return (
                    <button
                      key={address.id}
                      type="button"
                      onClick={() =>
                        selectSavedAddress(address)
                      }
                      className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                        active
                          ? ""
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                      style={
                        active
                          ? brandSoftStyle
                          : undefined
                      }
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                        <MapPin
                          className="h-4 w-4"
                          style={{ color: brandColor }}
                        />
                      </span>

                      <span className="min-w-0 flex-1">
                        {address.label ? (
                          <span className="block text-xs font-bold text-slate-900">
                            {address.label}
                          </span>
                        ) : null}
                        <span className="block break-words text-sm text-slate-600">
                          {address.line}
                        </span>
                        {Number.isFinite(
                          Number(address.latitude),
                        ) &&
                          Number.isFinite(
                            Number(address.longitude),
                          ) && (
                            <span className="mt-0.5 block text-[10px] text-slate-400">
                              Location pinned
                            </span>
                          )}
                      </span>

                      {active ? (
                        <Check
                          className="mt-1 h-4 w-4 shrink-0"
                          style={{ color: brandColor }}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {deliveryVerificationMode === "pincode" && (
              <div>
                <Label>Delivery PIN code*</Label>

                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={form.pincode}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    placeholder="6-digit PIN code"
                    className="sm:max-w-[220px]"
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        pincode: e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6),
                      }))
                    }
                  />

                  {form.pincode.length === 6 &&
                  deliveryEvaluation.pin ? (
                    deliveryEvaluation.pinAllowed ===
                    false ? (
                      <span
                        className={`text-xs font-semibold ${
                          deliveryEvaluation.action ===
                          "warn"
                            ? "text-amber-700"
                            : "text-rose-600"
                        }`}
                      >
                        {deliveryEvaluation.action ===
                        "warn"
                          ? "Outside our usual area - order may be confirmed"
                          : "Not serviceable"}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-600">
                        Delivery available
                      </span>
                    )
                  ) : form.pincode.length === 6 ? (
                    <span className="text-xs font-semibold text-rose-600">
                      Enter a valid PIN code
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Required for delivery
                    </span>
                  )}
                </div>

                <p className="mt-1 text-[11px] text-slate-500">
                  We check delivery availability for this
                  PIN code before placing the order.
                </p>
              </div>
            )}

            {isLinked &&
              needsPinnedDeliveryLocation &&
              !deliveryCoords && (
                <p className="text-[11px] text-slate-500">
                  Pin the address to save its exact
                  delivery location for next time.
                </p>
              )}

            {/* Delivery area, distance and fee feedback */}
            <div className="space-y-2">
              {deliverySettings.note && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {deliverySettings.note}
                </p>
              )}

              {deliveryVerificationMode === "geo" &&
                (deliverySettings.freeRadiusKm > 0 ||
                  deliverySettings.radiusKm > 0 ||
                  deliverySettings.perKmFee > 0) && (
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {deliverySettings.freeRadiusKm >
                      0 && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                        Free delivery within{" "}
                        {deliverySettings.freeRadiusKm} km
                      </span>
                    )}

                    {deliverySettings.radiusKm > 0 && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                        Delivers within{" "}
                        {deliverySettings.radiusKm} km
                      </span>
                    )}

                    {deliverySettings.perKmFee > 0 && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                        {inr(deliverySettings.perKmFee)}
                        /km beyond free radius
                      </span>
                    )}
                  </div>
                )}

              {deliveryEvaluation.distanceKm !== null && (
                <p className="text-[11px] text-slate-500">
                  📍 {deliveryEvaluation.distanceKm} km
                  from the store
                  {deliveryEvaluation.withinRadius ===
                  true
                    ? " · in range"
                    : ""}
                  {deliveryEvaluation.withinRadius ===
                  false
                    ? " · out of range"
                    : ""}
                  {deliveryEvaluation.free
                    ? " · delivery free"
                    : ""}
                </p>
              )}

              {deliveryEvaluation.action === "warn" && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {deliveryEvaluation.reason} You can
                  still place the order, but the store may
                  confirm delivery.
                </p>
              )}

              {deliveryEvaluation.action === "block" && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {deliveryEvaluation.reason} Please
                  change the address or choose pickup.
                </p>
              )}

              {deliveryEvaluation.action === "verify" && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {deliveryEvaluation.reason}
                </p>
              )}

              {deliveryEvaluation.action === "pickup" && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {deliveryEvaluation.reason}
                </p>
              )}

              {deliveryLocationRequired &&
                !deliveryCoords &&
                deliveryVerificationMode !== "geo" && (
                  <p className="text-[11px] text-slate-500">
                    Pin this address on the map to
                    calculate its distance and delivery
                    fee.
                  </p>
                )}

              {deliveryVerificationMode === "geo" &&
                deliveryEvaluation.action !== "verify" &&
                deliveryEvaluation.requiresLocation &&
                (deliverySettings.radiusKm > 0 ||
                  deliverySettings.perKmFee > 0) && (
                  <p className="text-[11px] text-slate-500">
                    Pin the saved address on the map or
                    use your current location to check
                    delivery availability and the distance
                    fee.
                  </p>
                )}
            </div>
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-white p-4 sm:p-5">
          <p className="hidden text-[11px] text-slate-500 sm:block">
            Your address and pin are saved with this
            order.
          </p>

          <div className="flex w-full gap-2 sm:w-auto">
            <Button
              type="button"
              onClick={() =>
                setDeliveryDetailsOpen(false)
              }
              className="flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              Cancel
            </Button>

            <Button
              type="button"
              onClick={handleDeliveryDetailsDone}
              disabled={savingAddress}
              className="flex-1 rounded-lg text-xs font-semibold sm:flex-none"
              style={brandSolidStyle}
            >
              {savingAddress && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {isLinked && shouldSaveDeliveryAddress
                ? "Save & use"
                : "Done"}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DeliveryDetailsSheet } from "./delivery-details-sheet";

export function FulfillmentCard({
  orderConfig,
  mode,
  brandSoftStyle,
  setMode,
  brandColor,
  isSalon,
  form,
  setForm,
  displayDeliveryAddress,
  setDeliveryDetailsOpen,
  brandSolidStyle,
  fullDeliveryAddress,
  deliveryDetailsOpen,
  enterNewAddress,
  useNewAddress,
  isLinked,
  savedAddresses,
  setLocationPickerOpen,
  selectSavedAddress,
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
    <article className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-2 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-bold text-slate-900">
          Choose mode from availability
        </h2>
      </div>

      <div
        className="flex gap-1.5 sm:gap-2"
        role="radiogroup"
        aria-label="Fulfillment type"
      >
        {orderConfig.modes.map((m) => {
          const active = mode === m;

          return (
            <label
              key={m}
              className={`flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg border-2 px-2 py-2 transition sm:justify-start sm:rounded-xl sm:p-3 ${
                active
                  ? "shadow-sm"
                  : "border-slate-200 hover:border-slate-300"
              }`}
              style={active ? brandSoftStyle : undefined}
            >
              <input
                type="radio"
                name="fulfillment"
                checked={active}
                onChange={() => setMode(m)}
                className="sr-only shrink-0 sm:not-sr-only sm:h-4 sm:w-4"
                style={{ accentColor: brandColor }}
              />

              <span className="ml-0 flex min-w-0 flex-col sm:ml-3">
                <span className="flex items-center whitespace-nowrap text-[13px] font-bold text-slate-900 sm:text-sm">
                  <span className="mr-1 text-sm sm:mr-2 sm:text-base">
                    {orderConfig.icons[m]}
                  </span>
                  {orderConfig.labels[m]}
                </span>

                <span className="mt-0.5 hidden truncate text-[11px] text-slate-500 sm:block">
                  {isSalon
                    ? "Choose a time"
                    : m === "delivery"
                      ? "To your address"
                      : m === "pickup"
                        ? "Collect in store"
                        : "At the restaurant"}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {!isSalon && mode === "dine-in" && (
        <div className="mt-4 sm:col-span-2">
          <Label>Table number*</Label>

          <Input
            value={form.tableNumber}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                tableNumber: e.target.value.slice(0, 40),
              }))
            }
            placeholder="Enter the table number shown at your table"
            className="mt-1.5"
          />
        </div>
      )}

      {/* Keep the cart compact; edit address details in a modal. */}
      {!isSalon && mode === "delivery" && (
        <>
          <div
            id="delivery-address"
            className="mt-4 border-t border-slate-100 pt-4"
          >
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500">
                  Delivery address
                </p>
                <p className="mt-1 max-h-10 overflow-hidden break-words text-sm font-semibold text-slate-900">
                  {displayDeliveryAddress ||
                    "Add a delivery address"}
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setDeliveryDetailsOpen(true)}
                className="shrink-0 rounded-lg text-xs font-semibold"
                style={brandSolidStyle}
              >
                {fullDeliveryAddress ? "Edit details" : "Add"}
              </Button>
            </div>
          </div>

          {deliveryDetailsOpen && (
            <DeliveryDetailsSheet
              setDeliveryDetailsOpen={setDeliveryDetailsOpen}
              enterNewAddress={enterNewAddress}
              brandSolidStyle={brandSolidStyle}
              useNewAddress={useNewAddress}
              isLinked={isLinked}
              savedAddresses={savedAddresses}
              fullDeliveryAddress={fullDeliveryAddress}
              brandColor={brandColor}
              displayDeliveryAddress={displayDeliveryAddress}
              setLocationPickerOpen={setLocationPickerOpen}
              form={form}
              setForm={setForm}
              selectSavedAddress={selectSavedAddress}
              brandSoftStyle={brandSoftStyle}
              deliveryVerificationMode={deliveryVerificationMode}
              deliveryEvaluation={deliveryEvaluation}
              needsPinnedDeliveryLocation={needsPinnedDeliveryLocation}
              deliveryCoords={deliveryCoords}
              deliverySettings={deliverySettings}
              deliveryLocationRequired={deliveryLocationRequired}
              handleDeliveryDetailsDone={handleDeliveryDetailsDone}
              savingAddress={savingAddress}
              shouldSaveDeliveryAddress={shouldSaveDeliveryAddress}
            />
          )}
        </>
      )}
    </article>
  );
}

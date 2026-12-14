"use client";

import { User, CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { inr } from "./format";
import { ResourceMultiPicker } from "./resource-multi-picker";

export function CreateCustomerFields({
  setCustomerPickerFor,
  setCustomerPickerOpen,
  createCustomerId,
  createForm,
  setCreateCustomerId,
  setCreateCustomerMembership,
  setUseCreateMembership,
  createCustomerMembership,
  useCreateMembership,
  setCreateForm,
  orderModes,
  bookingModes,
  resourceList,
  createResourceIds,
  setCreateResourceIds,
  resourceNamesForIds,
}) {
  return (
    <div className="rounded-lg border bg-muted/10 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-muted-foreground">
          Customer
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setCustomerPickerFor("create");
            setCustomerPickerOpen(true);
          }}
        >
          <User className="mr-1.5 h-3.5 w-3.5" />
          Link existing
        </Button>
      </div>

      {createCustomerId && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs">
          <span className="flex min-w-0 items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate font-medium">
              Linked to {createForm.customer.name}
            </span>
          </span>

          <button
            type="button"
            className="text-muted-foreground hover:text-destructive border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            onClick={() => {
              setCreateCustomerId(null);
              setCreateCustomerMembership(null);
              setUseCreateMembership(false);
            }}
            aria-label="Unlink customer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* POS MEMBERSHIP CONSENT (opt-in off by default) */}
      {createCustomerMembership && (
        <div className="mb-2 rounded-md border bg-muted px-2.5 py-2">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={useCreateMembership}
                onChange={(e) =>
                  setUseCreateMembership(e.target.checked)
                }
                className="h-3.5 w-3.5 accent-success"
              />
              Apply membership discount
            </span>

            <span className="font-bold text-success">
              −
              {inr(
                Math.min(
                  Math.round(
                    (Number(
                      createCustomerMembership.discountPercent || 0,
                    ) /
                      100) *
                      createForm.items.reduce(
                        (sum, it) =>
                          sum +
                          (Number(it.unitPrice) || 0) *
                            (Number(it.qty) || 1),
                        0,
                      ),
                  ),
                  Number(createCustomerMembership.remaining || 0),
                ),
              )}
            </span>
          </label>

          <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
            👑 {createCustomerMembership.planName || "Membership"} ·{" "}
            {inr(createCustomerMembership.remaining)} balance left · the
            discount is deducted when the record is completed.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-xs text-muted-foreground">
            Name {createCustomerId ? "" : "*"}
          </div>

          <Input
            value={createForm.customer.name}
            onChange={(e) =>
              setCreateForm((prev) => ({
                ...prev,
                customer: { ...prev.customer, name: e.target.value },
              }))
            }
            placeholder="Customer name"
          />
        </div>

        <div>
          <div className="mb-1 text-xs text-muted-foreground">
            Phone
          </div>

          <PhoneInput
            value={createForm.customer.phone}
            onChange={(phone) =>
              setCreateForm((prev) => ({
                ...prev,
                customer: { ...prev.customer, phone },
              }))
            }
          />
        </div>
      </div>

      {/*
        Order-scoped location, exactly like the edit view: it belongs
        to this record, not to the customer, so it is typed here and
        never copied from the directory. Offered for order modes
        (pickup / delivery / dine-in); bookings and appointments only
        get the table / spot picker below.
      */}
      {orderModes.includes(createForm.mode) && (
        <div className="mt-3">
          <div className="mb-1 text-xs text-muted-foreground">
            Booking address / location (optional)
          </div>

          <Input
            value={createForm.customer.address || ""}
            onChange={(e) =>
              setCreateForm((prev) => ({
                ...prev,
                customer: {
                  ...prev.customer,
                  address: e.target.value,
                },
              }))
            }
            placeholder={
              createForm.mode === "delivery"
                ? "Where should this order be delivered?"
                : "Where does this order happen?"
            }
          />
        </div>
      )}

      {bookingModes.includes(createForm.mode) && (
        <div className="mt-3">
          <div className="mb-1 text-xs text-muted-foreground">
            Table / spot (optional)
          </div>

          {/*
            One booking may reserve several resources. The checkbox
            list writes the full selection; the free-text input is
            kept for tenants without resources.
          */}
          {resourceList.length > 0 ? (
            <div className="space-y-1.5">
              <ResourceMultiPicker
                resources={resourceList}
                selectedIds={createResourceIds}
                onChange={(nextIds) => {
                  setCreateResourceIds(nextIds);

                  setCreateForm((prev) => ({
                    ...prev,
                    customer: {
                      ...prev.customer,
                      tableNumber: resourceNamesForIds(nextIds),
                    },
                  }));
                }}
              />

              <p className="text-[10px] text-muted-foreground">
                {createResourceIds.length === 0
                  ? "No table / spot selected"
                  : `${createResourceIds.length} selected · ${resourceNamesForIds(
                      createResourceIds,
                    )}`}
              </p>
            </div>
          ) : (
            <Input
              value={createForm.customer.tableNumber || ""}
              onChange={(e) =>
                setCreateForm((prev) => ({
                  ...prev,
                  customer: {
                    ...prev.customer,
                    tableNumber: e.target.value,
                  },
                }))
              }
              placeholder="Optional"
            />
          )}
        </div>
      )}

      {!createCustomerId && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Entering a phone number that already exists in the directory
          will link this record to that customer automatically.
        </p>
      )}
    </div>
  );
}

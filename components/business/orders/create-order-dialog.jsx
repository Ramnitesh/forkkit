"use client";

import { Loader2, Check } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AvailabilityWarning } from "./stage-bits";
import { CreateCustomerFields } from "./create-customer-fields";
import { CreateItems } from "./create-items";
import SelectField from "@/components/common/select-field";
import FormField from "@/components/common/form-field";
import { Input } from "@/components/ui/input";

export function CreateOrderDialog({
  createOpen,
  setCreateOpen,
  createForm,
  recordCaps,
  setCreateForm,
  resourcesEnabled,
  canAssignStaff,
  staffList,
  createStaffId,
  setCreateStaffId,
  createAvailability,
  availabilityChecking,
  creating,
  submitCreateOrder,
  setCustomerPickerFor,
  setCustomerPickerOpen,
  createCustomerId,
  setCreateCustomerId,
  setCreateCustomerMembership,
  setUseCreateMembership,
  createCustomerMembership,
  useCreateMembership,
  orderModes,
  bookingModes,
  resourceList,
  createResourceIds,
  setCreateResourceIds,
  resourceNamesForIds,
  tenantInfo,
  removeCreateItem,
  setPickerTarget,
  setPickerOpen,
}) {
  return (
    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>
            {createForm.mode === "booking"
              ? "New booking"
              : recordCaps.isService
                ? "New appointment"
                : "New order"}
          </DialogTitle>

          <DialogDescription>
            Record an offline{" "}
            {createForm.mode === "booking"
              ? "booking"
              : recordCaps.isService
                ? "appointment"
                : "order"}{" "}
            with your customer.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* CUSTOMER */}

          <CreateCustomerFields
            setCustomerPickerFor={setCustomerPickerFor}
            setCustomerPickerOpen={setCustomerPickerOpen}
            createCustomerId={createCustomerId}
            createForm={createForm}
            setCreateCustomerId={setCreateCustomerId}
            setCreateCustomerMembership={setCreateCustomerMembership}
            setUseCreateMembership={setUseCreateMembership}
            createCustomerMembership={createCustomerMembership}
            useCreateMembership={useCreateMembership}
            setCreateForm={setCreateForm}
            orderModes={orderModes}
            bookingModes={bookingModes}
            resourceList={resourceList}
            createResourceIds={createResourceIds}
            setCreateResourceIds={setCreateResourceIds}
            resourceNamesForIds={resourceNamesForIds}
          />

          {/* MODE + SCHEDULE */}

          {!recordCaps.isService && (
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField
                form
                label="Mode"
                value={createForm.mode}
                onChange={(mode) => setCreateForm((prev) => ({ ...prev, mode }))}
                options={[
                  ["pickup", "Pickup"],
                  ["delivery", "Delivery"],
                  ["dine-in", "Dine-in"],
                  ...(recordCaps.hasBookings || resourcesEnabled ? [["booking", "Booking"]] : []),
                ]}
              />

              <FormField label={createForm.mode === "booking" ? "Schedule time *" : "Schedule (optional)"} htmlFor="order-schedule">
              <Input
                id="order-schedule"
                type="datetime-local"
                value={createForm.scheduledAt}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, scheduledAt: e.target.value }))}
              />
            </FormField>
            </div>
          )}

          {recordCaps.isService && (
            <FormField label={"Appointment time"} htmlFor="order-appointment">
              <Input
                id="order-appointment"
                type="datetime-local"
                value={createForm.scheduledAt}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, scheduledAt: e.target.value }))}
              />
            </FormField>
          )}

          {/* STAFF ASSIGNMENT (all record types) */}

          {canAssignStaff && (
            <div className="rounded-lg border bg-muted/10 p-3">
              <div className="mb-2 text-xs font-medium text-muted-foreground">
                Assigned staff
              </div>

              {staffList.length > 0 ? (
                <>
                  <SelectField
                    form
                    ariaLabel="Assigned staff"
                    value={createStaffId}
                    onChange={setCreateStaffId}
                    options={[["", "Unassigned"], ...staffList.map((member) => [member.id, member.name])]}
                  />

                  <div className="mt-2">
                    <AvailabilityWarning
                      availability={createAvailability}
                      checking={availabilityChecking}
                      compact
                    />
                  </div>
                </>
              ) : (
                /*
                 * Said rather than left out. The record is assigned to
                 * the owner on save (see lib/bookings/assign-staff.js), so an
                 * empty panel would read as "nobody gets this booking"
                 * - and the tenant has no staff to put there anyway.
                 */
                <p className="text-xs text-muted-foreground">
                  No active staff members on this team yet - the record is
                  assigned to the business owner.
                </p>
              )}
            </div>
          )}

          {/* ITEMS */}

          <CreateItems
            createForm={createForm}
            tenantInfo={tenantInfo}
            removeCreateItem={removeCreateItem}
            setPickerTarget={setPickerTarget}
            setPickerOpen={setPickerOpen}
            recordCaps={recordCaps}
          />

          {/* NOTES */}

          <div>
            <div className="mb-1 text-xs text-muted-foreground">Notes</div>

            <Textarea
              value={createForm.notes}
              onChange={(e) =>
                setCreateForm((prev) => ({
                  ...prev,
                  notes: e.target.value,
                }))
              }
              placeholder="Optional notes"
            />
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => setCreateOpen(false)}
            disabled={creating}
          >
            Cancel
          </Button>

          <Button
            variant="primary"
            className="flex-1"
            onClick={submitCreateOrder}
            disabled={creating}
          >
            {creating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-2 h-4 w-4" />
            )}

            {creating
              ? "Creating..."
              : createForm.mode === "booking"
                ? "Create booking"
                : recordCaps.isService
                  ? "Create appointment"
                  : "Create order"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

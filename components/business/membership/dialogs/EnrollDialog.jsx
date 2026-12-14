"use client";

import { useState } from "react";
import { UserPlus, Wallet } from "lucide-react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

import { inr } from "../utils";
import AddCustomerDialog from "./AddCustomerDialog";

export default function EnrollDialog({
  open,
  onClose,
  saving,
  plans = [],
  groups = [],
  customers = [],
  initialPlanId = "",
  onSubmit,
  onCustomerCreated,
}) {
  const [planId, setPlanId] = useState(initialPlanId || "");
  const [payment, setPayment] = useState("manual");
  const [groupId, setGroupId] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [extraCustomers, setExtraCustomers] = useState([]);
  const [showAddCustomer, setShowAddCustomer] = useState(false);

  if (!open) return null;

  const allCustomers = [
    ...customers,
    ...extraCustomers.filter(
      (extra) => !customers.some((customer) => customer.id === extra.id),
    ),
  ];

  const filtered = allCustomers.filter((customer) => {
    if (!search.trim()) return true;

    const q = search.toLowerCase();

    return (
      String(customer.name || "")
        .toLowerCase()
        .includes(q) || String(customer.phone || "").includes(q)
    );
  });

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit?.({
      planId,
      customerIds: selectedIds,
      paymentType: payment,
      groupId,
    });
  }

  async function handleCustomerCreated(form) {
    const customer = await onCustomerCreated?.(form);

    if (customer) {
      setExtraCustomers((current) => [...current, customer]);
      setSelectedIds((current) => [...current, customer.id]);
      setSearch("");
    }

    return customer;
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        maxWidth="max-w-md"
        title="Enroll customers"
        saveType="submit"
        formId="membership-enroll-form"
        saving={saving}
        saveLabel="Enroll"
      >
        <AsyncSubmitForm
          id="membership-enroll-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div>
            <Label>Plan</Label>
            <select
              value={planId}
              onChange={(event) => setPlanId(event.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              required
            >
              <option value="">Select a plan...</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} - {inr(plan.price)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label>Payment</Label>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPayment("manual")}
                className={`rounded-xl border px-3 py-2 text-sm font-medium ${payment === "manual" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
              >
                Cash / UPI at counter
              </button>
              <button
                type="button"
                onClick={() => setPayment("wallet")}
                className={`rounded-xl border px-3 py-2 text-sm font-medium ${payment === "wallet" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
              >
                <Wallet className="mr-1 inline h-3.5 w-3.5" />
                From wallet
              </button>
            </div>
          </div>

          <div>
            <Label>Group (optional)</Label>
            <select
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">No group</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label>Customers</Label>
              <button
                type="button"
                onClick={() => setShowAddCustomer(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add customer
              </button>
            </div>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customers..."
              className="mb-2"
            />
            <div className="max-h-48 divide-y overflow-y-auto rounded-xl border">
              {filtered.map((customer) => {
                const checked = selectedIds.includes(customer.id);

                return (
                  <label
                    key={customer.id}
                    className="flex cursor-pointer items-center gap-3 p-2.5 text-sm hover:bg-neutral-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedIds((current) =>
                          checked
                            ? current.filter((id) => id !== customer.id)
                            : [...current, customer.id],
                        );
                      }}
                    />
                    <ProfileCircle
                      name={customer.name}
                      phone={customer.phone}
                      className="h-7 w-7 text-[10px]"
                    />
                    <span className="flex-1 truncate">
                      {customer.name || customer.phone}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {customer.phone}
                    </span>
                  </label>
                );
              })}
              {!filtered.length && (
                <p className="p-3 text-sm text-muted-foreground">
                  No customers found.
                </p>
              )}
            </div>
          </div>
        </AsyncSubmitForm>
      </Modal>

      <AddCustomerDialog
        open={showAddCustomer}
        onClose={() => setShowAddCustomer(false)}
        onCreated={handleCustomerCreated}
      />
    </>
  );
}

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
import SelectField from "@/components/common/select-field";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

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
  /* The member being renewed: the same form, with the customer fixed. */
  renewing = null,
}) {
  const [planId, setPlanId] = useState(initialPlanId || renewing?.planId || "");
  const walletEnabled = useWalletEnabled();
  const [payment, setPayment] = useState(renewing?.paymentType === "wallet" ? "wallet" : "manual");
  const [groupId, setGroupId] = useState(renewing?.groupId || "");
  const [paidNow, setPaidNow] = useState("");
  const [payFull, setPayFull] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState(renewing ? [renewing.customerId] : []);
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

  const plan = plans.find((item) => item.id === planId);
  const price = Number(plan?.price || 0);
  const paidValue = payFull || paidNow === "" ? price : Number(paidNow);
  const overpaid = !payFull && paidNow !== "" && (!Number.isFinite(paidValue) || paidValue < 0 || paidValue > price);
  const due = Math.max(0, price - (Number.isFinite(paidValue) ? paidValue : 0));

  async function handleSubmit(event) {
    event.preventDefault();
    if (overpaid || !planId || !selectedIds.length) return;
    await onSubmit?.({
      planId,
      customerIds: selectedIds,
      paymentType: walletEnabled ? payment : "manual",
      groupId,
      amountPaid: payFull || paidNow === "" ? undefined : paidValue,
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
        title={renewing ? "Renew membership" : "Enroll customers"}
        description={
          renewing
            ? `${renewing.customerName || renewing.customerPhone || "Member"} - the new term starts when the current one ends.`
            : undefined
        }
        saveType="submit"
        formId="membership-enroll-form"
        saving={saving}
        saveLabel={renewing ? "Renew" : "Enroll"}
      >
        <AsyncSubmitForm
          id="membership-enroll-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <SelectField form label="Plan" value={planId} onChange={setPlanId} options={[["", "Select a plan..."], ...plans.map((plan) => [plan.id, `${plan.name} - ${inr(plan.price)}`])]} />

{walletEnabled && (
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
)}

          {plan && price > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="enroll-paid-now">Amount paying now (per customer)</Label>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={payFull}
                    onChange={(event) => {
                      setPayFull(event.target.checked);
                      if (event.target.checked) setPaidNow("");
                    }}
                  />
                  Paid in full
                </label>
              </div>
              <Input
                id="enroll-paid-now"
                type="number"
                min="0"
                max={price}
                value={payFull ? "" : paidNow}
                disabled={payFull}
                onChange={(event) => setPaidNow(event.target.value)}
                placeholder={`Full ${inr(price)}`}
                className="mt-1"
              />
              {overpaid ? (
                <p className="mt-1 text-xs text-danger">Enter an amount between 0 and {inr(price)}.</p>
              ) : (
                <p className={`mt-1 text-xs ${due > 0 ? "font-semibold text-danger" : "text-muted-foreground"}`}>
                  {due > 0 ? `Due: ${inr(due)} of ${inr(price)}` : "Paid in full"}
                </p>
              )}
            </div>
          )}

          <SelectField form label="Group (optional)" value={groupId} onChange={setGroupId} options={[["", "No group"], ...groups.map((group) => [group.id, group.name])]} />

          {!renewing && <div>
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
          </div>}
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

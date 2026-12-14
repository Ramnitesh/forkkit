"use client";

import { useState } from "react";
import { Trash2, Wallet } from "lucide-react";

import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { ProfileCircle } from "@/components/business/shared/ProfileCircle";

import { inr } from "../utils";

export default function SharedMembershipDialog({
  open,
  onClose,
  saving,
  plans = [],
  groups = [],
  customers = [],
  initialPlanId = "",
  onSubmit,
}) {
  const [planId, setPlanId] = useState(initialPlanId || "");
  const [groupId, setGroupId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [contributions, setContributions] = useState([]);
  const [search, setSearch] = useState("");

  if (!open) return null;

  const filtered = customers.filter((customer) => {
    if (contributions.some((c) => c.customerId === customer.id)) return true;

    if (!search.trim()) return true;

    const q = search.toLowerCase();

    return (
      String(customer.name || "")
        .toLowerCase()
        .includes(q) || String(customer.phone || "").includes(q)
    );
  });

  function toggleContribution(customer) {
    setContributions((current) => {
      const existing = current.find((c) => c.customerId === customer.id);

      if (existing) {
        return current.filter((c) => c.customerId !== customer.id);
      }

      return [
        ...current,
        {
          customerId: customer.id,
          name: customer.name || customer.phone,
          phone: customer.phone,
          amount: "",
          paymentType: "manual",
        },
      ];
    });
  }

  function patchContribution(customerId, patch) {
    setContributions((current) =>
      current.map((c) => (c.customerId === customerId ? { ...c, ...patch } : c)),
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit?.({ planId, contributions, groupId, groupName });
  }

  const funded = contributions.reduce(
    (sum, c) => sum + Math.max(0, Number(c.amount || 0)),
    0,
  );

  const plan = plans.find((p) => p.id === planId);
  const price = Number(plan?.price || 0);
  const over = price > 0 && funded > price;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-lg"
      title="New shared membership"
      description="One plan funded by several customers - each chips in their own amount and uses their own balance."
      saveType="submit"
      formId="membership-shared-form"
      saving={saving}
      saveLabel="Create shared membership"
    >
      <AsyncSubmitForm
        id="membership-shared-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div>
          <Label>Plan *</Label>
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Existing group (optional)</Label>
            <select
              value={groupId}
              onChange={(event) => {
                setGroupId(event.target.value);
                if (event.target.value) setGroupName("");
              }}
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
            <Label>Or new group name</Label>
            <Input
              value={groupName}
              onChange={(event) => {
                setGroupName(event.target.value);
                if (event.target.value) setGroupId("");
              }}
              placeholder="Family / Corporate"
            />
          </div>
        </div>

        <div>
          <Label>Contributors</Label>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customers..."
            className="mb-2"
          />
          <div className="max-h-40 divide-y overflow-y-auto rounded-xl border">
            {filtered.map((customer) => {
              const picked = contributions.some(
                (c) => c.customerId === customer.id,
              );

              return (
                <label
                  key={customer.id}
                  className="flex cursor-pointer items-center gap-3 p-2.5 text-sm hover:bg-neutral-50"
                >
                  <input
                    type="checkbox"
                    checked={picked}
                    onChange={() => toggleContribution(customer)}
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

        {contributions.length > 0 && (
          <div>
            <Label>Shares</Label>
            <div className="mt-1 space-y-2">
              {contributions.map((contribution) => (
                <div
                  key={contribution.customerId}
                  className="rounded-xl border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <ProfileCircle
                        name={contribution.name}
                        phone={contribution.phone}
                        className="h-7 w-7 text-[10px]"
                      />
                      <p className="truncate text-sm font-medium">
                        {contribution.name}
                      </p>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setContributions((current) =>
                          current.filter(
                            (c) => c.customerId !== contribution.customerId,
                          ),
                        )
                      }
                      className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      placeholder="Amount ₹"
                      value={contribution.amount}
                      onChange={(event) =>
                        patchContribution(contribution.customerId, {
                          amount: event.target.value,
                        })
                      }
                    />
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          patchContribution(contribution.customerId, {
                            paymentType: "manual",
                          })
                        }
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium ${contribution.paymentType === "manual" ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
                      >
                        Cash/UPI
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchContribution(contribution.customerId, {
                            paymentType: "wallet",
                          })
                        }
                        className={`rounded-lg px-2 py-1.5 text-xs font-medium ${contribution.paymentType === "wallet" ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
                      >
                        <Wallet className="mr-1 inline h-3 w-3" />
                        Wallet
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={`rounded-xl px-3 py-2 text-sm ${over ? "bg-red-50 text-red-700" : "bg-neutral-50 text-muted-foreground"}`}
        >
          Funded {inr(funded)}
          {price > 0 ? ` of ${inr(price)}` : ""}
          {over
            ? " - contributions exceed the plan price"
            : price > 0 && plan && funded === price
              ? " - fully funded"
              : price > 0 && funded > 0
                ? " - partial funding (top ups allowed)"
                : ""}
        </div>
      </AsyncSubmitForm>
    </Modal>
  );
}

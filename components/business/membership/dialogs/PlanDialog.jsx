"use client";

import { useState } from "react";

import SearchInput from "@/components/common/search-input";
import { AsyncSubmitForm } from "@/components/ui/async-submit-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Modal from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";

import { EMPTY_PLAN_FORM } from "../constants";
import { useWalletEnabled } from "@/lib/business/use-wallet-enabled";

function planToForm(plan) {
  if (!plan) return EMPTY_PLAN_FORM;

  const productIds = Array.isArray(plan.applicableProductIds)
    ? plan.applicableProductIds.map(String)
    : [];
  const categoryIds = Array.isArray(plan.applicableCategoryIds)
    ? plan.applicableCategoryIds.map(String)
    : [];

  return {
    name: plan.name || "",
    description: plan.description || "",
    price: String(plan.price || ""),
    durationDays: String(plan.durationDays || 365),
    discountPercent: String(plan.discountPercent || 0),
    maxUsesPerMembership: plan.maxUsesPerMembership
      ? String(plan.maxUsesPerMembership)
      : "",
    maxUsesPerItem: plan.maxUsesPerItem ? String(plan.maxUsesPerItem) : "",
    walletCredit: plan.walletCredit ? String(plan.walletCredit) : "",
    benefitsText: Array.isArray(plan.benefits) ? plan.benefits.join("\n") : "",
    scopeMode: productIds.length || categoryIds.length ? "custom" : "all",
    productIds,
    categoryIds,
  };
}

export default function PlanDialog({
  open,
  onClose,
  saving,
  plan,
  products = [],
  categories = [],
  onSubmit,
}) {
  const walletEnabled = useWalletEnabled();
  const [form, setForm] = useState(() => planToForm(plan));
  const [query, setQuery] = useState("");

  if (!open) return null;

  /* With categories picked, list only their products (plus any already chosen). */
  const term = query.trim().toLowerCase();
  const matches = (name) => !term || String(name || "").toLowerCase().includes(term);
  const visibleCategories = categories.filter((category) => matches(category.name));
  const visibleProducts = (
    form.categoryIds.length
      ? products.filter(
          (product) =>
            form.categoryIds.includes(String(product.categoryId)) ||
            form.productIds.includes(product.id),
        )
      : products
  ).filter((product) => matches(product.name));

  function toggleScope(listName, id) {
    setForm((current) => {
      const list = current[listName];

      return {
        ...current,
        [listName]: list.includes(id)
          ? list.filter((value) => value !== id)
          : [...list, id],
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const body = {
      name: form.name,
      description: form.description,
      price: form.price,
      durationDays: form.durationDays,
      discountPercent: form.discountPercent,
      maxUsesPerMembership: form.maxUsesPerMembership || 0,
      maxUsesPerItem: form.maxUsesPerItem || 0,
      walletCredit: form.walletCredit || 0,
      benefits: form.benefitsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      applicableProductIds: form.scopeMode === "custom" ? form.productIds : [],
      applicableCategoryIds:
        form.scopeMode === "custom" ? form.categoryIds : [],
    };

    await onSubmit?.(body);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-md"
      title={plan ? "Edit plan" : "New membership plan"}
      saveType="submit"
      formId="membership-plan-form"
      saving={saving}
      saveLabel={plan ? "Save Changes" : "Create Plan"}
    >
      <AsyncSubmitForm
        id="membership-plan-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div>
          <Label>Name *</Label>
          <Input
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Gold"
            required
          />
        </div>
        <div>
          <Label>Description</Label>
          <Input
            value={form.description}
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
            placeholder="Best value for regulars"
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Price ₹ *</Label>
            <Input
              type="number"
              min="0"
              value={form.price}
              onChange={(event) =>
                setForm({ ...form, price: event.target.value })
              }
              required
            />
          </div>
          <div>
            <Label>Validity (days)</Label>
            <Input
              type="number"
              min="0"
              value={form.durationDays}
              onChange={(event) =>
                setForm({ ...form, durationDays: event.target.value })
              }
            />
          </div>
          <div>
            <Label>Discount %</Label>
            <Input
              type="number"
              min="0"
              max="100"
              value={form.discountPercent}
              onChange={(event) =>
                setForm({ ...form, discountPercent: event.target.value })
              }
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Max uses</Label>
            <Input
              type="number"
              min="0"
              value={form.maxUsesPerMembership}
              onChange={(event) =>
                setForm({ ...form, maxUsesPerMembership: event.target.value })
              }
              placeholder="∞"
            />
          </div>
          <div>
            <Label>Per item</Label>
            <Input
              type="number"
              min="0"
              value={form.maxUsesPerItem}
              onChange={(event) =>
                setForm({ ...form, maxUsesPerItem: event.target.value })
              }
              placeholder="∞"
            />
          </div>
          {walletEnabled && (
          <div>
            <Label>Wallet credit ₹</Label>
            <Input
              type="number"
              min="0"
              value={form.walletCredit}
              onChange={(event) =>
                setForm({ ...form, walletCredit: event.target.value })
              }
              placeholder="0"
            />
          </div>
          )}
        </div>
        <div>
          <Label>Benefits (one per line)</Label>
          <Textarea
            value={form.benefitsText}
            onChange={(event) =>
              setForm({ ...form, benefitsText: event.target.value })
            }
            rows={3}
            placeholder={
              "Free haircut every month\nPriority booking\nBirthday dessert"
            }
          />
        </div>

        <div>
          <Label>Discount applies to</Label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setForm({ ...form, scopeMode: "all" })}
              className={`rounded-xl border px-3 py-2 text-sm font-medium ${form.scopeMode === "all" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
            >
              Everything
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, scopeMode: "custom" })}
              className={`rounded-xl border px-3 py-2 text-sm font-medium ${form.scopeMode === "custom" ? "border-neutral-900 bg-primary text-primary-foreground" : "hover:bg-neutral-50"}`}
            >
              Selected items
            </button>
          </div>
        </div>

        {form.scopeMode === "custom" && (
          <div className="max-h-64 space-y-3 overflow-y-auto rounded-xl border p-3">
            {/* Enter must not submit the plan while searching. */}
            <div onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="Search categories and products"
                label="Search categories and products"
              />
            </div>
            {visibleCategories.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-bold text-muted-foreground">
                  Categories
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {visibleCategories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => toggleScope("categoryIds", category.id)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${form.categoryIds.includes(category.id) ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="mb-1 text-xs font-bold text-muted-foreground">
                Products / services
              </p>
              <div className="flex flex-wrap gap-1.5">
                {visibleProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => toggleScope("productIds", product.id)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${form.productIds.includes(product.id) ? "bg-primary text-primary-foreground" : "bg-neutral-100 hover:bg-neutral-200"}`}
                  >
                    {product.name}
                  </button>
                ))}
                {!visibleProducts.length && (
                  <p className="text-xs text-muted-foreground">
                    {!products.length ? "No products yet." : term ? "No matches." : "No products in the selected categories."}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </AsyncSubmitForm>
    </Modal>
  );
}

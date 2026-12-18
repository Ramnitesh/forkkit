"use client";

import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

/* What a plan covers and what it gives, read-only. */

const names = (ids, rows) => {
  const byId = new Map((rows || []).map((row) => [String(row.id), row.name]));
  return (ids || []).map((id) => byId.get(String(id)) || "Removed item");
};

function Section({ title, items, empty }) {
  return (
    <section>
      <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</h4>
      {items.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {items.map((item, index) => (
            <li key={`${item}-${index}`} className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs text-foreground">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

export default function PlanInfoDialog({ plan, products = [], categories = [], onClose }) {
  const categoryNames = names(plan.applicableCategoryIds, categories);
  const productNames = names(plan.applicableProductIds, products);
  const scoped = categoryNames.length + productNames.length > 0;
  const benefits = Array.isArray(plan.benefits) ? plan.benefits.filter(Boolean) : [];

  return (
    <Modal
      open
      onClose={onClose}
      title={plan.name}
      description="Where this plan applies and what members get"
      maxWidth="max-w-lg"
      footer={
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-5">
        {scoped ? (
          <>
            <Section title={`Categories (${categoryNames.length})`} items={categoryNames} empty="No categories selected." />
            <Section title={`Products (${productNames.length})`} items={productNames} empty="No products selected." />
          </>
        ) : (
          <Section title="Applies to" items={["All eligible orders and bookings"]} empty="" />
        )}
        <Section title={`Benefits (${benefits.length})`} items={benefits} empty="No benefits listed." />
      </div>
    </Modal>
  );
}

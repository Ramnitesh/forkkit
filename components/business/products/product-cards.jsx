"use client";

import { ChevronRight, Printer, Copy, Edit, Trash2 } from "lucide-react";
import { ProductIdentity, ProductPrice, ProductStock, stockOf } from "./product-cells";
import { CategoryHeading, EmptyCategory } from "./category-heading";
import RowActions from "@/components/common/row-actions";

/* Phone view: compact divided rows, as on the orders page. */
export function ProductCards({ groups, identity, stockProps, actionProps, openEdit, openNewInCat, addDisabled, labels }) {
  return (
    <div className="divide-y divide-border lg:hidden">
      {groups.map((group) => (
        <section key={group.category?.id || "uncategorised"} className="divide-y divide-border">
          <div className="bg-muted/70 px-3 py-2">
            <CategoryHeading group={group} onAdd={openNewInCat} addDisabled={addDisabled} />
          </div>

          {group.rows.length === 0 && (
            <div className="px-3 py-4">
              <EmptyCategory group={group} onAdd={openNewInCat} labels={labels} />
            </div>
          )}

          {group.rows.map((product) => (
            <div
              key={product.id}
              role="button"
              tabIndex={0}
              onClick={() => openEdit(product)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                openEdit(product);
              }}
              className="w-full px-3 py-2.5 text-left transition hover:bg-muted/50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <ProductIdentity product={product} {...identity} />
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-right">
                  <ProductPrice product={product} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2">
                {stockOf(product, identity.stockMode).tracked ? (
                  <ProductStock product={product} compact {...stockProps(product)} />
                ) : (
                  <span />
                )}
                <RowActions
                  label={`Actions for ${product.name}`}
                  actions={[
                    actionProps.showPrint && { label: "Print label", icon: Printer, onSelect: () => actionProps.onPrint(product) },
                    { label: "Edit", icon: Edit, onSelect: () => actionProps.onEdit(product) },
                    { label: "Copy", icon: Copy, onSelect: () => actionProps.onCopy(product) },
                    { label: "Delete", icon: Trash2, onSelect: () => actionProps.onDelete(product), destructive: true },
                  ]}
                />
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

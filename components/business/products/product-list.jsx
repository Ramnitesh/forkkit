"use client";

import { Plus } from "lucide-react";
import DataList from "@/components/common/data-list";
import EmptyState from "@/components/common/empty-state";
import ListSkeleton from "@/components/common/list-skeleton";
import { Button } from "@/components/ui/button";
import { categoryGroups } from "./category-groups";
import { CategoryHeading, EmptyCategory } from "./category-heading";
import { ProductIdentity, ProductPrice, ProductStock, productActions, stockOf } from "./product-cells";

/* The catalog, laid out like the orders list and grouped by category. */
export function ProductList({
  filtered,
  rows,
  pagination,
  cats,
  loading,
  t,
  labels,
  productLabel,
  q,
  stockFilter,
  barcodeFilter,
  salonMode,
  stockMode,
  hasProductBarcode,
  selectedCategories,
  openNewInCat,
  openEdit,
  openCopy,
  del,
  openLabelCustomizer,
}) {
  if (loading && !rows.length) return <ListSkeleton />;

  const narrowed = q || barcodeFilter || selectedCategories.length > 0 || (!salonMode && stockFilter !== "all");
  const groups = categoryGroups({
    cats,
    filtered,
    pageRows: rows,
    start: (pagination.page - 1) * pagination.pageSize,
    showEmpty: !narrowed,
  });
  const addDisabled = !t || loading;

  if (!groups.length) {
    return (
      <EmptyState
        title={labels.noItems}
        action={
          <Button size="sm" variant="outline" disabled={addDisabled} onClick={() => openNewInCat(selectedCategories[0])}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            {labels.addOne}
          </Button>
        }
      />
    );
  }

  const identity = { cats, salonMode, stockMode, hasProductBarcode };
  const actionProps = {
    showPrint: !salonMode && hasProductBarcode,
    onPrint: openLabelCustomizer,
    onCopy: openCopy,
    onEdit: openEdit,
    onDelete: del,
  };

  /* Diet (food) or Gender (salon, clinic...) per the business's label setting. */
  const labelOptions = productLabel?.enabled
    ? [...productLabel.options, ...(productLabel.third ? [productLabel.third] : [])]
    : [];
  const labelOf = (product) => {
    const fallback = productLabel?.kind === "gender" ? "unisex" : "veg";
    const value = product.diet || fallback;
    return labelOptions.find((o) => o.value === value)?.label || value;
  };

  const columns = [
    { key: "product", header: salonMode ? "Service" : "Product", cell: (product) => <ProductIdentity product={product} {...identity} /> },
    ...(productLabel?.enabled ? [{ key: "label", header: productLabel.title, cell: (product) => <span className="text-sm text-muted-foreground">{labelOf(product)}</span> }] : []),
    ...(stockMode ? [{ key: "stock", header: "Stock", cell: (product) => <ProductStock product={product} stockMode={stockMode} /> }] : []),
    { key: "price", header: "Price", className: "text-right", cell: (product) => <ProductPrice product={product} /> },
    { key: "actions", header: "Actions", className: "text-right" },
  ];

  /* On a narrow list the stock sits under the name instead of in its own column. */
  const card = (product) => (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0 flex-1">
        <ProductIdentity product={product} {...identity}>
          {stockOf(product, stockMode).tracked && <ProductStock product={product} stockMode={stockMode} />}
        </ProductIdentity>
      </div>
      <div className="shrink-0 text-right">
        <ProductPrice product={product} />
      </div>
    </div>
  );

  const sections = groups.map((group) => ({
    key: group.category?.id || "uncategorised",
    rows: group.rows,
    heading: <CategoryHeading group={group} onAdd={openNewInCat} addDisabled={addDisabled} />,
    emptyNote: <EmptyCategory group={group} onAdd={openNewInCat} labels={labels} />,
  }));

  return (
    <DataList
      columns={columns}
      groups={sections}
      renderCard={card}
      rowActions={(product) => productActions(product, actionProps)}
      onRowClick={openEdit}
      pagination={pagination}
      itemLabel={labels.items.toLowerCase()}
    />
  );
}

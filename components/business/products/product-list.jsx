"use client";

import { Plus } from "lucide-react";
import AppPagination from "@/components/ui/app-pagination";
import EmptyState from "@/components/common/empty-state";
import ListSkeleton from "@/components/common/list-skeleton";
import { Button } from "@/components/ui/button";
import { categoryGroups } from "./category-groups";
import { ProductCards } from "./product-cards";
import { ProductTable } from "./product-table";

/* The catalog, laid out like the orders list and grouped by category. */
export function ProductList({
  filtered,
  rows,
  pagination,
  cats,
  loading,
  t,
  labels,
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
  adjustStock,
  adjustingId,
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

  const view = {
    groups,
    labels,
    openEdit,
    openNewInCat,
    addDisabled,
    identity: { cats, salonMode, stockMode, hasProductBarcode },
    stockProps: (product) => ({ stockMode, onAdjust: adjustStock, adjusting: adjustingId === product.id }),
    actionProps: {
      showPrint: !salonMode && hasProductBarcode,
      onPrint: openLabelCustomizer,
      onCopy: openCopy,
      onEdit: openEdit,
      onDelete: del,
    },
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ProductCards {...view} />
      <ProductTable {...view} />
      {pagination.totalItems > 0 && (
        <AppPagination {...pagination} itemLabel={labels.items.toLowerCase()} className="bg-muted/50" />
      )}
    </div>
  );
}

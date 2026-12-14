"use client";

import Link from "next/link";
import {
  Plus,
  Edit,
  Trash2,
  Package,
  Scissors,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import RowActions from "@/components/common/row-actions";

export default function CategoryCard({
  c,
  count,
  isService,
  labels,
  cats,
  isFiltering,
  reorderingId,
  moveCategory,
  openEdit,
  del,
}) {
  const hasTemplate =
    (c.customVariants?.length || 0) +
      (c.customAddons?.length || 0) +
      Object.values(c.customFlags || {}).filter(Boolean).length >
    0;

  return (
    <div
      className="animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <Card className="group p-5 transition">
        {/* =================================================
            CATEGORY HEADER
        ================================================= */}

        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {/* REORDER BUTTONS - LEFT SIDE */}
            <div className="flex shrink-0 flex-col gap-0.5">
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={() => moveCategory(c.id, -1)}
                disabled={
                  isFiltering ||
                  reorderingId !== null ||
                  cats[0]?.id === c.id
                }
                title={
                  isFiltering ? "Clear filters to reorder" : "Move up"
                }
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>

              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={() => moveCategory(c.id, 1)}
                disabled={
                  isFiltering ||
                  reorderingId !== null ||
                  cats[cats.length - 1]?.id === c.id
                }
                title={
                  isFiltering
                    ? "Clear filters to reorder"
                    : "Move down"
                }
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </div>

            {/* CATEGORY ICON AND NAME */}
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted text-2xl">
                {c.icon || (isService ? "💇" : "🍽️")}
              </div>

              <div className="min-w-0">
                <div className="truncate font-bold">{c.name}</div>

                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  {isService ? (
                    <Scissors className="h-3 w-3" />
                  ) : (
                    <Package className="h-3 w-3" />
                  )}
                  {count}{" "}
                  {count === 1
                    ? labels.countSingular
                    : labels.countPlural}
                </div>
              </div>
            </div>
          </div>

          <RowActions
            className="sm:hidden"
            label={`Actions for ${c.name}`}
            actions={[
              { label: "Edit category", icon: Edit, onSelect: () => openEdit(c) },
              { label: "Delete category", icon: Trash2, onSelect: () => del(c), destructive: true },
            ]}
          />

          {/* EDIT AND DELETE - RIGHT SIDE */}
          <div className="hidden shrink-0 gap-1 opacity-70 transition group-hover:opacity-100 sm:flex">
            <Button
              size="icon"
              variant="ghost"
              onClick={() => openEdit(c)}
              title="Edit category"
            >
              <Edit className="h-3.5 w-3.5" />
            </Button>

            <Button
              size="icon"
              variant="ghost"
              onClick={() => del(c)}
              title="Delete category"
            >
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        </div>

        {/* =================================================
            CUSTOMIZATION BADGES
        ================================================= */}

        {hasTemplate && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {c.customVariants?.map((v, i) => (
              <span
                key={"v" + i}
                className={`rounded-full px-2 py-0.5 text-[10px] bg-muted text-muted-foreground`}
              >
                {v.name}: {v.options?.length || 0} options
              </span>
            ))}

            {c.customAddons?.length > 0 && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                {c.customAddons.length} {isService ? "extra" : "add-on"}
                {c.customAddons.length !== 1 ? "s" : ""}
              </span>
            )}

            {isService && c.customFlags?.allowCustomerNote && (
              <span className="rounded-full bg-warning-surface px-2 py-0.5 text-[10px] text-warning-foreground">
                Customer note
              </span>
            )}

            {!isService && c.customFlags?.allowCakeMessage && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                Custom message
              </span>
            )}
          </div>
        )}

        {/* =================================================
            CATEGORY ACTIONS
        ================================================= */}

        <div className="mt-4 flex items-center justify-between gap-2">
          <Link
            href={`/business/products?category=${c.id}`}
            className="flex-1"
          >
            <Button
              size="sm"
              variant="secondary"
              className="h-8 w-full"
            >
              {isService ? (
                <Scissors className="mr-1.5 h-3 w-3" />
              ) : (
                <Package className="mr-1.5 h-3 w-3" />
              )}

              {labels.productsButton}
            </Button>
          </Link>

          <Link
            href={`/business/products?new=1&category=${c.id}`}
            className="flex-1"
          >
            <Button
              size="sm"
              variant="secondary"
              className="h-8 w-full"
            >
              <Plus className="mr-1.5 h-3 w-3" />

              {labels.addProductButton}
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

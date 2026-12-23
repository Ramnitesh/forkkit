"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { DragHandle } from "@/components/common/drag-handle";

export default function CategoryCard({
  c,
  count,
  isService,
  labels,
  cats,
  isFiltering,
  reorderingId,
  moveCategory,
  sort,
  openEdit,
  del,
}) {
  const router = useRouter();
  const canReorder = !isFiltering && reorderingId === null;
  const canMoveUp = canReorder && cats[0]?.id !== c.id;
  const canMoveDown = canReorder && cats[cats.length - 1]?.id !== c.id;

  const hasTemplate =
    (c.customVariants?.length || 0) +
      (c.customAddons?.length || 0) +
      Object.values(c.customFlags || {}).filter(Boolean).length >
    0;

  /* The whole card opens the editor; its own buttons, links and menus keep their jobs. */
  const onCardClick = (event) => {
    if (!event.currentTarget.contains(event.target)) return; // menu portals bubble through React
    if (event.target.closest("a,button,[role='menuitem'],[role='menu']")) return;
    openEdit(c);
  };

  return (
    <div
      {...sort.itemProps(c.id)}
      className="animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <Card
        onClick={onCardClick}
        className={`group h-full cursor-pointer p-5 transition hover:border-primary/40 ${
          sort.draggingId === c.id ? "border-primary shadow-lg ring-2 ring-primary/30" : ""
        }`}
      >
        {/* =================================================
            CATEGORY HEADER
        ================================================= */}

        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {!isFiltering && (
              <DragHandle
                className="-ml-2"
                label={`Reorder ${c.name}`}
                {...sort.handleProps(c.id)}
              />
            )}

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
            className="self-center"
            label={`Actions for ${c.name}`}
            actions={[
              {
                label: labels.addProductButton,
                icon: Plus,
                onSelect: () => router.push(`/business/products?new=1&category=${c.id}`),
              },
              { label: "Move up", icon: ChevronUp, onSelect: () => moveCategory(c.id, -1), disabled: !canMoveUp },
              { label: "Move down", icon: ChevronDown, onSelect: () => moveCategory(c.id, 1), disabled: !canMoveDown },
              { label: "Edit category", icon: Edit, onSelect: () => openEdit(c) },
              { label: "Delete category", icon: Trash2, onSelect: () => del(c), destructive: true },
            ]}
          />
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

        </div>
      </Card>
    </div>
  );
}

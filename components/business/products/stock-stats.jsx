"use client";

import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  IndianRupee,
  Package,
  Barcode,
  Lock,
} from "lucide-react";
import Link from "next/link";
import StatCard from "@/components/common/stat-card";
import { featureDetailsHref } from "@/lib/growth/feature-upgrade";
import { inr } from "./product-codes";

/* How many of the plan's catalog places are used. */
export function AddedStat({ countLabel, itemsLabel }) {
  return (
    <StatCard
      icon={Package}
      labelTitle={`${itemsLabel} added`}
      label={
        <>
          <span className="sm:hidden">Added</span>
          <span className="hidden sm:inline">{itemsLabel} added</span>
        </>
      }
      value={countLabel}
      className="h-full"
    />
  );
}

export function StockStats({
  countLabel,
  itemsLabel,
  setStockFilter,
  stockFilter,
  inStockProducts,
  lowStockProducts,
  outOfStockProducts,
  items,
  hasProductBarcode,
  setBarcodeFilter,
  barcodeFilter,
  barcodeProductCount,
}) {
  return (
    <div className="mb-2 grid grid-cols-3 gap-2 sm:mb-3 sm:gap-3 lg:grid-cols-6">
      <AddedStat countLabel={countLabel} itemsLabel={itemsLabel} />
      <StatCard
        icon={IndianRupee}
        labelTitle="Inventory Value"
        label={
          <>
            <span className="sm:hidden">Value</span>
            <span className="hidden sm:inline">Inventory Value</span>
          </>
        }
        value={inr(
          items.reduce((sum, p) => {
            const tracked =
              p.stockQty !== null && p.stockQty !== undefined;

            const qty = tracked ? Math.max(0, Number(p.stockQty)) : 1;

            return sum + Number(p.discountPrice || p.price || 0) * qty;
          }, 0),
        )}
      />

      {hasProductBarcode ? (
        <button
          type="button"
          onClick={() => setBarcodeFilter((current) => !current)}
          aria-pressed={barcodeFilter}
          className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <StatCard
            icon={Barcode}
            labelTitle="Barcode added"
            label={
              <>
                <span className="sm:hidden">Barcode</span>
                <span className="hidden sm:inline">Barcode added</span>
              </>
            }
            value={barcodeProductCount}
            className={`h-full transition-colors ${barcodeFilter ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
          />
        </button>
      ) : (
        <Link
          href={featureDetailsHref("productBarcode")}
          title="See how Product Barcode helps"
          className="flex h-full min-h-[52px] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-amber-300 bg-amber-50 p-2.5 text-[8px] font-semibold text-amber-700 transition hover:border-amber-400 hover:bg-amber-100 sm:text-[9px]"
        >
          <span className="relative flex items-center justify-center">
            <Barcode className="h-3.5 w-3.5 opacity-50" />
            <Lock className="absolute -bottom-1 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-50" />
          </span>
          <span className="w-full truncate text-center">
            Barcode added
          </span>
        </Link>
      )}
      <button
        type="button"
        onClick={() =>
          setStockFilter((current) => (current === "in" ? "all" : "in"))
        }
        aria-pressed={stockFilter === "in"}
        className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <StatCard
          icon={CheckCircle2}
          labelTitle="In Stock"
          label={
            <>
              <span className="sm:hidden">In</span>
              <span className="hidden sm:inline">In Stock</span>
            </>
          }
          value={inStockProducts.length}
          className={`h-full transition-colors ${stockFilter === "in" ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
        />
      </button>
      <button
        type="button"
        onClick={() =>
          setStockFilter((current) => (current === "low" ? "all" : "low"))
        }
        aria-pressed={stockFilter === "low"}
        className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <StatCard
          icon={AlertTriangle}
          labelTitle="Low Stock"
          label={
            <>
              <span className="sm:hidden">Low</span>
              <span className="hidden sm:inline">Low Stock</span>
            </>
          }
          value={lowStockProducts.length}
          className={`h-full transition-colors ${stockFilter === "low" ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
        />
      </button>
      <button
        type="button"
        onClick={() =>
          setStockFilter((current) => (current === "out" ? "all" : "out"))
        }
        aria-pressed={stockFilter === "out"}
        className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <StatCard
          icon={XCircle}
          labelTitle="Out of Stock"
          label={
            <>
              <span className="sm:hidden">Out</span>
              <span className="hidden sm:inline">Out of Stock</span>
            </>
          }
          value={outOfStockProducts.length}
          className={`h-full transition-colors ${stockFilter === "out" ? "border-primary ring-1 ring-primary" : "hover:border-neutral-300"}`}
        />
      </button>
    </div>
  );
}

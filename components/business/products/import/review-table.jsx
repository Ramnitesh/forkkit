"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

import { ImportReviewList } from "@/components/common/import-review-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CategoryInput } from "@/components/business/products/import/category-input";

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";

function Field({ label, className = "", children }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-[11px] font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ReviewRow({ row, categories, changeRow, removeRow, stockMode, hasProductBarcode, productLabel }) {
  const input = (field, label, className, inputMode) => (
    <Field label={label} className={className}>
      <Input
        className="h-9"
        inputMode={inputMode}
        value={row[field]}
        onChange={(event) => changeRow(row.key, { [field]: event.target.value })}
      />
    </Field>
  );
  const hasVariants = row.product?.variants?.length > 0;

  return (
    <li className={`rounded-xl border border-border p-3 ${row.action === "skip" ? "opacity-60" : ""}`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {input("name", "Name", "col-span-2 sm:col-span-3")}
        <Field label="Category" className="col-span-2 sm:col-span-3">
          <CategoryInput
            value={row.category}
            categories={categories}
            onChange={(value) => changeRow(row.key, { category: value })}
          />
        </Field>
        {input("price", "Price", "sm:col-span-2", "decimal")}
        {input("discountPrice", "Discount price", "sm:col-span-2", "decimal")}
        {stockMode && input("stockQty", "Stock", "sm:col-span-2", "numeric")}
        {productLabel.enabled && (
          <Field label={productLabel.title} className="sm:col-span-2">
            <select
              className={selectClass}
              value={row.diet}
              onChange={(event) => changeRow(row.key, { diet: event.target.value })}
            >
              <option value="">{row.action === "update" ? "Keep as is" : "Default"}</option>
              {productLabel.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {hasProductBarcode && input("barcode", "Barcode", "sm:col-span-2")}
        {input("description", "Description", "col-span-2 sm:col-span-6")}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-xs">
          {row.errors.length > 0 && <p className="text-danger">{row.errors.join(". ")}</p>}
          {row.product && (
            <p className="text-muted-foreground">
              Already in your catalog as “{row.product.name}” at {row.product.price}.
              {hasVariants && row.action === "update" ? " Its variant prices will not change." : ""}
            </p>
          )}
          {!row.product && row.repeated && <p className="text-muted-foreground">Same name as an earlier row.</p>}
        </div>

        <select
          aria-label="What to do with this row"
          className={`${selectClass} !w-auto`}
          value={row.action}
          onChange={(event) => changeRow(row.key, { choice: event.target.value })}
        >
          {row.product ? <option value="update">Update</option> : <option value="create">Add</option>}
          <option value="skip">Skip</option>
        </select>
        <Button type="button" variant="ghost" size="icon" aria-label="Remove row" onClick={() => removeRow(row.key)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

export function ReviewTable({ rows, counts, categories = [], chooseForMatches, fillCategory, ...rowProps }) {
  const [category, setCategory] = useState("");
  const missingCategory = rows.some((row) => !row.category.trim());

  return (
    <div className="space-y-3">
      {counts.matched > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{counts.matched} already in your catalog:</span>
          <Button type="button" variant="outline" size="sm" onClick={() => chooseForMatches("skip")}>
            Skip all
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => chooseForMatches("update")}>
            Update all
          </Button>
        </div>
      )}

      {missingCategory && (
        <div className="flex gap-2">
          <CategoryInput
            value={category}
            categories={categories}
            onChange={setCategory}
            placeholder="Category for rows without one"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!category.trim()}
            onClick={() => fillCategory(category.trim())}
          >
            Apply
          </Button>
        </div>
      )}

      <ImportReviewList
        rows={rows}
        itemLabel="products"
        searchText={(row) => [row.name, row.category, row.price, row.discountPrice, row.barcode, row.description, row.product?.name].filter(Boolean).join(" ")}
        renderRow={(row) => <ReviewRow row={row} categories={categories} {...rowProps} />}
      />
    </div>
  );
}

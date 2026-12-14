"use client";

import { Minus, Plus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export function LabelPreview({
  labelProductSearch,
  setLabelProductSearch,
  labelProduct,
  selectLabelProduct,
  items,
  setLabelFormat,
  labelFormat,
  setShowLabelAdvanced,
  showLabelAdvanced,
  labelFields,
  setLabelFields,
  setPrintMedia,
  printMedia,
  setLabelQuantity,
  labelQuantity,
}) {
  return (
    <div className="space-y-5 p-5 md:p-6">
      <div className="rounded-xl border bg-primary/[0.03] p-3">
        <Label className="text-xs font-semibold">
          Product to print
        </Label>
        <Input
          value={labelProductSearch}
          onChange={(e) => setLabelProductSearch(e.target.value)}
          placeholder="Search by product name or barcode"
          className="mt-1.5 h-9"
        />
        <select
          value={labelProduct?.id || ""}
          onChange={(e) =>
            selectLabelProduct(
              items.find(
                (product) => String(product.id) === e.target.value,
              ),
            )
          }
          className="mt-2 h-10 w-full rounded-md border bg-white px-3 text-sm font-medium"
        >
          {items
            .filter((product) =>
              `${product.name} ${product.barcode || ""}`
                .toLowerCase()
                .includes(labelProductSearch.toLowerCase()),
            )
            .map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
                {product.barcode ? ` — ${product.barcode}` : ""}
              </option>
            ))}
        </select>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
            1. Label Preset
          </p>
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500">
            Perforated Ready
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            ["50 × 25 mm", "Standard"],
            ["70 × 35 mm", "Shelf Edge"],
            ["38 × 25 mm", "Bakery Fresh"],
            ["40 × 40 mm", "QR Matrix"],
          ].map(([format, name]) => (
            <button
              key={format}
              type="button"
              onClick={() => setLabelFormat(format)}
              className={`rounded-lg border p-2.5 text-left transition ${labelFormat === format ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-neutral-50"}`}
            >
              <span className="block text-xs font-bold text-neutral-900">
                {name}
              </span>
              <span className="mt-1 block font-mono text-[10px] text-muted-foreground">
                {format}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
            2. What to show
          </p>
          <button
            type="button"
            onClick={() =>
              setShowLabelAdvanced((visible) => !visible)
            }
            className="text-xs font-semibold text-primary hover:underline"
          >
            {showLabelAdvanced ? "Hide extras" : "More options"}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            ["name", "Product name"],
            ["price", "Price"],
            ["sku", "SKU"],
            ["barcode", "Barcode"],
            ["manufacturingDate", "Manufacturing date"],
            ["expiryDate", "Expiry date"],
            ...(showLabelAdvanced
              ? [
                  ["store", "Store name"],
                  ["diet", "Veg / Non-Veg"],
                ]
              : []),
          ].map(([key, field]) => (
            <label
              key={field}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${labelFields[key] ? "border-primary/30 bg-primary/5" : "bg-white hover:bg-neutral-50"}`}
            >
              <input
                type="checkbox"
                checked={labelFields[key]}
                onChange={(e) =>
                  setLabelFields((fields) => ({
                    ...fields,
                    [key]: e.target.checked,
                  }))
                }
                className="accent-primary"
              />
              {field}
            </label>
          ))}
        </div>
        {(labelFields.manufacturingDate ||
          labelFields.expiryDate) && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
            <span className="font-semibold">
              Dates on this label:
            </span>{" "}
            {labelFields.manufacturingDate && (
              <span>
                MFG {labelProduct?.manufacturingDate || "not set"}
              </span>
            )}
            {labelFields.manufacturingDate &&
              labelFields.expiryDate && (
                <span className="mx-1.5 text-amber-400">•</span>
              )}
            {labelFields.expiryDate && (
              <span>EXP {labelProduct?.expiryDate || "not set"}</span>
            )}
            {(!labelProduct?.manufacturingDate &&
              labelFields.manufacturingDate) ||
            (!labelProduct?.expiryDate && labelFields.expiryDate) ? (
              <span className="ml-2 text-amber-700">
                Add missing dates in Edit Product.
              </span>
            ) : null}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
            3. Printer type
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPrintMedia("sheet")}
              className={`rounded-lg border p-2 text-left text-xs ${printMedia === "sheet" ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-white hover:bg-neutral-50"}`}
            >
              <span className="block font-bold">
                A4 / big printer
              </span>
              <span className="text-[10px] text-muted-foreground">
                Many labels per sheet
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPrintMedia("thermal")}
              className={`rounded-lg border p-2 text-left text-xs ${printMedia === "thermal" ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-white hover:bg-neutral-50"}`}
            >
              <span className="block font-bold">
                Thermal / small printer
              </span>
              <span className="text-[10px] text-muted-foreground">
                Continuous label roll
              </span>
            </button>
          </div>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-700">
            4. Number of labels
          </p>
          <div className="mt-3 flex items-center gap-3 rounded-xl border bg-white p-2">
            <button
              type="button"
              onClick={() =>
                setLabelQuantity((quantity) =>
                  Math.max(1, quantity - 1),
                )
              }
              className="grid h-9 w-9 place-items-center rounded-lg border text-neutral-600 hover:bg-neutral-50"
              aria-label="Decrease label quantity"
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="min-w-12 text-center">
              <p className="text-lg font-bold leading-none">
                {labelQuantity}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                labels
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setLabelQuantity((quantity) =>
                  Math.min(999, quantity + 1),
                )
              }
              className="grid h-9 w-9 place-items-center rounded-lg border text-neutral-600 hover:bg-neutral-50"
              aria-label="Increase label quantity"
            >
              <Plus className="h-4 w-4" />
            </button>
            <div className="ml-auto text-right text-[11px] text-muted-foreground">
              Ready for
              <br />
              <span className="font-semibold text-neutral-700">
                browser print
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

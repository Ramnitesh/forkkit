"use client";

import { ScanLine, Printer, QrCode, Tag, Package, Settings, RefreshCw, ImportIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CatalogActions({
  salonMode,
  hasProductBarcode,
  setPrintMenuOpen,
  printMenuOpen,
  openLabelCustomizer,
  setLabelCustomizerOpen,
  openBulkStock,
  openImport,
  inline = false,
}) {
  return (
    <div className={inline ? "flex items-center" : "mb-4 flex justify-end sm:mb-5"}>
      <div className={`relative flex items-center gap-2 sm:static sm:flex-wrap ${inline ? "" : "w-full sm:w-auto"}`}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 flex-1 rounded-xl px-2 sm:h-9 sm:flex-none sm:px-3"
          onClick={openImport}
        >
          <ImportIcon className="mr-1.5 h-4 w-4 text-primary" />
          Import
        </Button>
        {!salonMode && (
          <div className={`grid gap-2 sm:flex sm:flex-none ${hasProductBarcode ? "flex-[2] grid-cols-2" : "flex-1 grid-cols-1"}`}>
            {hasProductBarcode && (
              <>
                <div className="sm:relative">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-10 w-full rounded-xl sm:h-9 sm:w-auto"
                    onClick={() => setPrintMenuOpen((value) => !value)}
                  >
                    <Printer className="mr-1.5 h-4 w-4 text-primary" />
                    Labels
                  </Button>

                  {printMenuOpen && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border bg-white py-2 shadow-xl sm:left-auto sm:right-0 sm:w-[22rem]">
                      <div className="flex items-center justify-between border-b px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                        <span>Label formats</span>
                        <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[9px] text-neutral-600">
                          4 standard
                        </span>
                      </div>
                      {[
                        [
                          QrCode,
                          "Product Barcode Labels",
                          "50 x 25 mm",
                          "Item name, MRP, barcode, batch & expiry",
                          "bg-primary/5 text-primary",
                        ],
                        [
                          Tag,
                          "Shelf Edge Price Tags",
                          "70 x 35 mm",
                          "Large price, SKU, product specs & diet icon",
                          "bg-neutral-100 text-neutral-600",
                        ],
                        [
                          Package,
                          "Bakery / Deli Expiry Stickers",
                          "38 x 25 mm",
                          "Baked-on date, best before & allergen info",
                          "bg-rose-50 text-rose-600",
                        ],
                        [
                          ScanLine,
                          "QR Code / Dynamic Matrix",
                          "40 x 40 mm",
                          "Menu item link, ingredients & digital info",
                          "bg-emerald-50 text-emerald-600",
                        ],
                      ].map(([Icon, name, format, description, color]) => (
                        <button
                          key={name}
                          type="button"
                          className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition hover:bg-neutral-50"
                          onClick={() => {
                            setPrintMenuOpen(false);
                            openLabelCustomizer(null, format);
                          }}
                        >
                          <span
                            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neutral-200/60 ${color}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-neutral-900">
                              {name}{" "}
                              <span className="ml-1 font-mono text-[10px] font-normal text-muted-foreground">
                                {format}
                              </span>
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-tight text-muted-foreground">
                              {description}
                            </span>
                          </span>
                        </button>
                      ))}
                      <div className="mt-1 space-y-1 border-t bg-neutral-50/60 p-1.5">
                        <button
                          type="button"
                          className="flex w-full items-center justify-between rounded-md px-2 py-2 text-xs font-medium text-neutral-700 hover:bg-white"
                          onClick={() => {
                            setPrintMenuOpen(false);
                            openLabelCustomizer();
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <Settings className="h-4 w-4 text-primary" />
                            Configure custom template
                          </span>
                          <span className="text-neutral-400">→</span>
                        </button>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between rounded-md px-2 py-2 text-xs font-medium text-neutral-700 hover:bg-white"
                          onClick={() => {
                            setPrintMenuOpen(false);
                            setLabelCustomizerOpen(true);
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <Printer className="h-4 w-4 text-neutral-500" />
                            Printer setup
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-emerald-600">
                            Connected
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 w-full rounded-xl px-2 sm:h-9 sm:w-auto sm:px-3"
              onClick={openBulkStock}
            >
              <RefreshCw className="mr-1.5 h-4 w-4 shrink-0 text-primary" />
              <span className="sm:hidden">Bulk stock</span>
              <span className="hidden sm:inline">Bulk Stock Update</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

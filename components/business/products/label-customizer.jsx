"use client";

import { QrCode, Settings, Printer } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LabelPreview } from "./label-preview";
import { LabelSettings } from "./label-settings";

export function LabelCustomizer({
  labelCustomizerOpen,
  setLabelCustomizerOpen,
  labelFormat,
  labelFields,
  batch,
  bestBefore,
  printLabels,
  labelQuantity,
  labelProductSearch,
  setLabelProductSearch,
  labelProduct,
  selectLabelProduct,
  items,
  setLabelFormat,
  setShowLabelAdvanced,
  showLabelAdvanced,
  setLabelFields,
  setPrintMedia,
  printMedia,
  setLabelQuantity,
  t,
  cats,
}) {
  return (
    <Dialog
      open={labelCustomizerOpen}
      onOpenChange={setLabelCustomizerOpen}
    >
      <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl overflow-hidden p-0 sm:w-full">
        <div className="flex items-center justify-between bg-neutral-900 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <DialogTitle className="text-base">
                Label & Barcode Customizer
              </DialogTitle>
              <p className="text-[11px] text-white/70">
                Design sticker layout, select fields and print directly to
                thermal/A4.
              </p>
            </div>
          </div>
        </div>

        <div className="grid max-h-[75vh] gap-0 overflow-y-auto lg:grid-cols-[1.15fr_.85fr]">
          <LabelPreview
            labelProductSearch={labelProductSearch}
            setLabelProductSearch={setLabelProductSearch}
            labelProduct={labelProduct}
            selectLabelProduct={selectLabelProduct}
            items={items}
            setLabelFormat={setLabelFormat}
            labelFormat={labelFormat}
            setShowLabelAdvanced={setShowLabelAdvanced}
            showLabelAdvanced={showLabelAdvanced}
            labelFields={labelFields}
            setLabelFields={setLabelFields}
            setPrintMedia={setPrintMedia}
            printMedia={printMedia}
            setLabelQuantity={setLabelQuantity}
            labelQuantity={labelQuantity}
          />

          <LabelSettings
            printMedia={printMedia}
            labelFormat={labelFormat}
            labelFields={labelFields}
            t={t}
            labelProduct={labelProduct}
            items={items}
            cats={cats}
            labelQuantity={labelQuantity}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-neutral-50 px-6 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              localStorage.setItem(
                "product-label-template",
                JSON.stringify({
                  labelFormat,
                  labelFields,
                  batch,
                  bestBefore,
                }),
              );
              toast.success("Default label template saved");
            }}
          >
            <Settings className="mr-1.5 h-3.5 w-3.5" />
            Save as Default Template
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLabelCustomizerOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={printLabels}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print {labelQuantity} Label{labelQuantity !== 1 ? "s" : ""}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

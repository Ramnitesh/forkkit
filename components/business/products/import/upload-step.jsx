"use client";

import { Download, Loader2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ACCEPTED_FILES, MAX_FILES, MAX_PDF_PAGES } from "@/lib/catalog/import/read-files";

export function UploadStep({ reading, progress, readFiles, hasProductBarcode }) {
  const download = async () => {
    const { downloadTemplate } = await import("@/lib/catalog/import/sheet");
    downloadTemplate({ withBarcode: hasProductBarcode });
  };

  if (reading) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-foreground">{progress || "Reading files"}</p>
        <p className="text-xs text-muted-foreground">Images and scanned pages can take a minute.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-10 text-center transition hover:bg-muted/50">
        <Upload className="h-6 w-6 text-primary" />
        <span className="text-sm font-semibold text-foreground">Choose Excel, CSV, PDF or image files</span>
        <span className="text-xs text-muted-foreground">
          Up to {MAX_FILES} files, 15 MB each. PDFs up to {MAX_PDF_PAGES} pages.
        </span>
        <input
          type="file"
          multiple
          accept={ACCEPTED_FILES}
          className="sr-only"
          onChange={(event) => {
            const files = Array.from(event.target.files || []);
            event.target.value = "";
            readFiles(files);
          }}
        />
      </label>

      <p className="text-xs text-muted-foreground">
        Excel and CSV give the most accurate results. Photos and scans are read on your device and work best with
        clear, straight, printed English text. Handwriting and decorative menus are often misread, and the ₹ sign is
        sometimes read as a digit, so check every row and price before saving.
      </p>

      <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={download}>
        <Download className="mr-1.5 h-4 w-4 text-primary" />
        Download Excel template
      </Button>
    </div>
  );
}

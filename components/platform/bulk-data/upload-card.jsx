"use client";

/* The drop area for the Excel file. */

import { Loader2, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function UploadCard({
  fileInputRef,
  parseWorkbookFile,
  readingFile,
  fileName,
  uploadError,
  selectedFile,
  resetImport,
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Upload Excel File
          </h2>
          <p className="text-sm text-slate-500">
            Drag &amp; drop or choose .xlsx file
          </p>
        </div>

        {selectedFile && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetImport}
            className="border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            <X className="mr-2 h-4 w-4" />
            Reset
          </Button>
        )}
      </div>

      <div
        className="flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50"
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const droppedFile = event.dataTransfer.files?.[0];
          parseWorkbookFile(droppedFile);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx"
          className="hidden"
          onChange={(event) => parseWorkbookFile(event.target.files?.[0])}
        />

        {readingFile ? (
          <div className="flex flex-col items-center gap-3 text-slate-600">
            <Loader2 className="h-8 w-8 animate-spin" />
            <div className="font-medium">Reading Excel...</div>
          </div>
        ) : (
          <>
            <UploadCloud className="mb-4 h-12 w-12 text-slate-400" />
            <div className="text-base font-medium text-slate-700">
              {fileName || "Choose .xlsx file"}
            </div>
            <div className="mt-2 text-sm text-slate-500">
              Drag &amp; drop or choose .xlsx file
            </div>
          </>
        )}
      </div>

      {uploadError && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {uploadError}
        </div>
      )}
    </Card>
  );
}

"use client";

import { Download, Loader2, Trash2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ImportProgress } from "@/components/common/import-progress";
import { ImportReviewList } from "@/components/common/import-review-list";
import { Input } from "@/components/ui/input";
import Modal from "@/components/ui/modal";
import { ACCEPTED_FILES } from "@/lib/business/customer-import/sheet";

import { useCustomerImport } from "./use-customer-import";

function UploadStep({ reading, readFile }) {
  const download = async () => {
    const { downloadTemplate } = await import("@/lib/business/customer-import/sheet");
    downloadTemplate();
  };

  if (reading) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-foreground">Reading file</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-10 text-center transition hover:bg-muted/50">
        <Upload className="h-6 w-6 text-primary" />
        <span className="text-sm font-semibold text-foreground">Choose an Excel or CSV file</span>
        <span className="text-xs text-muted-foreground">Columns: phone, name (or first and last name) and email. Headings can be worded loosely. Up to 10 MB and 20,000 rows.</span>
        <input
          type="file"
          accept={ACCEPTED_FILES}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            readFile(file);
          }}
        />
      </label>

      <p className="text-xs text-muted-foreground">
        Customers whose phone number is already in your store are skipped, never changed.
      </p>

      <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={download}>
        <Download className="mr-1.5 h-4 w-4 text-primary" />
        Download Excel template
      </Button>
    </div>
  );
}

function ReviewRow({ row, changeRow, removeRow }) {
  const input = (field, label, className) => (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-[11px] font-medium text-muted-foreground">{label}</span>
      <Input className="h-9" value={row[field]} onChange={(event) => changeRow(row.key, { [field]: event.target.value })} />
    </label>
  );

  return (
    <li className={`rounded-xl border border-border p-3 ${row.repeated ? "opacity-60" : ""}`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {input("name", "Name", "col-span-2 sm:col-span-2")}
        {input("phone", "Phone", "col-span-2 sm:col-span-2")}
        {input("email", "Email", "col-span-2 sm:col-span-2")}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0 flex-1">
          {row.errors.length > 0 && <p className="text-danger">{row.errors.join(". ")}</p>}
          {row.repeated && !row.errors.length && (
            <p className="text-muted-foreground">Same phone as an earlier row, so it is skipped.</p>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Remove row" onClick={() => removeRow(row.key)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

export function ImportDialog({ open, onClose, onImported }) {
  const state = useCustomerImport({ onImported });
  const { rows, counts, status } = state;
  const reviewing = status === "review" || status === "saving";
  const saving = status === "saving";

  const close = () => {
    state.reset();
    onClose();
  };

  const save = async () => {
    if (await state.save()) close();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Import customers"
      description={
        reviewing
          ? `${counts.add} to add${counts.repeated ? `, ${counts.repeated} repeated` : ""}.`
          : "Nothing is saved until you review the rows."
      }
      maxWidth="max-w-3xl"
      closeDisabled={saving || status === "reading"}
      closeOnBackdrop={false}
      footer={
        reviewing ? (
          <>
            {saving && <ImportProgress done={state.saveProgress.done} total={state.saveProgress.total} />}
            {state.error && (
              <p role="alert" className="w-full text-sm text-danger">
                {state.error}
              </p>
            )}
            {counts.invalid > 0 && (
              <span className="w-full text-xs text-danger sm:mr-auto sm:w-auto">
                {counts.invalid} {counts.invalid === 1 ? "row needs" : "rows need"} fixing
              </span>
            )}
            <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={state.reset} disabled={saving}>
              Start over
            </Button>
            <Button type="button" className="flex-1 sm:flex-none" onClick={save} disabled={saving || counts.invalid > 0 || counts.add === 0}>
              {saving ? "Saving..." : `Import ${counts.add}`}
            </Button>
          </>
        ) : null
      }
    >
      {!reviewing && state.error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      {reviewing ? (
        <div className="space-y-3">
          <section className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Columns found in your file</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
              {state.columns.map((column) => (
                <li key={column.label} className="break-words">
                  {column.from.map((heading) => `“${heading}”`).join(" + ")} → {column.label}
                  {column.guessed ? " (guessed from its values)" : ""}
                </li>
              ))}
            </ul>
            {state.columns.find((column) => column.label === "Name")?.from.length > 1 && (
              <p className="mt-1">Name parts are joined with a space, in the order first, middle, last.</p>
            )}
          </section>
        <ImportReviewList
          rows={rows}
          itemLabel="customers"
          searchText={(row) => [row.name, row.phone, row.email].filter(Boolean).join(" ")}
          renderRow={(row) => <ReviewRow row={row} changeRow={state.changeRow} removeRow={state.removeRow} />}
        />
        </div>
      ) : (
        <UploadStep reading={status === "reading"} readFile={state.readFile} />
      )}
    </Modal>
  );
}

"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { MAX_IMPORT_ROWS, rowErrors, rowPhone } from "@/lib/business/customer-import/rows.mjs";
import { checkFile } from "@/lib/business/customer-import/sheet";

/* State of one upload: choose a file → review → save. */
export function useCustomerImport({ onImported }) {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("upload");
  const [error, setError] = useState("");
  const nextKey = useRef(0);

  const reviewed = useMemo(() => {
    const seen = new Set();

    return rows.map((row) => {
      const phone = rowPhone(row);
      const repeated = Boolean(phone) && seen.has(phone);
      if (phone) seen.add(phone);

      return { ...row, repeated, errors: rowErrors(row) };
    });
  }, [rows]);

  const counts = useMemo(
    () => ({
      add: reviewed.filter((row) => !row.errors.length && !row.repeated).length,
      invalid: reviewed.filter((row) => row.errors.length).length,
      repeated: reviewed.filter((row) => row.repeated && !row.errors.length).length,
    }),
    [reviewed],
  );

  const reset = () => {
    setRows([]);
    setStatus("upload");
    setError("");
  };

  const readFile = async (file) => {
    if (!file) return;

    const problem = checkFile(file);
    if (problem) return setError(problem);

    setError("");
    setStatus("reading");

    try {
      const { readSheetRows } = await import("@/lib/business/customer-import/sheet");
      const found = await readSheetRows(file);

      if (!found.length) throw new Error("No customers were found in the file.");
      if (found.length > MAX_IMPORT_ROWS) {
        throw new Error(`Found ${found.length} rows. Import up to ${MAX_IMPORT_ROWS} at a time.`);
      }

      setRows(found.map((row) => ({ ...row, key: (nextKey.current += 1) })));
      setStatus("review");
    } catch (readError) {
      console.error("Customer import read error:", readError);
      setError(readError?.message || "Could not read the file.");
      setStatus("upload");
    }
  };

  const changeRow = (key, patch) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const removeRow = (key) => setRows((current) => current.filter((row) => row.key !== key));

  const save = async () => {
    setStatus("saving");
    setError("");

    try {
      const response = await fetch("/api/business/customers/import", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          rows: reviewed
            .filter((row) => !row.repeated)
            .map(({ name, phone, email }) => ({ name, phone, email })),
        }),
      });
      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Import failed.");

      toast.success(
        data.skipped
          ? `${data.created} added, ${data.skipped} skipped (already customers).`
          : `${data.created} customers added.`,
      );
      await onImported();
      return true;
    } catch (saveError) {
      setError(saveError?.message || "Import failed.");
      setStatus("review");
      return false;
    }
  };

  return { rows: reviewed, counts, status, error, reset, readFile, changeRow, removeRow, save };
}

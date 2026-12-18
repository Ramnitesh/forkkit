"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { matchRows } from "@/lib/catalog/import/match.mjs";
import { checkFiles, readImportFiles } from "@/lib/catalog/import/read-files";
import { MAX_IMPORT_ROWS, emptyRow, rowErrors } from "@/lib/catalog/import/rows.mjs";

/* State of one upload: choose files → read them → review → save. */
export function useProductImport({ items, outletId, onImported }) {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("upload");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const nextKey = useRef(0);

  const reviewed = useMemo(() => {
    const matches = matchRows(rows, items);

    return rows.map((row, index) => {
      const { product, repeated } = matches[index];
      /* A new row is added; one the store has, or a repeat, is left alone. */
      let action = row.choice || (product || repeated ? "skip" : "create");
      if (action === "update" && !product) action = "create";

      return { ...row, action, product, repeated, errors: rowErrors(row, action) };
    });
  }, [rows, items]);

  const counts = useMemo(() => {
    const total = (test) => reviewed.filter(test).length;
    return {
      create: total((row) => row.action === "create"),
      update: total((row) => row.action === "update"),
      skip: total((row) => row.action === "skip"),
      invalid: total((row) => row.errors.length),
      matched: total((row) => row.product),
    };
  }, [reviewed]);

  const reset = () => {
    setRows([]);
    setStatus("upload");
    setError("");
    setErrorCode("");
    setProgress("");
  };

  const readFiles = async (files) => {
    if (!files.length) return;

    const problem = checkFiles(files);
    if (problem) return setError(problem);

    setError("");
    setStatus("reading");

    try {
      const found = await readImportFiles(files, setProgress);

      if (!found.length) throw new Error("No products were found in the file.");
      if (found.length > MAX_IMPORT_ROWS) {
        throw new Error(`Found ${found.length} rows. Import up to ${MAX_IMPORT_ROWS} at a time.`);
      }

      setRows(found.map((row) => ({ ...emptyRow(row), key: (nextKey.current += 1) })));
      setStatus("review");
    } catch (readError) {
      console.error("Product import read error:", readError);
      setError(readError?.message || "Could not read the file.");
      setStatus("upload");
    }
  };

  const changeRow = (key, patch) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const removeRow = (key) => setRows((current) => current.filter((row) => row.key !== key));

  const chooseForMatches = (choice) => {
    const keys = new Set(reviewed.filter((row) => row.product).map((row) => row.key));
    setRows((current) => current.map((row) => (keys.has(row.key) ? { ...row, choice } : row)));
  };

  const fillCategory = (category) =>
    setRows((current) => current.map((row) => (row.category.trim() ? row : { ...row, category })));

  const save = async () => {
    setStatus("saving");
    setError("");
    setErrorCode("");

    try {
      const response = await fetch("/api/business/products/import", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          outletId: outletId && outletId !== "all" ? outletId : null,
          rows: reviewed
            .filter((row) => row.action !== "skip")
            .map(({ key, choice, product, repeated, errors, ...row }) => ({
              ...row,
              productId: product?.id,
            })),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorCode(data.code || "");
        throw new Error(data.error || "Import failed.");
      }

      toast.success(`${data.created} added, ${data.updated} updated.`);
      await onImported();
      return true;
    } catch (saveError) {
      setError(saveError?.message || "Import failed.");
      setStatus("review");
      return false;
    }
  };

  return {
    rows: reviewed,
    counts,
    status,
    progress,
    error,
    errorCode,
    reset,
    readFiles,
    changeRow,
    removeRow,
    chooseForMatches,
    fillCategory,
    save,
  };
}

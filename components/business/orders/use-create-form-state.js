"use client";

import { useState } from "react";

/* The create form and the catalog picker. */
export function useCreateFormState() {
  // Catalog search picker (edit view / create view)
  const [catalogProducts, setCatalogProducts] = useState([]);

  const [catalogCategories, setCatalogCategories] = useState([]);

  const [pickerOpen, setPickerOpen] = useState(false);

  const [pickerTarget, setPickerTarget] = useState("edit");

  // Create-new-record form
  const [createOpen, setCreateOpen] = useState(false);

  const [creating, setCreating] = useState(false);

  const [createForm, setCreateForm] = useState({
    customer: { name: "", phone: "", address: "" },
    mode: "pickup",
    scheduledAt: "",
    notes: "",
    items: [],
  });

  return {
    catalogProducts,
    setCatalogProducts,
    catalogCategories,
    setCatalogCategories,
    pickerOpen,
    setPickerOpen,
    pickerTarget,
    setPickerTarget,
    createOpen,
    setCreateOpen,
    creating,
    setCreating,
    createForm,
    setCreateForm,
  };
}

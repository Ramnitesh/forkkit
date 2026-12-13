"use client";

import ConfirmDialog from "@/components/ui/confirm-dialog";

export function DeleteProductDialog({ confirmDelete, labels, setConfirmDelete, handleDeleteProduct }) {
  return (
    <ConfirmDialog
      open={confirmDelete.open}
      title={`Delete ${labels.item.toLowerCase()}?`}
      message={
        <>
          Are you sure you want to delete{" "}
          <span className="font-semibold text-red-600">
            "{confirmDelete.product?.name}"
          </span>
          ? This action cannot be undone.
        </>
      }
      confirmText="Delete"
      cancelText="Cancel"
      onCancel={() =>
        setConfirmDelete({
          open: false,
          product: null,
        })
      }
      onConfirm={handleDeleteProduct}
    />
  );
}

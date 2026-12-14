"use client";

import ConfirmDialog from "@/components/ui/confirm-dialog";

export default function DeleteCategoryDialog({
  isService,
  labels,
  confirmDelete,
  setConfirmDelete,
  handleConfirmDeleteCategory,
}) {
  return (
    <ConfirmDialog
      open={confirmDelete.open}
      title={labels.deleteTitle}
      message={
        <>
          {isService
            ? `Are you sure you want to delete this service category? `
            : `Are you sure you want to delete `}
          {isService ? (
            <>This action cannot be undone.</>
          ) : (
            <>
              <span className="font-semibold text-danger">
                "{confirmDelete.category?.name}"
              </span>
              ? This action cannot be undone.
            </>
          )}
        </>
      }
      confirmText="Delete"
      cancelText="Cancel"
      onCancel={() =>
        setConfirmDelete({
          open: false,
          category: null,
        })
      }
      onConfirm={handleConfirmDeleteCategory}
    />
  );
}

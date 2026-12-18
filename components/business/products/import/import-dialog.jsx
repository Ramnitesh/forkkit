"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import Modal from "@/components/ui/modal";

import { ImportProgress } from "@/components/common/import-progress";

import { ReviewTable } from "./review-table";
import { UploadStep } from "./upload-step";
import { useProductImport } from "./use-product-import";

export function ImportDialog({
  open,
  onClose,
  title,
  items,
  categories,
  outletId,
  onImported,
  productLimit,
  upgradeHref,
  stockMode,
  hasProductBarcode,
  productLabel,
}) {
  const state = useProductImport({ items, outletId, onImported });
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
      title={title}
      description={
        reviewing
          ? `${counts.create} to add, ${counts.update} to update, ${counts.skip} to skip.${
              productLimit ? ` Your plan allows ${productLimit} in total.` : ""
            }`
          : "Nothing is saved until you review the rows."
      }
      maxWidth="max-w-3xl"
      closeDisabled={saving || status === "reading"}
      closeOnBackdrop={false}
      footer={
        reviewing ? (
          <>
            {/* In the footer, which stays in view however far the rows are scrolled. */}
            {saving && <ImportProgress done={state.saveProgress.done} total={state.saveProgress.total} />}
            {state.error && (
              <p role="alert" className="w-full text-sm text-danger">
                {state.error}
                {upgradeHref && ["PRODUCT_LIMIT_REACHED", "CATEGORY_LIMIT_REACHED"].includes(state.errorCode) && (
                  <>
                    {" "}
                    <Link href={upgradeHref} className="font-semibold underline underline-offset-2 hover:opacity-80">
                      Enable a catalog feature
                    </Link>
                  </>
                )}
              </p>
            )}
            {counts.invalid > 0 && (
              <span className="w-full text-xs text-danger sm:mr-auto sm:w-auto">{counts.invalid} {counts.invalid === 1 ? "row needs" : "rows need"} fixing</span>
            )}
            <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={state.reset} disabled={saving}>
              Start over
            </Button>
            <Button
              type="button"
              className="flex-1 sm:flex-none"
              onClick={save}
              disabled={saving || counts.invalid > 0 || counts.create + counts.update === 0}
            >
              {saving ? "Saving..." : `Import ${counts.create + counts.update}`}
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
        <ReviewTable
          rows={rows}
          counts={counts}
          categories={categories}
          changeRow={state.changeRow}
          removeRow={state.removeRow}
          chooseForMatches={state.chooseForMatches}
          fillCategory={state.fillCategory}
          stockMode={stockMode}
          hasProductBarcode={hasProductBarcode}
          productLabel={productLabel}
        />
      ) : (
        <UploadStep
          reading={status === "reading"}
          progress={state.progress}
          readFiles={state.readFiles}
          hasProductBarcode={hasProductBarcode}
        />
      )}
    </Modal>
  );
}

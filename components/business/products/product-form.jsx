"use client";

import Modal from "@/components/ui/modal";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ExpiryDates } from "./expiry-dates";
import { BarcodeSection } from "./barcode-section";
import { PhotosSection } from "./photos-section";
import { VariantsSection } from "./variants-section";
import { AddonsSection } from "./addons-section";
import { GstSection } from "./gst-section";

export function ProductForm({
  open,
  uploadingImage,
  setMatrixUndoSnapshot,
  setOpen,
  editing,
  labels,
  save,
  saving,
  f,
  onCategoryChange,
  cats,
  currentCat,
  setF,
  stockMode,
  schema,
  salonMode,
  productMessage,
  productLabel,
  hasProductBarcode,
  totalImageCount,
  imageLimit,
  freePlan,
  selectProductImages,
  removeProductImage,
  pendingImageFiles,
  pendingImagePreviews,
  removePendingImage,
  existingImageCount,
  pendingDeletedImages,
  combinationPricingSelected,
  updateVariantOption,
  matrixUndoSnapshot,
  undoGeneratePriceMatrix,
  generatePriceMatrix,
  updateVariantCombination,
  updateAddon,
}) {
  /* Changing category re-applies its template, which would wipe these. */
  const hasVariants = (f.variants || []).some((v) => v.name?.trim());
  const hasAddons = (f.addons || []).some((a) => a.name?.trim());
  const categoryLocked = hasVariants || hasAddons;
  const lockedWhat = hasVariants && hasAddons ? "variants and add-ons" : hasVariants ? "variants" : "add-ons";

  return (
    <Modal
      open={open}
      onClose={() => {
        if (uploadingImage) {
          return;
        }

        setMatrixUndoSnapshot(null);
        setOpen(false);
      }}
      closeDisabled={Boolean(uploadingImage)}
      maxWidth="max-w-2xl"
      title={editing ? `Edit ${labels.item.toLowerCase()}` : labels.newItem}
      onSave={save}
      requireChanges={Boolean(editing)}
      saving={saving}
      saveLabel={editing ? "Save Changes" : labels.addItem}
      bodyClassName="space-y-4"
    >
      <div className="space-y-4">
        {/* =================================================
              CATEGORY
          ================================================= */}

        <div>
          <Label>Category *</Label>

          <Select
            value={f.categoryId}
            onValueChange={onCategoryChange}
            disabled={!cats.length || categoryLocked}
          >
            <SelectTrigger>
              <SelectValue placeholder={cats.length ? "Choose category" : "No categories yet"} />
            </SelectTrigger>

            <SelectContent>
              {cats.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="mr-2">{c.icon}</span>

                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {categoryLocked && (
            <p className="mt-2 text-xs text-danger">
              The category can't be changed while this item has {lockedWhat}.
              Remove all {lockedWhat} first, then pick a different category.
            </p>
          )}

          {!cats.length && (
            <p className="mt-2 text-xs text-danger">
              There are no categories to choose from. Add a category first, then
              come back to change this one.
            </p>
          )}

          {cats.length > 0 && f.categoryId && !currentCat && (
            <p className="mt-2 text-xs text-danger">
              This item's current category no longer exists. Pick a new one from
              the list.
            </p>
          )}
        </div>

        {/* =================================================
              NAME
          ================================================= */}

        <div>
          <Label>{labels.item} name *</Label>

          <Input
            placeholder={labels.namePlaceholder}
            value={f.name}
            maxLength={50}
            onChange={(e) =>
              setF({
                ...f,
                name: e.target.value,
              })
            }
          />
        </div>

        {/* =================================================
              DESCRIPTION
          ================================================= */}

        <div>
          <Label>Description</Label>

          <Textarea
            placeholder={labels.descriptionPlaceholder}
            maxLength={500}
            value={f.description}
            onChange={(e) =>
              setF({
                ...f,
                description: e.target.value,
              })
            }
            rows={2}
          />
        </div>

        {/* =================================================
              PRICE
          ================================================= */}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Price (₹) *</Label>

            <Input
              type="number"
              placeholder="499"
              value={f.price}
              maxLength={5}
              onChange={(e) =>
                setF({
                  ...f,
                  price: e.target.value,
                })
              }
            />
          </div>

          <div>
            <Label>Discount price (₹)</Label>

            <Input
              type="number"
              placeholder="optional"
              value={f.discountPrice}
              maxLength={5}
              onChange={(e) =>
                setF({
                  ...f,
                  discountPrice: e.target.value,
                })
              }
            />
          </div>
        </div>

        {/* =================================================
              VARIANTS
          ================================================= */}

        {schema.showVariants && (
          <VariantsSection
            combinationPricingSelected={combinationPricingSelected}
            labels={labels}
            f={f}
            updateVariantOption={updateVariantOption}
            setF={setF}
            matrixUndoSnapshot={matrixUndoSnapshot}
            undoGeneratePriceMatrix={undoGeneratePriceMatrix}
            generatePriceMatrix={generatePriceMatrix}
            updateVariantCombination={updateVariantCombination}
          />
        )}

        {/* =================================================
              ADDONS
          ================================================= */}

        {schema.showAddons && (
          <AddonsSection labels={labels} f={f} updateAddon={updateAddon} />
        )}

        {/* =================================================
              STOCK (retail only)
          ================================================= */}

        {stockMode && (
          <div>
            <Label>Stock quantity</Label>

            <Input
              type="number"
              min="0"
              placeholder="Leave blank if not tracked"
              value={f.stockQty}
              onChange={(e) =>
                setF({
                  ...f,
                  stockQty: e.target.value,
                })
              }
            />

            <p className="mt-1 text-xs text-muted-foreground">
              Set to 0 to mark it out of stock. Leave blank to sell without a
              limit.
            </p>
          </div>
        )}

        {stockMode && (
          <div>
            <Label>SKU</Label>

            <Input
              maxLength={64}
              placeholder="Optional, e.g. TSH-BLK-M"
              value={f.sku || ""}
              onChange={(e) => setF({ ...f, sku: e.target.value })}
            />

            <p className="mt-1 text-xs text-muted-foreground">
              Your own code for this item. You can search by it on the products page and at the register.
            </p>
          </div>
        )}

        <GstSection f={f} setF={setF} />

        {schema.showExpiryDates && (
          <ExpiryDates
            hasProductBarcode={hasProductBarcode}
            f={f}
            setF={setF}
          />
        )}

        {/* =================================================
              BARCODE & PRINT LABEL
          ================================================= */}

        {!salonMode && (
          <BarcodeSection
            hasProductBarcode={hasProductBarcode}
            f={f}
            setF={setF}
            schema={schema}
          />
        )}

        {/* =================================================
              IMAGES
          ================================================= */}

        <PhotosSection
          salonMode={salonMode}
          totalImageCount={totalImageCount}
          imageLimit={imageLimit}
          freePlan={freePlan}
          labels={labels}
          uploadingImage={uploadingImage}
          selectProductImages={selectProductImages}
          f={f}
          removeProductImage={removeProductImage}
          pendingImageFiles={pendingImageFiles}
          pendingImagePreviews={pendingImagePreviews}
          saving={saving}
          removePendingImage={removePendingImage}
          existingImageCount={existingImageCount}
          pendingDeletedImages={pendingDeletedImages}
        />

        {/* =================================================
              BADGES
          ================================================= */}

        <div>
          <Label>Badges</Label>

          <Input
            placeholder={labels.badgesPlaceholder}
            value={f.badges}
            maxLength={15}
            onChange={(e) =>
              setF({
                ...f,
                badges: e.target.value,
              })
            }
          />
        </div>

        {/* =================================================
              OPTIONAL PRODUCT NOTE
          ================================================= */}

        {!salonMode && schema.showCakeMessage && (
          <div>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">Custom message</div>

                <div className="text-xs text-muted-foreground">
                  {productMessage.label}
                </div>
              </div>

              <Switch
                checked={f.allowCakeMessage}
                onCheckedChange={(v) =>
                  setF({
                    ...f,
                    allowCakeMessage: v,
                  })
                }
              />
            </label>
          </div>
        )}

        {/* =================================================
              DIET / GENDER / CUSTOM PRODUCT LABEL

              Shown for every business type - options, labels and
              visibility all come from Settings → Storefront look.
          ================================================= */}

        {productLabel.enabled && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="text-sm font-medium">{productLabel.title}</div>

            <div className="flex flex-wrap gap-2">
              {[
                ...productLabel.options,
                ...(productLabel.third ? [productLabel.third] : []),
              ].map((option) => {
                const selected = f.diet === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() =>
                      setF({
                        ...f,
                        diet: option.value,
                      })
                    }
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${selected ? "bg-primary text-primary-foreground" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {productLabel.kind === "gender" && (
              <p className="w-full text-xs text-muted-foreground">
                Choose who this item is for, or keep it Unisex to show it to
                everyone.
              </p>
            )}
          </div>
        )}

        {/* =================================================
              AVAILABLE
          ================================================= */}

        <label className="flex cursor-pointer items-center justify-between gap-3">
          <div className="text-sm font-medium">{labels.availableLabel}</div>

          <Switch
            checked={f.available}
            onCheckedChange={(v) =>
              setF({
                ...f,
                available: v,
              })
            }
          />
        </label>
      </div>
    </Modal>
  );
}

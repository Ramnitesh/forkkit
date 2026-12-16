"use client";

import { Sparkles } from "lucide-react";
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
  anyExtra,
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

          <Select value={f.categoryId} onValueChange={onCategoryChange}>
            <SelectTrigger>
              <SelectValue placeholder="Choose category" />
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

          {currentCat &&
            (anyExtra ? (
              <div className="mt-2 text-xs text-primary bg-primary/5 rounded px-2 py-1 inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                {labels.categoryTemplate} "{currentCat.name}"
              </div>
            ) : (
              <div className="mt-2 text-xs text-muted-foreground italic">
                "{currentCat.name}" {labels.standardFields}
              </div>
            ))}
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
          <div className="grid grid-cols-1 gap-2">
            <label className="flex items-center gap-3 border rounded-lg p-3 cursor-pointer hover:bg-neutral-50">
              <Switch
                checked={f.allowCakeMessage}
                onCheckedChange={(v) =>
                  setF({
                    ...f,
                    allowCakeMessage: v,
                  })
                }
              />

              <div>
                <div className="text-sm font-medium">Custom message</div>

                <div className="text-xs text-muted-foreground">
                  {productMessage.label}
                </div>
              </div>
            </label>
          </div>
        )}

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
              DIET / GENDER / CUSTOM PRODUCT LABEL

              Shown for every business type - options, labels and
              visibility all come from Settings → Storefront look.
          ================================================= */}

        {productLabel.enabled && (
          <div>
            <Label>{productLabel.title}</Label>

            <div className="mt-2 flex gap-2">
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
              <p className="mt-1.5 text-xs text-muted-foreground">
                Choose who this item is for, or keep it Unisex to show it to
                everyone.
              </p>
            )}
          </div>
        )}

        {/* =================================================
              AVAILABLE
          ================================================= */}

        <div className="flex items-center gap-3">
          <Switch
            checked={f.available}
            onCheckedChange={(v) =>
              setF({
                ...f,
                available: v,
              })
            }
          />

          <Label>{labels.availableLabel}</Label>
        </div>
      </div>
    </Modal>
  );
}

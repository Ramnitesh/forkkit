"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useState, useRef, useEffect, Suspense } from "react";
import { useBarcodeCamera } from "@/hooks/use-barcode-camera";
import { BLANK } from "@/components/business/products/blank-product";
import { resolveVariantPricingMode } from "@/lib/catalog/variant-combinations";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { resolveProductLabel } from "@/lib/storefront/storefront-settings";
import { resolveProductMessage } from "@/lib/messaging/product-message";
import { getCatalogTerms } from "@/components/business/products/catalog-terms";
import { useCatalogData } from "@/components/business/products/use-catalog-data";
import { createNewProductActions } from "@/components/business/products/new-product-actions";
import { useOpenNew } from "@/components/business/products/use-open-new";
import { createEditProductActions } from "@/components/business/products/edit-product-actions";
import { useProductImages } from "@/components/business/products/use-product-images";
import { createProductSave } from "@/components/business/products/save-product";
import { createProductDelete } from "@/components/business/products/delete-product";
import { useProductList } from "@/components/business/products/use-product-list";
import { useStockActions } from "@/components/business/products/use-stock-actions";
import { createLabelActions } from "@/components/business/products/label-actions";
import { getVariantEditing } from "@/components/business/products/variant-editing";
import { DeleteProductDialog } from "@/components/business/products/delete-product-dialog";
import { StockStats } from "@/components/business/products/stock-stats";
import { StockFilterBar } from "@/components/business/products/stock-filter-bar";
import { LimitBanner } from "@/components/business/products/limit-banner";
import { CatalogActions } from "@/components/business/products/catalog-actions";
import { SearchFilters } from "@/components/business/products/search-filters";
import { NoCategories } from "@/components/business/products/no-categories";
import { GroupedProducts } from "@/components/business/products/grouped-products";
import { FlatProducts } from "@/components/business/products/flat-products";
import { LabelCustomizer } from "@/components/business/products/label-customizer";
import { BarcodeScanner } from "@/components/business/products/barcode-scanner";
import { BulkStockDialog } from "@/components/business/products/bulk-stock-dialog";
import { ProductForm } from "@/components/business/products/product-form";

function ProductsInner() {
  const params = useSearchParams();

  const router = useRouter();

  const [items, setItems] = useState([]);

  const [cats, setCats] = useState([]);

  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");

  const PAGE_SIZE = 10;

  const [page, setPage] = useState(1);

  const [expandedCats, setExpandedCats] = useState({});

  const [selectedCategories, setSelectedCategories] = useState([]);

  const [categoryOpen, setCategoryOpen] = useState(false);

  const [categoryQuery, setCategoryQuery] = useState("");

  const categoryMenuRef = useRef(null);

  useEffect(() => {
    if (!categoryOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!categoryMenuRef.current?.contains(event.target)) {
        setCategoryOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [categoryOpen]);

  const toggleCategory = (id) => {
    setSelectedCategories((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };

  const [open, setOpen] = useState(false);

  const [editing, setEditing] = useState(null);

  const [matrixUndoSnapshot, setMatrixUndoSnapshot] = useState(null);

  const [printMenuOpen, setPrintMenuOpen] = useState(false);

  const [labelCustomizerOpen, setLabelCustomizerOpen] = useState(false);

  const [labelFormat, setLabelFormat] = useState("50 × 25 mm");

  const [labelQuantity, setLabelQuantity] = useState(14);

  const [printMedia, setPrintMedia] = useState("sheet");

  const [labelProduct, setLabelProduct] = useState(null);

  const [labelProductSearch, setLabelProductSearch] = useState("");

  const [labelFields, setLabelFields] = useState({
    store: true,
    name: true,
    price: true,
    sku: true,
    barcode: true,
    manufacturingDate: false,
    expiryDate: false,
    diet: false,
  });

  const [batch, setBatch] = useState("");

  const [bestBefore, setBestBefore] = useState("");

  const [showLabelAdvanced, setShowLabelAdvanced] = useState(false);

  const [stockFilter, setStockFilter] = useState("all");

  const [barcodeFilter, setBarcodeFilter] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);

  const [scanInput, setScanInput] = useState("");

  const { cameraState, startCamera, stopCamera } = useBarcodeCamera({
    elementId: "product-barcode-reader",
    onDetect: setScanInput,
  });

  const [bulkStockOpen, setBulkStockOpen] = useState(false);

  const [bulkDraft, setBulkDraft] = useState({});

  const [bulkProductIds, setBulkProductIds] = useState([]);

  const [bulkPickerOpen, setBulkPickerOpen] = useState(false);

  const [bulkPickerQuery, setBulkPickerQuery] = useState("");

  const [adjustingId, setAdjustingId] = useState(null);

  const [f, setF] = useState(BLANK);

  const combinationPricingSelected =
    resolveVariantPricingMode(f) === "combinations";

  const [uploadingImage, setUploadingImage] = useState(false);

  const [saving, setSaving] = useState(false);

  const [t, setT] = useState(null);

  const [pendingDeletedImages, setPendingDeletedImages] = useState([]);

  const [pendingImageFiles, setPendingImageFiles] = useState([]);

  const [pendingImagePreviews, setPendingImagePreviews] = useState([]);

  const [confirmDelete, setConfirmDelete] = useState({
    open: false,
    product: null,
  });

  /* =========================================================
     SALON DETECTION
  ========================================================= */

  const isSalon = isServiceTemplate(t?.template);

  const hasProductBarcode =
    !isSalon &&
    Array.isArray(t?.enabledModules) &&
    t.enabledModules.includes("productBarcode");

  /*
   * Fallback to localStorage when tenant state has
   * not yet been populated.
   */
  const salonMode = isSalon;

  /*
   * Product label (Diet / Gender / custom): driven by the store's
   * resolved label from Settings → Store, so every business type gets
   * the field exactly when the label is enabled. See
   * lib/storefront/storefront-settings.js.
   */
  const productLabel = resolveProductLabel(t || {});

  /*
   * The optional product note customers see is named after the business
   * type (cake message, gift note, appointment note, ...). Keep the admin
   * toggle's description in sync with the storefront label.
   */
  const productMessage = resolveProductMessage(t || {});

  /*
   * Stock tracking. Only physical-goods businesses count inventory, so the
   * stock field appears for retail-style templates and stays hidden for food
   * (made to order) and salon (services). `stockQty` is left out of the
   * payload entirely elsewhere so it is never touched.
   */
  const stockMode = !salonMode;

  /*
   * Each step takes what it needs from `form` and adds what it makes, so the
   * order here matters: React hooks and effects run in this sequence.
   */
  const form = {
    params,
    router,
    items,
    setItems,
    cats,
    setCats,
    loading,
    setLoading,
    q,
    PAGE_SIZE,
    page,
    setPage,
    selectedCategories,
    setSelectedCategories,
    categoryQuery,
    setOpen,
    editing,
    setEditing,
    matrixUndoSnapshot,
    setMatrixUndoSnapshot,
    setLabelCustomizerOpen,
    labelFormat,
    setLabelFormat,
    labelQuantity,
    printMedia,
    labelProduct,
    setLabelProduct,
    setLabelProductSearch,
    labelFields,
    setLabelFields,
    stockFilter,
    barcodeFilter,
    scanInput,
    setBulkStockOpen,
    bulkDraft,
    setBulkDraft,
    bulkProductIds,
    setBulkProductIds,
    setBulkPickerOpen,
    bulkPickerQuery,
    setBulkPickerQuery,
    setAdjustingId,
    f,
    setF,
    setUploadingImage,
    setSaving,
    t,
    setT,
    pendingDeletedImages,
    setPendingDeletedImages,
    pendingImageFiles,
    setPendingImageFiles,
    pendingImagePreviews,
    setPendingImagePreviews,
    confirmDelete,
    setConfirmDelete,
    hasProductBarcode,
    salonMode,
    productLabel,
    stockMode,
  };
  Object.assign(form, getCatalogTerms(form));
  Object.assign(form, useCatalogData(form));
  Object.assign(form, createNewProductActions(form));
  useOpenNew(form);
  Object.assign(form, createEditProductActions(form));
  Object.assign(form, useProductImages(form));
  Object.assign(form, createProductSave(form));
  Object.assign(form, createProductDelete(form));
  Object.assign(form, useProductList(form));
  Object.assign(form, useStockActions(form));
  Object.assign(form, createLabelActions(form));
  Object.assign(form, getVariantEditing(form));

  const {
    labels,
    freePlan,
    productLimit,
    productCountLabel,
    imageLimit,
    catalogUpgradeHref,
    productLimitReached,
    openNewInCat,
    openEdit,
    openCopy,
    onCategoryChange,
    selectProductImages,
    removePendingImage,
    removeProductImage,
    save,
    del,
    handleDeleteProduct,
    filtered,
    totalPages,
    safePage,
    pagedItems,
    countFor,
    visibleCategories,
    inStockProducts,
    lowStockProducts,
    outOfStockProducts,
    barcodeProductCount,
    bulkProducts,
    bulkPickerProducts,
    adjustStock,
    openBulkStock,
    addBulkProduct,
    removeBulkProduct,
    applyBulkStock,
    scanMatch,
    openLabelCustomizer,
    selectLabelProduct,
    printLabels,
    updateVariantOption,
    generatePriceMatrix,
    undoGeneratePriceMatrix,
    updateVariantCombination,
    updateAddon,
    currentCat,
    schema,
    anyExtra,
    existingImageCount,
    totalImageCount,
  } = form;

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="w-full">
      {/* =====================================================
          DELETE CONFIRMATION
      ===================================================== */}

      <DeleteProductDialog
        confirmDelete={confirmDelete}
        labels={labels}
        setConfirmDelete={setConfirmDelete}
        handleDeleteProduct={handleDeleteProduct}
      />

      {!salonMode && (
        <>
          <StockStats
            setStockFilter={setStockFilter}
            stockFilter={stockFilter}
            inStockProducts={inStockProducts}
            lowStockProducts={lowStockProducts}
            outOfStockProducts={outOfStockProducts}
            items={items}
            hasProductBarcode={hasProductBarcode}
            setBarcodeFilter={setBarcodeFilter}
            barcodeFilter={barcodeFilter}
            barcodeProductCount={barcodeProductCount}
          />

          <StockFilterBar
            inStockProducts={inStockProducts}
            lowStockProducts={lowStockProducts}
            outOfStockProducts={outOfStockProducts}
            setStockFilter={setStockFilter}
            setBarcodeFilter={setBarcodeFilter}
            stockFilter={stockFilter}
            openBulkStock={openBulkStock}
          />
        </>
      )}

      {/* =====================================================
          CATALOG LIMIT NOTICE
      ===================================================== */}

      {productLimitReached && (
        <LimitBanner
          labels={labels}
          items={items}
          productLimit={productLimit}
          router={router}
          catalogUpgradeHref={catalogUpgradeHref}
        />
      )}

      <CatalogActions
        salonMode={salonMode}
        hasProductBarcode={hasProductBarcode}
        setScanInput={setScanInput}
        setScannerOpen={setScannerOpen}
        setPrintMenuOpen={setPrintMenuOpen}
        printMenuOpen={printMenuOpen}
        openLabelCustomizer={openLabelCustomizer}
        setLabelCustomizerOpen={setLabelCustomizerOpen}
      />

      {/* =====================================================
          SEARCH
      ===================================================== */}

      <SearchFilters
        q={q}
        setQ={setQ}
        salonMode={salonMode}
        labels={labels}
        hasProductBarcode={hasProductBarcode}
        scanMatch={scanMatch}
        openEdit={openEdit}
        setScanInput={setScanInput}
        setScannerOpen={setScannerOpen}
        categoryMenuRef={categoryMenuRef}
        setCategoryOpen={setCategoryOpen}
        categoryOpen={categoryOpen}
        selectedCategories={selectedCategories}
        categoryQuery={categoryQuery}
        setCategoryQuery={setCategoryQuery}
        setSelectedCategories={setSelectedCategories}
        visibleCategories={visibleCategories}
        toggleCategory={toggleCategory}
        countFor={countFor}
        productCountLabel={productCountLabel}
        cats={cats}
      />

      {/* =====================================================
          NO CATEGORIES
      ===================================================== */}

      {cats.length === 0 && !loading ? (
        <NoCategories labels={labels} />
      ) : (
        <>
          {/* =================================================
              PRODUCT LIST
          ================================================= */}

          {selectedCategories.length === 0 ? (
            <GroupedProducts
              cats={cats}
              filtered={filtered}
              q={q}
              salonMode={salonMode}
              stockFilter={stockFilter}
              expandedCats={expandedCats}
              openNewInCat={openNewInCat}
              t={t}
              loading={loading}
              labels={labels}
              openEdit={openEdit}
              openCopy={openCopy}
              del={del}
              hasProductBarcode={hasProductBarcode}
              stockMode={stockMode}
              adjustStock={adjustStock}
              openLabelCustomizer={openLabelCustomizer}
              adjustingId={adjustingId}
              setExpandedCats={setExpandedCats}
            />
          ) : (
            <FlatProducts
              filtered={filtered}
              labels={labels}
              openNewInCat={openNewInCat}
              selectedCategories={selectedCategories}
              pagedItems={pagedItems}
              cats={cats}
              openEdit={openEdit}
              openCopy={openCopy}
              del={del}
              salonMode={salonMode}
              hasProductBarcode={hasProductBarcode}
              stockMode={stockMode}
              adjustStock={adjustStock}
              openLabelCustomizer={openLabelCustomizer}
              adjustingId={adjustingId}
              totalPages={totalPages}
              safePage={safePage}
              PAGE_SIZE={PAGE_SIZE}
              setPage={setPage}
            />
          )}
        </>
      )}

      {hasProductBarcode && (
        <LabelCustomizer
          labelCustomizerOpen={labelCustomizerOpen}
          setLabelCustomizerOpen={setLabelCustomizerOpen}
          labelFormat={labelFormat}
          labelFields={labelFields}
          batch={batch}
          bestBefore={bestBefore}
          printLabels={printLabels}
          labelQuantity={labelQuantity}
          labelProductSearch={labelProductSearch}
          setLabelProductSearch={setLabelProductSearch}
          labelProduct={labelProduct}
          selectLabelProduct={selectLabelProduct}
          items={items}
          setLabelFormat={setLabelFormat}
          setShowLabelAdvanced={setShowLabelAdvanced}
          showLabelAdvanced={showLabelAdvanced}
          setLabelFields={setLabelFields}
          setPrintMedia={setPrintMedia}
          printMedia={printMedia}
          setLabelQuantity={setLabelQuantity}
          t={t}
          cats={cats}
        />
      )}

      {/* =====================================================
          PRODUCT / SERVICE DIALOG
      ===================================================== */}

      {/* BARCODE SCANNER */}
      {hasProductBarcode && (
        <BarcodeScanner
          scannerOpen={scannerOpen}
          setScannerOpen={setScannerOpen}
          stopCamera={stopCamera}
          cameraState={cameraState}
          startCamera={startCamera}
          scanInput={scanInput}
          setScanInput={setScanInput}
          scanMatch={scanMatch}
          openEdit={openEdit}
          cats={cats}
        />
      )}

      {/* BULK STOCK UPDATE */}
      <BulkStockDialog
        bulkStockOpen={bulkStockOpen}
        setBulkStockOpen={setBulkStockOpen}
        setBulkPickerOpen={setBulkPickerOpen}
        setBulkPickerQuery={setBulkPickerQuery}
        bulkProducts={bulkProducts}
        cats={cats}
        bulkDraft={bulkDraft}
        setBulkDraft={setBulkDraft}
        removeBulkProduct={removeBulkProduct}
        bulkProductIds={bulkProductIds}
        items={items}
        bulkPickerOpen={bulkPickerOpen}
        bulkPickerQuery={bulkPickerQuery}
        bulkPickerProducts={bulkPickerProducts}
        addBulkProduct={addBulkProduct}
        applyBulkStock={applyBulkStock}
      />

      <ProductForm
        open={open}
        uploadingImage={uploadingImage}
        setMatrixUndoSnapshot={setMatrixUndoSnapshot}
        setOpen={setOpen}
        editing={editing}
        labels={labels}
        save={save}
        saving={saving}
        f={f}
        onCategoryChange={onCategoryChange}
        cats={cats}
        currentCat={currentCat}
        anyExtra={anyExtra}
        setF={setF}
        stockMode={stockMode}
        schema={schema}
        salonMode={salonMode}
        productMessage={productMessage}
        productLabel={productLabel}
        hasProductBarcode={hasProductBarcode}
        totalImageCount={totalImageCount}
        imageLimit={imageLimit}
        freePlan={freePlan}
        selectProductImages={selectProductImages}
        removeProductImage={removeProductImage}
        pendingImageFiles={pendingImageFiles}
        pendingImagePreviews={pendingImagePreviews}
        removePendingImage={removePendingImage}
        existingImageCount={existingImageCount}
        pendingDeletedImages={pendingDeletedImages}
        combinationPricingSelected={combinationPricingSelected}
        updateVariantOption={updateVariantOption}
        matrixUndoSnapshot={matrixUndoSnapshot}
        undoGeneratePriceMatrix={undoGeneratePriceMatrix}
        generatePriceMatrix={generatePriceMatrix}
        updateVariantCombination={updateVariantCombination}
        updateAddon={updateAddon}
      />
    </div>
  );
}

/* =========================================================
   PAGE
========================================================= */

export default function BusinessProducts() {
  return (
    <Suspense
      fallback={
        <div className="p-10 text-center text-muted-foreground">Loading...</div>
      }
    >
      <ProductsInner />
    </Suspense>
  );
}

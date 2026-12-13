"use client";

import PosCatalog from "@/components/pos/catalog/pos-catalog";

export function CatalogPane({
  mobilePane,
  products,
  categories,
  resources,
  resourceAvailability,
  search,
  setSearch,
  bookingRecord,
  cartQuantities,
  changeProductQty,
  addProduct,
  addResource,
  changeResourceQty,
  setBarcodeOpen,
  posConfig,
  draft,
  cart,
}) {
  return (
    <div
      className={`${mobilePane === "products" ? "flex" : "hidden"} min-h-0 flex-1 flex-col lg:flex lg:flex-1`}
    >
      <PosCatalog
        products={products}
        categories={categories}
        resources={resources}
        resourceAvailability={resourceAvailability}
        search={search}
        onSearchChange={setSearch}
        bookingRecord={bookingRecord}
        cartQuantities={cartQuantities}
        onProductQtyChange={changeProductQty}
        onAddProduct={addProduct}
        onAddResource={addResource}
        onResourceQtyChange={changeResourceQty}
        onOpenBarcode={() => setBarcodeOpen(true)}
        onOpenScanner={() => setBarcodeOpen(true)}
        posConfig={posConfig}
        blinkAdd={!draft && !cart.length}
      />
    </div>
  );
}

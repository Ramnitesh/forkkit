import { toast } from "sonner";
import { barcodeFor, eanBarcodeMarkup } from "./barcode";
import { skuFor, inr } from "./product-codes";

/* The label customizer and printing. */
export function createLabelActions({
  labelFormat,
  hasProductBarcode,
  items,
  setLabelProduct,
  setLabelProductSearch,
  setLabelFormat,
  setLabelFields,
  setLabelCustomizerOpen,
  labelProduct,
  labelQuantity,
  printMedia,
  labelFields,
  t,
  cats,
}) {
  const openLabelCustomizer = (product = null, format = labelFormat) => {
    if (!hasProductBarcode) return;
    const selectedProduct = product || items[0] || null;
    setLabelProduct(selectedProduct);
    setLabelProductSearch("");
    setLabelFormat(format);
    if (selectedProduct?.labelConfig) {
      setLabelFields((fields) => ({
        ...fields,
        name: selectedProduct.labelConfig.showName !== false,
        price: selectedProduct.labelConfig.showPrice !== false,
        manufacturingDate: !!selectedProduct.labelConfig.showManufacturingDate,
        expiryDate: !!selectedProduct.labelConfig.showExpiryDate,
      }));
    }
    setLabelCustomizerOpen(true);
  };

  const selectLabelProduct = (product) => {
    if (!product) return;
    setLabelProduct(product);
    setLabelFields((fields) => ({
      ...fields,
      name: product.labelConfig?.showName !== false,
      price: product.labelConfig?.showPrice !== false,
      manufacturingDate: !!product.labelConfig?.showManufacturingDate,
      expiryDate: !!product.labelConfig?.showExpiryDate,
    }));
  };

  const printLabels = () => {
    const product = labelProduct || items[0];
    if (!product) return toast.error("Add a product before printing labels");
    const barcode = barcodeFor(product);
    const [labelWidth = "50", labelHeight = "25"] =
      String(labelFormat).match(/\d+/g) || [];
    const compactPrint = Number(labelHeight) <= 25;
    const thermalRollHeight = Math.max(
      Number(labelHeight) * labelQuantity,
      Number(labelHeight),
    );
    const mediaCss =
      printMedia === "thermal"
        ? `@page{size:${labelWidth}mm ${thermalRollHeight}mm;margin:0}body{margin:0}.sheet{display:flex;flex-direction:column;width:${labelWidth}mm}.label{margin:0;page-break-after:auto}`
        : `@page{size:A4 portrait;margin:8mm}.sheet{display:grid;grid-template-columns:repeat(auto-fill,${labelWidth}mm);grid-auto-rows:${labelHeight}mm;gap:2mm;align-content:start}`;
    const escapeHtml = (value) =>
      String(value ?? "").replace(
        /[&<>"']/g,
        (character) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[character],
      );
    const printLabel = `<section class="label">
      <header>
        <strong>${escapeHtml(labelFields.store ? t?.name || "YOUR STORE" : "PRODUCT LABEL")}</strong>
        ${labelFields.sku ? `<small class="sku">SKU: ${escapeHtml(skuFor(product, cats))}</small>` : ""}
      </header>
      <div class="product-row">
        <div class="product-info">
          ${labelFields.name ? `<span class="product-name">${escapeHtml(product.name || "Sample Product")}</span>` : ""}
          ${labelFields.diet ? `<span class="diet">${product.diet === "nonveg" ? "Non-vegetarian" : "Vegetarian"}</span>` : ""}
        </div>
        ${labelFields.price ? `<strong class="price">${escapeHtml(inr(product.discountPrice || product.price || items[0]?.discountPrice || items[0]?.price || 199))}</strong>` : ""}
      </div>
      ${labelFields.barcode ? `<div class="barcode">${eanBarcodeMarkup(barcode)}</div>` : ""}
      ${
        labelFields.manufacturingDate || labelFields.expiryDate
          ? `<footer>
        ${labelFields.manufacturingDate ? `<span class="manufacturing-date">MFG: ${escapeHtml(product.manufacturingDate || "—")}</span>` : ""}
        ${labelFields.expiryDate ? `<span class="expiry-date">EXP: ${escapeHtml(product.expiryDate || "—")}</span>` : ""}
      </footer>`
          : ""
      }
    </section>`;
    const popup = window.open(
      "",
      "product-label-print",
      "width=900,height=700",
    );
    if (!popup)
      return toast.error(
        "Print window was blocked. Please allow pop-ups for this site and try again.",
      );
    popup.opener = null;
    popup.document.open();
    popup.document.write(`<html><head><title>Product labels</title><style>
      *{box-sizing:border-box}
      body{margin:0;font-family:Arial,sans-serif;color:#111}
      .label{display:flex;flex-direction:column;position:relative;width:${labelWidth}mm;height:${labelHeight}mm;overflow:hidden;padding:1.5mm;border:.5mm solid #d1d5db;background:#fff;font-size:2mm;line-height:1.2;break-inside:avoid;page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .label header,.label footer,.product-row{display:flex;align-items:center;justify-content:space-between;gap:1mm;min-width:0}
      .label header{border-bottom:.25mm solid #d1d5db;padding-bottom:1mm}
      .label header strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:2mm;font-weight:900;letter-spacing:.025em;text-transform:uppercase}
      .label .sku{flex-shrink:0;color:#9ca3af;font-family:monospace;font-size:1.75mm}
      .product-row{align-items:flex-start;margin-top:1mm}
      .product-info{display:flex;flex:1;flex-direction:column;min-width:0}
      .product-name,.diet{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .product-name{font-size:2.25mm;font-weight:700}
      .diet{color:#737373;font-size:1.75mm}
      .price{flex-shrink:0;text-align:right;font-size:2.25mm;font-weight:900;white-space:nowrap}
      .barcode{margin:.5mm 0;padding:.5mm 0;border-radius:1.5mm;background:#f9fafb;text-align:center}
      .barcode svg{display:block;width:100%;height:${compactPrint ? "8mm" : "9mm"};color:#111;shape-rendering:crispEdges}
      .label footer{margin-top:auto;border-top:.25mm solid #d1d5db;padding-top:1mm;font-size:1.75mm}
      .manufacturing-date{overflow:hidden;color:#737373;text-overflow:ellipsis;white-space:nowrap}
      .expiry-date{overflow:hidden;color:#e11d48;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
      ${mediaCss}
      @media screen{body{padding:12mm;background:#f5f5f5}.sheet{max-width:194mm;margin:auto;background:white;box-shadow:0 1px 6px #bbb}.label{box-shadow:0 1px 3px #ddd}}
      @media print{.label{border-color:#d1d5db}}
    </style></head><body><main class="sheet">${Array.from({ length: labelQuantity }, () => printLabel).join("")}</main></body></html>`);
    popup.document.close();
    window.setTimeout(() => {
      popup.focus();
      popup.print();
    }, 300);
    toast.success("Print dialog opened");
  };

  return { openLabelCustomizer, selectLabelProduct, printLabels };
}

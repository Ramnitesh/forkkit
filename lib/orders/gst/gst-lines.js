import { billableItems } from "../order-items.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** Order lines as the GST engine reads them. Only billable lines are taxed. */
export function gstLinesFromItems(items, products = new Map()) {
  return billableItems(items).map((item) => {
    const product = products.get(String(item.productId || item.catalogId || "")) || {};

    return {
      name: item.name,
      amount: money((Number(item.qty) || 1) * (Number(item.unitPrice) || 0)),
      gstRate: item.gstRate ?? product.gstRate ?? null,
      hsnSac: item.hsnSac || product.hsnSac || "",
      taxInclusive: typeof product.taxInclusive === "boolean" ? product.taxInclusive : null,
    };
  });
}

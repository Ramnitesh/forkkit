"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";

import LoadingState from "@/components/platform/ui/LoadingState";
import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import { platformApi } from "@/components/platform/ui/platformApi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function normalizeText(value) {
  return String(value ?? "").trim();
}

function normalizeName(value) {
  return normalizeText(value).toLowerCase();
}

function parseNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const cleaned = String(value).replace(/[^0-9.+\-]/g, "");

  if (!cleaned || cleaned === "." || cleaned === "-") {
    return null;
  }

  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseBooleanField(value) {
  if (typeof value === "boolean") {
    return value;
  }

  if (value === null || value === undefined || value === "") {
    return null;
  }

  const text = String(value).trim().toLowerCase();

  if (["true", "1", "yes", "y"].includes(text)) {
    return true;
  }

  if (["false", "0", "no", "n"].includes(text)) {
    return false;
  }

  return null;
}

function parseDiet(value) {
  const normalized = normalizeText(value).toLowerCase();

  if (!normalized) {
    return null;
  }

  if (normalized === "non-veg") return "nonveg";

  /*
   * The column carries either the diet set or the gender set depending
   * on the store's product label; the server re-validates against the
   * store's kind on import.
   */
  return ["veg", "nonveg", "men", "women", "unisex"].includes(normalized)
    ? normalized
    : null;
}

function parseBadges(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeText(entry)).filter(Boolean);
  }

  if (value === null || value === undefined || value === "") {
    return [];
  }

  return String(value)
    .split(/[|,;\n]/)
    .map((entry) => normalizeText(entry))
    .filter(Boolean);
}

function getCellValue(row, keys) {
  if (!row || typeof row !== "object") {
    return "";
  }

  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) {
      return row[key];
    }

    const matchCandidate = Object.keys(row).find(
      (entry) => normalizeName(entry) === normalizeName(key),
    );

    if (matchCandidate && row[matchCandidate] !== undefined) {
      return row[matchCandidate];
    }
  }

  return "";
}

function convertSheetToRows(sheet) {
  if (!sheet) {
    return [];
  }

  const rawRows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: false,
  });

  if (!rawRows || rawRows.length === 0) {
    return [];
  }

  const headers = rawRows[0].map((header) =>
    normalizeText(header).toLowerCase(),
  );
  const parsed = rawRows.slice(1).filter((row) => {
    if (!Array.isArray(row)) {
      return false;
    }

    return row.some((cell) => normalizeText(cell) !== "");
  });

  return parsed.map((row) => {
    const record = {};

    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });

    return record;
  });
}

function getFirstMatchingSheet(workbook, matcher) {
  const sheetNames = workbook?.SheetNames || [];

  for (const sheetName of sheetNames) {
    if (matcher.test(sheetName)) {
      return workbook.Sheets[sheetName];
    }
  }

  return workbook?.Sheets?.[sheetNames[0]] || null;
}

function buildTemplateWorkbook() {
  const categories = [
    ["name", "icon", "order"],
    ["Cakes", "🎂", 1],
    ["Pastries", "🥐", 2],
    ["Beverages", "☕", 3],
  ];

  const products = [
    [
      "category",
      "name",
      "description",
      "price",
      "discountPrice",
      "diet",
      "available",
      "badges",
    ],
    [
      "Cakes",
      "Chocolate Cake",
      "Rich chocolate cake",
      599,
      549,
      "veg",
      true,
      "Bestseller",
    ],
    [
      "Pastries",
      "Croissant",
      "Buttery layered pastry",
      220,
      190,
      "veg",
      true,
      "Popular",
    ],
  ];

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(categories),
    "Categories",
  );

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(products),
    "Products",
  );

  return workbook;
}

function buildPreviewData({
  uploadedCategories,
  uploadedProducts,
  existingCategories,
  existingProducts,
}) {
  const existingCategoryMap = new Map(
    existingCategories.map((category) => [
      normalizeName(category.name),
      category,
    ]),
  );

  const existingProductMap = new Map(
    existingProducts.map((product) => [
      `${normalizeName(product.categoryName || "")}::${normalizeName(product.name)}`,
      product,
    ]),
  );

  const seenCategoryNames = new Set();
  const categoryPreview = uploadedCategories.map((entry, index) => {
    const rawName = normalizeText(getCellValue(entry, ["name", "category"]));
    const rawIcon = normalizeText(getCellValue(entry, ["icon"]));
    const rawOrder = getCellValue(entry, ["order", "order_index", "sortOrder"]);
    const numericOrder = parseNumber(rawOrder);

    const nameKey = normalizeName(rawName);
    const errors = [];

    if (!rawName) {
      errors.push("Name is required");
    }

    if (
      rawOrder !== "" &&
      rawOrder !== null &&
      rawOrder !== undefined &&
      numericOrder === null
    ) {
      errors.push("Order must be numeric");
    }

    if (nameKey && seenCategoryNames.has(nameKey)) {
      errors.push("Duplicate category name");
    }

    if (nameKey) {
      seenCategoryNames.add(nameKey);
    }

    let status = "Ready";

    if (errors.length) {
      status = "Error";
    } else if (existingCategoryMap.has(nameKey)) {
      status = "Existing";
    }

    return {
      row: index + 2,
      name: rawName,
      icon: rawIcon,
      order: rawOrder,
      orderNumber: numericOrder,
      status,
      errors,
      key: nameKey,
    };
  });

  const productSeen = new Set();
  const categoryNameMap = new Map([
    ...existingCategoryMap.entries(),
    ...uploadedCategories
      .map((entry) => normalizeText(getCellValue(entry, ["name", "category"])))
      .filter(Boolean)
      .map((name) => [normalizeName(name), { name }]),
  ]);

  const productPreview = uploadedProducts.map((entry, index) => {
    const categoryName = normalizeText(
      getCellValue(entry, ["category", "categoryName", "category_name"]),
    );
    const name = normalizeText(
      getCellValue(entry, ["name", "product", "productName"]),
    );
    const description = normalizeText(
      getCellValue(entry, ["description", "desc"]),
    );
    const priceValue = parseNumber(getCellValue(entry, ["price"]));
    const discountValue = parseNumber(
      getCellValue(entry, ["discountPrice", "discount_price"]),
    );
    const dietValue = parseDiet(getCellValue(entry, ["diet"]));
    const availableValue = parseBooleanField(
      getCellValue(entry, ["available"]),
    );
    const badgesValue = parseBadges(getCellValue(entry, ["badges"]));

    const errors = [];

    if (!categoryName) {
      errors.push("Category is required");
    } else if (!categoryNameMap.has(normalizeName(categoryName))) {
      errors.push("Category not found");
    }

    if (!name) {
      errors.push("Name is required");
    }

    if (priceValue === null) {
      errors.push("Price must be numeric");
    }

    if (
      discountValue !== null &&
      (priceValue === null || discountValue > priceValue)
    ) {
      errors.push("Discount price cannot be greater than price");
    }

    if (
      getCellValue(entry, ["diet"]) !== "" &&
      getCellValue(entry, ["diet"]) !== null &&
      getCellValue(entry, ["diet"]) !== undefined &&
      !dietValue
    ) {
      errors.push("Diet must be veg or nonveg (men, women or unisex)");
    }

    if (
      getCellValue(entry, ["available"]) !== "" &&
      getCellValue(entry, ["available"]) !== null &&
      getCellValue(entry, ["available"]) !== undefined &&
      availableValue === null
    ) {
      errors.push("Available must be true or false");
    }

    const productKey = `${normalizeName(categoryName)}::${normalizeName(name)}`;

    if (productSeen.has(productKey)) {
      errors.push("Duplicate product in uploaded file");
    }

    const keyForExisting = existingProductMap.get(productKey);
    let status = "Ready";

    if (errors.length) {
      status = "Error";
    } else if (keyForExisting) {
      status = "Existing";
    } else if (productSeen.has(productKey)) {
      status = "Duplicate";
    }

    if (name && categoryName) {
      productSeen.add(productKey);
    }

    return {
      row: index + 2,
      category: categoryName,
      name,
      description,
      price: priceValue,
      discountPrice: discountValue,
      diet: dietValue || normalizeText(getCellValue(entry, ["diet"])),
      available:
        availableValue ?? parseBooleanField(getCellValue(entry, ["available"])),
      badges: badgesValue,
      status,
      errors,
      key: productKey,
    };
  });

  return {
    categories: categoryPreview,
    products: productPreview,
  };
}

export default function BulkDataPage() {
  const fileInputRef = useRef(null);

  const [tenants, setTenants] = useState([]);
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [tenantMeta, setTenantMeta] = useState(null);
  const [tenantDetails, setTenantDetails] = useState(null);

  const [loadingTenants, setLoadingTenants] = useState(true);
  const [readingFile, setReadingFile] = useState(false);
  const [importing, setImporting] = useState(false);

  const [fileName, setFileName] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [parsedPreview, setParsedPreview] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const selectedTenant = useMemo(
    () => tenants.find((tenant) => tenant.id === selectedTenantId) || null,
    [tenants, selectedTenantId],
  );

  const loadTenants = useCallback(async () => {
    try {
      setLoadingTenants(true);

      const data = await platformApi("tenants");
      const tenantList = data.tenants || [];
      setTenants(tenantList);

      if (!selectedTenantId && tenantList[0]) {
        setSelectedTenantId(tenantList[0].id);
      }
    } catch (error) {
      console.error("Bulk data tenants load error:", error);
      toast.error(error?.message || "Unable to load businesses.");
    } finally {
      setLoadingTenants(false);
    }
  }, [selectedTenantId]);

  const loadTenantDetails = useCallback(async (tenantId) => {
    if (!tenantId) {
      setTenantMeta(null);
      setTenantDetails(null);
      return;
    }

    try {
      const data = await platformApi("bulk-data", {
        query: { tenantId },
      });

      setTenantMeta(data.tenant || null);
      setTenantDetails({
        categories: data.categories || [],
        products: data.products || [],
      });
    } catch (error) {
      console.error("Unable to load tenant bulk data metadata:", error);
      setTenantMeta(null);
      setTenantDetails(null);
    }
  }, []);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  useEffect(() => {
    if (selectedTenantId) {
      loadTenantDetails(selectedTenantId);
    }
  }, [selectedTenantId, loadTenantDetails]);

  useEffect(() => {
    if (selectedTenant) {
      setTenantMeta((previous) => previous || selectedTenant);
    }
  }, [selectedTenant]);

  const categorySummary = useMemo(() => {
    if (!parsedPreview) {
      return { new: 0, existing: 0, errors: 0 };
    }

    return {
      new: parsedPreview.categories.filter((entry) => entry.status === "Ready")
        .length,
      existing: parsedPreview.categories.filter(
        (entry) => entry.status === "Existing",
      ).length,
      errors: parsedPreview.categories.filter(
        (entry) => entry.status === "Error",
      ).length,
    };
  }, [parsedPreview]);

  const productSummary = useMemo(() => {
    if (!parsedPreview) {
      return { new: 0, existing: 0, errors: 0 };
    }

    return {
      new: parsedPreview.products.filter((entry) => entry.status === "Ready")
        .length,
      existing: parsedPreview.products.filter(
        (entry) => entry.status === "Existing",
      ).length,
      errors: parsedPreview.products.filter((entry) => entry.status === "Error")
        .length,
    };
  }, [parsedPreview]);

  const hasBlockingErrors = useMemo(() => {
    if (!parsedPreview) {
      return false;
    }

    return (
      parsedPreview.categories.some((entry) => entry.status === "Error") ||
      parsedPreview.products.some((entry) => entry.status === "Error")
    );
  }, [parsedPreview]);

  const validCategoriesForImport = useMemo(() => {
    if (!parsedPreview) {
      return [];
    }

    return parsedPreview.categories
      .filter(
        (entry) => entry.status === "Ready" || entry.status === "Existing",
      )
      .map((entry) => ({
        name: normalizeText(entry.name),
        icon: normalizeText(entry.icon),
        order: entry.orderNumber ?? (Number(entry.order) || 1),
      }));
  }, [parsedPreview]);

  const validProductsForImport = useMemo(() => {
    if (!parsedPreview) {
      return [];
    }

    return parsedPreview.products
      .filter((entry) => entry.status === "Ready")
      .map((entry) => ({
        category: normalizeText(entry.category),
        name: normalizeText(entry.name),
        description: normalizeText(entry.description),
        price: Number(entry.price),
        discountPrice:
          entry.discountPrice !== null ? Number(entry.discountPrice) : null,
        diet: entry.diet || "veg",
        available: entry.available !== null ? Boolean(entry.available) : true,
        badges: entry.badges || [],
      }));
  }, [parsedPreview]);

  function resetImport() {
    setParsedPreview(null);
    setImportResult(null);
    setSelectedFile(null);
    setFileName("");
    setUploadError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function downloadTemplate() {
    try {
      const workbook = buildTemplateWorkbook();
      XLSX.writeFile(workbook, "bulk-data-template.xlsx");
      toast.success("Excel template downloaded.");
    } catch (error) {
      console.error("Template generation failed:", error);
      toast.error("Unable to download Excel template.");
    }
  }

  function parseWorkbookFile(file) {
    if (!file) {
      return;
    }

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setUploadError("Please select an Excel file with the .xlsx extension.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setUploadError("File is too large. Please use a file smaller than 10MB.");
      return;
    }

    setReadingFile(true);
    setUploadError("");

    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const data = event.target?.result;
        const workbook = XLSX.read(data, { type: "array" });

        const categoriesSheet = getFirstMatchingSheet(workbook, /categories?/i);
        const productsSheet = getFirstMatchingSheet(workbook, /products?/i);

        const uploadedCategories = convertSheetToRows(categoriesSheet);
        const uploadedProducts = convertSheetToRows(productsSheet);

        const existingCategories = tenantDetails?.categories || [];
        const existingProducts = tenantDetails?.products || [];

        const preview = buildPreviewData({
          uploadedCategories,
          uploadedProducts,
          existingCategories,
          existingProducts,
        });

        setParsedPreview(preview);
        setSelectedFile(file);
        setFileName(file.name);
      } catch (error) {
        console.error("Excel parse error:", error);
        setUploadError(
          "Unable to read the Excel file. Please check the sheet names and columns.",
        );
      } finally {
        setReadingFile(false);
      }
    };

    reader.onerror = () => {
      setUploadError("Unable to read the file.");
      setReadingFile(false);
    };

    reader.readAsArrayBuffer(file);
  }

  async function handleImport() {
    if (!selectedTenantId) {
      toast.error("Please select a business before importing.");
      return;
    }

    if (!parsedPreview) {
      toast.error("Please upload an Excel file first.");
      return;
    }

    if (hasBlockingErrors) {
      toast.error("Fix the invalid rows before importing.");
      return;
    }

    setImporting(true);

    try {
      const response = await platformApi("bulk-data", {
        method: "POST",
        body: {
          action: "bulk-data",
          tenantId: selectedTenantId,
          categories: validCategoriesForImport,
          products: validProductsForImport,
        },
      });

      setImportResult(
        response.summary || {
          categoriesCreated: 0,
          categoriesExisting: 0,
          productsCreated: 0,
          productsSkipped: 0,
          errors: 0,
        },
      );

      toast.success("Import completed.");
    } catch (error) {
      console.error("Bulk import error:", error);
      toast.error(error?.message || "Bulk import failed.");
    } finally {
      setImporting(false);
    }
  }

  if (loadingTenants) {
    return <LoadingState />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Bulk Data"
        description="Import categories and products for a selected business."
      />

      <div className="space-y-6">
        <Card className="p-5 sm:p-6">
          <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div className="space-y-2">
              <Label htmlFor="tenant-select">Select Business</Label>

              <Select
                value={selectedTenantId}
                onValueChange={setSelectedTenantId}
              >
                <SelectTrigger id="tenant-select" className="w-full">
                  <SelectValue placeholder="Select Business" />
                </SelectTrigger>

                <SelectContent>
                  {tenants.map((tenant) => (
                    <SelectItem key={tenant.id} value={tenant.id}>
                      {tenant.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end justify-end">
              <Button
                variant="outline"
                onClick={downloadTemplate}
                className="w-full sm:w-auto"
              >
                <Download className="mr-2 h-4 w-4" />
                Download Excel Template
              </Button>
            </div>
          </div>

          {selectedTenant && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-wide text-slate-500">
                  Business Name
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {selectedTenant.name || "-"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-wide text-slate-500">
                  Business Type
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {selectedTenant.template ||
                    selectedTenant.type ||
                    selectedTenant.businessType ||
                    "-"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-wide text-slate-500">
                  Email
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {selectedTenant.email || "-"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs uppercase tracking-wide text-slate-500">
                  Current Categories
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {tenantDetails?.categories?.length || 0}
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Upload Excel File
              </h2>
              <p className="text-sm text-slate-500">
                Drag &amp; drop or choose .xlsx file
              </p>
            </div>

            {selectedFile && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetImport}
                className="text-slate-600"
              >
                <X className="mr-2 h-4 w-4" />
                Reset
              </Button>
            )}
          </div>

          <div
            className="flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const droppedFile = event.dataTransfer.files?.[0];
              parseWorkbookFile(droppedFile);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(event) => parseWorkbookFile(event.target.files?.[0])}
            />

            {readingFile ? (
              <div className="flex flex-col items-center gap-3 text-slate-600">
                <Loader2 className="h-8 w-8 animate-spin" />
                <div className="font-medium">Reading Excel...</div>
              </div>
            ) : (
              <>
                <UploadCloud className="mb-4 h-12 w-12 text-slate-400" />
                <div className="text-base font-medium text-slate-700">
                  {fileName || "Choose .xlsx file"}
                </div>
                <div className="mt-2 text-sm text-slate-500">
                  Drag &amp; drop or choose .xlsx file
                </div>
              </>
            )}
          </div>

          {uploadError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {uploadError}
            </div>
          )}
        </Card>

        {parsedPreview && (
          <>
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
                <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
                Import Preview
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-sm text-slate-500">Business</div>
                  <div className="mt-1 text-xl font-semibold text-slate-900">
                    {selectedTenant?.name || "Selected business"}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-sm text-slate-500">File</div>
                  <div className="mt-1 text-xl font-semibold text-slate-900">
                    {fileName}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Categories
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-lg bg-emerald-50 p-3 text-center">
                      <div className="text-slate-500">New</div>
                      <div className="text-xl font-bold text-emerald-600">
                        {categorySummary.new}
                      </div>
                    </div>
                    <div className="rounded-lg bg-amber-50 p-3 text-center">
                      <div className="text-slate-500">Existing</div>
                      <div className="text-xl font-bold text-amber-600">
                        {categorySummary.existing}
                      </div>
                    </div>
                    <div className="rounded-lg bg-red-50 p-3 text-center">
                      <div className="text-slate-500">Error</div>
                      <div className="text-xl font-bold text-red-600">
                        {categorySummary.errors}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Products
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-lg bg-emerald-50 p-3 text-center">
                      <div className="text-slate-500">New</div>
                      <div className="text-xl font-bold text-emerald-600">
                        {productSummary.new}
                      </div>
                    </div>
                    <div className="rounded-lg bg-amber-50 p-3 text-center">
                      <div className="text-slate-500">Existing</div>
                      <div className="text-xl font-bold text-amber-600">
                        {productSummary.existing}
                      </div>
                    </div>
                    <div className="rounded-lg bg-red-50 p-3 text-center">
                      <div className="text-slate-500">Error</div>
                      <div className="text-xl font-bold text-red-600">
                        {productSummary.errors}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="mb-4 text-lg font-semibold text-slate-900">
                Categories
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
                  <thead>
                    <tr>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Name
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Icon
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Order
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Status
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {parsedPreview.categories.length === 0 ? (
                      <tr>
                        <td className="px-3 py-6 text-slate-500" colSpan={4}>
                          No category rows found.
                        </td>
                      </tr>
                    ) : (
                      parsedPreview.categories.map((entry) => (
                        <tr
                          key={`category-${entry.row}-${entry.name || "empty"}`}
                          className="border-b border-slate-100"
                        >
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.name || "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.icon || "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.order ?? "-"}
                          </td>
                          <td className="px-3 py-2 align-top">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                                entry.status === "Ready"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : entry.status === "Existing"
                                    ? "bg-amber-100 text-amber-700"
                                    : entry.status === "Duplicate"
                                      ? "bg-violet-100 text-violet-700"
                                      : "bg-red-100 text-red-700"
                              }`}
                            >
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="mb-4 text-lg font-semibold text-slate-900">
                Products
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
                  <thead>
                    <tr>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Category
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Product
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Price
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Discount
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Diet
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Available
                      </th>
                      <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-600">
                        Status
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {parsedPreview.products.length === 0 ? (
                      <tr>
                        <td className="px-3 py-6 text-slate-500" colSpan={7}>
                          No product rows found.
                        </td>
                      </tr>
                    ) : (
                      parsedPreview.products.map((entry) => (
                        <tr
                          key={`product-${entry.row}-${entry.name || "empty"}`}
                          className="border-b border-slate-100"
                        >
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.category || "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.name || "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.price ?? "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.discountPrice ?? "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.diet || "-"}
                          </td>
                          <td className="px-3 py-2 align-top text-slate-800">
                            {entry.available === null
                              ? "-"
                              : String(entry.available)}
                          </td>
                          <td className="px-3 py-2 align-top">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                                entry.status === "Ready"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : entry.status === "Existing"
                                    ? "bg-amber-100 text-amber-700"
                                    : entry.status === "Duplicate"
                                      ? "bg-violet-100 text-violet-700"
                                      : "bg-red-100 text-red-700"
                              }`}
                            >
                              {entry.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {parsedPreview.products.some(
                (entry) => entry.errors.length > 0,
              ) && (
                <div className="mt-5 space-y-3">
                  {parsedPreview.products
                    .filter((entry) => entry.errors.length > 0)
                    .slice(0, 8)
                    .map((entry) => (
                      <div
                        key={`error-${entry.row}`}
                        className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                      >
                        <div className="font-semibold">
                          Products Row {entry.row}
                        </div>
                        <div className="mt-1">
                          <span className="font-medium">Category:</span>{" "}
                          {entry.category || "-"}
                        </div>
                        <div className="mt-1">
                          <span className="font-medium">Error:</span>{" "}
                          {entry.errors.join(", ")}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </Card>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-slate-600">
                {validProductsForImport.length} valid products will be imported.
                {
                  parsedPreview.products.filter(
                    (entry) => entry.status === "Error",
                  ).length
                }{" "}
                invalid products will be skipped.
              </div>

              <Button
                onClick={handleImport}
                disabled={importing || hasBlockingErrors || !selectedTenantId}
                className="min-w-[180px]"
              >
                {importing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Import Data
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {importResult && (
          <Card className="p-5 sm:p-6">
            <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Import Completed
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="text-xs uppercase tracking-wide text-emerald-700">
                  Categories Created
                </div>
                <div className="mt-2 text-2xl font-bold text-emerald-800">
                  {importResult.categoriesCreated || 0}
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="text-xs uppercase tracking-wide text-amber-700">
                  Categories Existing
                </div>
                <div className="mt-2 text-2xl font-bold text-amber-800">
                  {importResult.categoriesExisting || 0}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="text-xs uppercase tracking-wide text-emerald-700">
                  Products Created
                </div>
                <div className="mt-2 text-2xl font-bold text-emerald-800">
                  {importResult.productsCreated || 0}
                </div>
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                <div className="text-xs uppercase tracking-wide text-red-700">
                  Products Skipped
                </div>
                <div className="mt-2 text-2xl font-bold text-red-800">
                  {importResult.productsSkipped || 0}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-start">
              <Button variant="outline" onClick={resetImport}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Import Another File
              </Button>
            </div>
          </Card>
        )}
      </div>
    </main>
  );
}

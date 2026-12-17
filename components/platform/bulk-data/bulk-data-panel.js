"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import PageSkeleton from "@/components/common/page-skeleton";
import PageHeader from "@/components/common/page-header";
import { platformApi } from "@/components/platform/ui/platformApi";
import { BusinessPicker } from "@/components/platform/bulk-data/business-picker";
import { UploadCard } from "@/components/platform/bulk-data/upload-card";
import { ImportPreview } from "@/components/platform/bulk-data/import-preview";
import { ImportResult } from "@/components/platform/bulk-data/import-result";
import { buildPreviewData, normalizeText } from "@/lib/platform/bulk-data-preview";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

/* `tenant` fixes the panel to one store (the store page tab); without it an admin picks the business. */
export default function BulkDataPanel({ tenant = null }) {
  const fileInputRef = useRef(null);

  const [tenants, setTenants] = useState(tenant ? [tenant] : []);
  const [selectedTenantId, setSelectedTenantId] = useState(tenant?.id || "");
  const [tenantMeta, setTenantMeta] = useState(null);
  const [tenantDetails, setTenantDetails] = useState(null);

  const [loadingTenants, setLoadingTenants] = useState(!tenant);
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
    if (tenant) return;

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
  }, [selectedTenantId, tenant]);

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

  async function downloadTemplate() {
    try {
      const { downloadTemplateWorkbook } = await import("@/lib/platform/bulk-data-workbook");
      downloadTemplateWorkbook();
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
        const { readBulkWorkbook } = await import("@/lib/platform/bulk-data-workbook");
        const { uploadedCategories, uploadedProducts } = readBulkWorkbook(data);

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
    return <PageSkeleton />;
  }

  const Wrapper = tenant ? "div" : "main";

  return (
    <Wrapper className={tenant ? "" : "p-4 sm:p-6 lg:p-8"}>
      {!tenant && (
        <PageHeader
          title="Bulk Data"
          description="Import categories and products for a selected business."
        />
      )}

      <div className="space-y-6">
        <BusinessPicker
          tenants={tenants}
          selectedTenantId={selectedTenantId}
          setSelectedTenantId={setSelectedTenantId}
          selectedTenant={selectedTenant}
          tenantDetails={tenantDetails}
          downloadTemplate={downloadTemplate}
          hideSelect={Boolean(tenant)}
        />

        <UploadCard
          fileInputRef={fileInputRef}
          parseWorkbookFile={parseWorkbookFile}
          readingFile={readingFile}
          fileName={fileName}
          uploadError={uploadError}
          selectedFile={selectedFile}
          resetImport={resetImport}
        />

        {parsedPreview && (
          <ImportPreview
            parsedPreview={parsedPreview}
            selectedTenant={selectedTenant}
            selectedTenantId={selectedTenantId}
            fileName={fileName}
            categorySummary={categorySummary}
            productSummary={productSummary}
            validProductsForImport={validProductsForImport}
            hasBlockingErrors={hasBlockingErrors}
            importing={importing}
            handleImport={handleImport}
          />
        )}

        {importResult && (
          <ImportResult
            importResult={importResult}
            resetImport={resetImport}
          />
        )}
      </div>
    </Wrapper>
  );
}

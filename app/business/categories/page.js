"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { isServiceTemplate } from "@/lib/catalog/product-types";
import { featureUpgradeHref, nextCatalogFeatureKey } from "@/lib/growth/feature-upgrade";
import {
  categoryLimitForTenant,
  COMMON_ICONS,
  COMMON_SALON_ICONS,
  RESTAURANT_FLAG_DEFS,
  SALON_FLAG_DEFS,
} from "@/components/business/categories/constants";
import { getCategoryLabels } from "@/components/business/categories/labels";
import useCategoryData from "@/components/business/categories/use-category-data";
import useCategoryEditor from "@/components/business/categories/use-category-editor";
import useCategoryDelete from "@/components/business/categories/use-category-delete";
import useCategoryReorder from "@/components/business/categories/use-category-reorder";
import useNewCategoryHeaderAction from "@/components/business/categories/use-new-category-header-action";
import DeleteCategoryDialog from "@/components/business/categories/delete-category-dialog";
import CategoryLimitNotice from "@/components/business/categories/category-limit-notice";
import CategoryToolbar from "@/components/business/categories/category-toolbar";
import CategoryEmptyState from "@/components/business/categories/category-empty-state";
import NoMatchingCategories from "@/components/business/categories/no-matching-categories";
import CategoryCard from "@/components/business/categories/category-card";
import CategoryDialog from "@/components/business/categories/category-dialog";

export default function BusinessCategories() {
  const router = useRouter();

  /* =========================================================
     TEMPLATE
  ========================================================= */

  const storageIndociaTenant = localStorage.getItem("indocia-tenant");
  const parseTenant = storageIndociaTenant
    ? JSON.parse(storageIndociaTenant)
    : null;
  // Salons, spas and pet groomers sell services, as on the products page.
  const isService = isServiceTemplate(parseTenant?.template);

  const categoryIconList = isService ? COMMON_SALON_ICONS : COMMON_ICONS;

  const flagDefs = isService ? SALON_FLAG_DEFS : RESTAURANT_FLAG_DEFS;

  const labels = getCategoryLabels(isService);

  const {
    cats,
    setCats,
    products,
    subscription,
    tenant,
    loading,
    load,
  } = useCategoryData({ router, labels });

  /* =========================================================
     SUBSCRIPTION / LIMIT
  ========================================================= */

  /*
   * Paid-vs-free comes from the server-derived catalog entitlement.
   * Falls back to the legacy storefrontPro flag for backward compat.
   */
  const catalogEntitlement = subscription?.catalogEntitlement;
  const isFreePlan =
    catalogEntitlement && catalogEntitlement.tier === "free"
      ? true
      : !(subscription?.storefrontPro === true);

  const hasReachedCategoryLimit =
    isFreePlan && cats.length >= categoryLimitForTenant(tenant);

  const catalogUpgradeHref = featureUpgradeHref(
    nextCatalogFeatureKey(catalogEntitlement?.featureKey),
  );

  const {
    saving,
    open,
    setOpen,
    editing,
    f,
    setF,
    openNew,
    openEdit,
    save,
  } = useCategoryEditor({
    isService,
    labels,
    router,
    cats,
    tenant,
    isFreePlan,
    catalogUpgradeHref,
    load,
  });

  const {
    confirmDelete,
    setConfirmDelete,
    handleConfirmDeleteCategory,
    del,
  } = useCategoryDelete({ isService, labels, products, load });

  const [search, setSearch] = useState("");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState([]);

  const isFiltering = search.trim() !== "" || selectedCategoryIds.length > 0;

  const { reorderingId, moveCategory, sort } = useCategoryReorder({
    cats,
    setCats,
    isFiltering,
  });

  useNewCategoryHeaderAction(loading, openNew);

  /* =========================================================
     PRODUCT / SERVICE COUNT
  ========================================================= */

  const countFor = (cid) => products.filter((p) => p.categoryId === cid).length;

  /* =========================================================
     CATEGORY FILTER + LIMIT DISPLAY
  ========================================================= */

  const categoryLimit = categoryLimitForTenant(tenant);

  const categoryCountLabel = Number.isFinite(categoryLimit)
    ? `${cats.length}/${categoryLimit}`
    : `${cats.length} · unlimited`;

  const filteredCats = cats.filter((c) => {
    const q = search.trim().toLowerCase();

    const matchesSearch =
      !q ||
      String(c.name || "")
        .toLowerCase()
        .includes(q);

    const matchesSelection =
      selectedCategoryIds.length === 0 || selectedCategoryIds.includes(c.id);

    return matchesSearch && matchesSelection;
  });

  const toggleCategoryFilter = (id) =>
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div>
      {/* =====================================================
          DELETE CONFIRMATION
      ====================================================== */}

      <DeleteCategoryDialog
        isService={isService}
        labels={labels}
        confirmDelete={confirmDelete}
        setConfirmDelete={setConfirmDelete}
        handleConfirmDeleteCategory={handleConfirmDeleteCategory}
      />

      {/* =====================================================
          CATALOG LIMIT NOTICE
      ====================================================== */}

      {!loading && isFreePlan && hasReachedCategoryLimit && (
        <CategoryLimitNotice
          labels={labels}
          router={router}
          catalogUpgradeHref={catalogUpgradeHref}
        />
      )}

      {/* =====================================================
          FILTER TOOLBAR
      ====================================================== */}

      {!loading && cats.length > 0 && (
        <CategoryToolbar
          isService={isService}
          cats={cats}
          search={search}
          setSearch={setSearch}
          selectedCategoryIds={selectedCategoryIds}
          setSelectedCategoryIds={setSelectedCategoryIds}
          toggleCategoryFilter={toggleCategoryFilter}
          categoryCountLabel={categoryCountLabel}
        />
      )}

      {/* =====================================================
          CONTENT
      ====================================================== */}

      {loading ? (
        <Card className="p-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin" />
          Loading...
        </Card>
      ) : cats.length === 0 ? (
        <CategoryEmptyState isService={isService} labels={labels} />
      ) : filteredCats.length === 0 ? (
        <NoMatchingCategories
          setSearch={setSearch}
          setSelectedCategoryIds={setSelectedCategoryIds}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCats.map((c) => (
            <CategoryCard
              key={c.id}
              c={c}
              count={countFor(c.id)}
              isService={isService}
              labels={labels}
              cats={cats}
              isFiltering={isFiltering}
              reorderingId={reorderingId}
              moveCategory={moveCategory}
              sort={sort}
              openEdit={openEdit}
              del={del}
            />
          ))}
        </div>
      )}

      {/* =====================================================
          CATEGORY DIALOG
      ====================================================== */}

      <CategoryDialog
        open={open}
        setOpen={setOpen}
        isService={isService}
        editing={editing}
        labels={labels}
        save={save}
        saving={saving}
        f={f}
        setF={setF}
        categoryIconList={categoryIconList}
        flagDefs={flagDefs}
      />
    </div>
  );
}

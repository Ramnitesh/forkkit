export function getCategoryLabels(isService) {
  return isService
    ? {
        pageTitle: "Categories",

        pageDescription:
          "Group your services and define shared options for each service category",

        newButton: "New category",

        createFirst: "Create first service category",

        noCategories: "No service categories yet",

        noCategoriesDescription:
          "Create categories such as Hair, Facial, Nails, Spa, Bridal, or Hair Care.",

        countSingular: "service",

        countPlural: "services",

        productsButton: "Services",

        addProductButton: "Add service",

        deleteDescription: "Delete or move them first.",

        customizationTitle: "Service options",

        customizationDescription:
          "These options will be pre-filled when you add a new service to this category. You can still customize each service individually.",

        variantsLabel: "Service options",

        variantsDescription: "Examples: Duration, Style, Package, Hair Length",

        variantNamePlaceholder: "Option name (e.g. Duration, Style)",

        variantOptionPlaceholder: "Option value (e.g. 30 min, 60 min)",

        noVariants:
          "No service options - services in this category will not offer choices.",

        addonsLabel: "Extras",

        addonButton: "Add extra",

        addonPlaceholder: "Extra name (e.g. Hair Wash, Serum, Head Massage)",

        noAddons:
          "No extras - services in this category won't have additional options.",

        namePlaceholder: "e.g. Hair, Facial, Nails, Spa",

        iconDefault: "💇",

        dialogNew: "New service category",

        dialogEdit: "Edit service category",

        saveNew: "Add service category",

        saveEdit: "Save changes",

        deleteTitle: "Delete service category?",

        deleteMessage:
          "Are you sure you want to delete this service category? This action cannot be undone.",

        productLoadError: "Failed to load services",

        productSaveSuccess: "Service category added",

        productUpdateSuccess: "Service category updated",

        limitTitle: "Service category limit reached",

        limitDescription:
          "You have used all of the service categories included in your plan.",

        limitUpgrade:
          "Enable a catalog feature to create more service categories.",
      }
    : {
        pageTitle: "Categories",

        pageDescription:
          "Group your menu and define which options products in each category will offer",

        newButton: "New category",

        createFirst: "Create first category",

        noCategories: "No categories yet",

        noCategoriesDescription:
          "Categories group products and define shared customization options.",

        countSingular: "product",

        countPlural: "products",

        productsButton: "Products",

        addProductButton: "Add product",

        deleteDescription: "Delete or move them first.",

        customizationTitle: "Product customization template",

        customizationDescription:
          "These options will be pre-filled when you add a new product to this category. You can still tweak per product.",

        variantsLabel: "Variants (size, style, etc.)",

        variantsDescription: "",

        variantNamePlaceholder: "Variant name (e.g. Size, Duration)",

        variantOptionPlaceholder: "Option label (e.g. 1 kg)",

        noVariants:
          "No variants - products in this category will not offer size/style choices.",

        addonsLabel: "Add-ons",

        addonButton: "Add-on",

        addonPlaceholder: "Add-on name (e.g. Candles, Extra shot)",

        noAddons: "No add-ons - products in this category won't have extras.",

        namePlaceholder: "e.g. Cakes, Bouquets, Meeting Rooms",

        iconDefault: "🍽️",

        dialogNew: "New category",

        dialogEdit: "Edit category",

        saveNew: "Add category",

        saveEdit: "Save changes",

        deleteTitle: "Delete category?",

        deleteMessage:
          "Are you sure you want to delete this category? This action cannot be undone.",

        productLoadError: "Failed to load products",

        productSaveSuccess: "Category added",

        productUpdateSuccess: "Category updated",

        limitTitle: "Category limit reached",

        limitDescription:
          "You have used all of the categories included in your plan.",

        limitUpgrade: "Enable a catalog feature to create more categories.",
      };
}

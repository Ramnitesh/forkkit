"use client";

import { useEffect, useRef } from "react";

/* First load, the ?new=1 link and the header's New button. */
export function useOpenNew({
  load,
  params,
  setSelectedCategories,
  openNewInCat,
  router,
  outletId,
  salonMode,
  t,
  loading,
}) {
  /* =========================================================
     INITIAL LOAD
  ========================================================= */

  useEffect(() => {
    load().then((loaded) => {
      const preCat = params.get("category");

      const isNew = params.get("new") === "1";

      if (preCat) {
        setSelectedCategories([preCat]);
      }

      if (isNew) {
        openNewInCat(preCat, loaded);

        router.replace(
          "/business/products" + (preCat ? `?category=${preCat}` : ""),
          {
            scroll: false,
          },
        );
      }
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outletId]);

  const openNewRef = useRef(openNewInCat);

  openNewRef.current = openNewInCat;

  useEffect(() => {
    const action = {
      label: salonMode ? "New Service" : "New Product",
      onClick: () => openNewRef.current(),
      disabled: !t || loading,
    };

    window.__forkkitHeaderAction = action;
    window.dispatchEvent(
      new CustomEvent("forkkit:header-action", { detail: action }),
    );

    return () => {
      if (window.__forkkitHeaderAction === action) {
        window.__forkkitHeaderAction = null;
      }
      window.dispatchEvent(
        new CustomEvent("forkkit:header-action", { detail: null }),
      );
    };
  }, [salonMode, t, loading]);
}

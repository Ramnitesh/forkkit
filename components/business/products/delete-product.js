import { toast } from "sonner";

/* Deleting an item and its photos. */
export function createProductDelete({ setConfirmDelete, confirmDelete, labels, t, load }) {
  /* =========================================================
     DELETE PRODUCT / SERVICE
  ========================================================= */

  const del = (p) => {
    setConfirmDelete({
      open: true,
      product: p,
    });
  };

  const handleDeleteProduct = async () => {
    const p = confirmDelete.product;

    if (!p) return;

    setConfirmDelete({
      open: false,
      product: null,
    });

    try {
      const token = localStorage.getItem("indocia-token");

      const res = await fetch(`/api/business/products/${p.id}`, {
        method: "DELETE",

        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        const data = await res.json();

        return toast.error(
          data.error || `Failed to delete ${labels.item.toLowerCase()}`,
        );
      }

      toast.success(`${labels.item} deleted`);

      if (p.images?.length > 0 && p.id && (t?._id || t?.id)) {
        fetch("/api/business/delete-folder", {
          method: "DELETE",

          headers: {
            "Content-Type": "application/json",

            Authorization: `Bearer ${token}`,
          },

          body: JSON.stringify({
            storefrontId: t._id || t.id,

            folder: "products/" + p.id,
          }),
        }).catch((error) =>
          console.error("Delete product folder error:", error),
        );
      }

      await load();
    } catch (error) {
      console.error("Product delete error:", error);

      toast.error(
        error?.message || `Failed to delete ${labels.item.toLowerCase()}`,
      );
    }
  };

  return { del, handleDeleteProduct };
}

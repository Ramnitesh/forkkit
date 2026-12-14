export const stockState = (item) => {
  const expiry = item?.expiryDate ? new Date(item.expiryDate) : null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (expiry && !Number.isNaN(expiry.getTime()) && expiry < today) {
    return {
      label: "Expired",
      tone: "bg-danger-surface text-danger",
    };
  }

  if (Number(item?.stockQty || 0) <= 0) {
    return {
      label: "Out of stock",
      tone: "bg-danger-surface text-danger",
    };
  }

  if (
    Number(item?.lowStockThreshold || 0) > 0 &&
    Number(item?.stockQty || 0) <= Number(item.lowStockThreshold)
  ) {
    return {
      label: "Low stock",
      tone: "bg-warning-surface text-warning-foreground",
    };
  }

  return {
    label: "Expiring soon",
    tone: "bg-info-surface text-info",
  };
};

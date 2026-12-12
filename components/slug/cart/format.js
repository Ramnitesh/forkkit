export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const detectServiceType = (item) => {
  if (item?.serviceType) {
    return String(item.serviceType).toLowerCase();
  }

  const text = `${item?.name || ""} ${item?.description || ""}`.toLowerCase();

  if (/\bmen\b|\bmen's\b|\bmens\b|\bgents\b|\bmale\b/.test(text)) {
    return "men";
  }

  if (/\bwomen\b|\bwomen's\b|\bwomens\b|\bladies\b|\bfemale\b/.test(text)) {
    return "women";
  }

  return "all";
};

export function scrollToId(id) {
  if (typeof document === "undefined") return;

  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

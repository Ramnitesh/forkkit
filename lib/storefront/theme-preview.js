/*
 * Contract between the dashboard's Theme Settings preview and the storefront
 * rendered inside its iframe. The dashboard posts unsaved logo, banner and
 * colour values; the storefront applies them locally without saving.
 */
export const THEME_PREVIEW_PARAM = "themePreview";
export const THEME_PREVIEW_MESSAGE = "indocia-theme-preview";

/* Applies a draft's logo, banner and colours over a tenant or store object. */
export function applyThemeDraft(base, draft) {
  if (!draft || !base) return base;
  const next = { ...base };
  if (typeof draft.logo === "string") next.logo = draft.logo;
  if (typeof draft.banner === "string") next.banner = draft.banner;
  /* Templates read the colours straight off the tenant, not only the CSS vars. */
  if (draft.primary) next.primaryColor = draft.primary;
  if (draft.accent) next.accentColor = draft.accent;
  return next;
}

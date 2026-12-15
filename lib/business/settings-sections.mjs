/*
 * The sections of the business settings page. Everything except the profile
 * is for the owner only.
 */
export const OWNER_SETTINGS_SECTIONS = [
  "business",
  "look",
  "orders",
  "checkout",
  "hours",
  "payments",
  "tax",
  "messages",
  "statuses",
];

/* `?tab=` values that older links and bookmarks still carry. */
const RENAMED_SECTIONS = { store: "look" };

/*
 * The section to open for a `?tab=` value. An empty string means none was
 * picked: phones then show the list of sections, desktops the first one.
 */
export function resolveSettingsSection(requested, canManageBusiness) {
  if (!canManageBusiness) return "profile";

  const section = RENAMED_SECTIONS[requested] || requested;

  return [...OWNER_SETTINGS_SECTIONS, "profile"].includes(section)
    ? section
    : "";
}

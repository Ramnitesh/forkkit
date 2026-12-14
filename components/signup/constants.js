import { Store } from "lucide-react";
import { INDUSTRY_GROUP_ICONS } from "@/components/ui/industry-picker";

export const OTP_EXPIRY_SECONDS = 60;

export const INITIAL_FORM = {
  template: "",
  industry: null,
  businessName: "",
  slug: "",
  tagline: "",
  ownerName: "",
  email: "",
  whatsappNumber: "",
  phone: "",
  address: "",
  /* Pinpoint from "Use current location". Kept for delivery tracking;
   * the customer only ever sees the readable address (and a map link). */
  location: null,
  setup: {},
};

export const DRAFT_KEY = "indocia-signup-draft";
export const STEP_KEY = "indocia-signup-step";

/* Group → icon, used for the theme preview. */
export const GROUP_ICON = INDUSTRY_GROUP_ICONS;

export const FALLBACK_STYLE = {
  color: "#ea580c",
  tint: "#fff7ed",
  icon: Store,
};

export const slugify = (value) => {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .slice(0, 40);
};

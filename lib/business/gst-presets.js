/*
 * Starting points for the Tax settings screen, by business template. They
 * only pre-fill suggestions (rate, licence labels, hint copy); the owner
 * always decides, and per-product rates override them. Rates are the common
 * ones - confirm with your accountant.
 */

const GOODS = { rate: 18, code: "HSN", hint: "Most goods are 5%, 12%, 18% or 28%. Set each product's own rate." };
const SERVICE = { rate: 18, code: "SAC", hint: "Most services are 18%. Set 0% on exempt services." };

export const GST_PRESETS = {
  restaurant: { rate: 5, code: "SAC", licences: ["FSSAI"], hint: "Restaurant service is 5% without input credit (18% in some hotel/AC cases)." },
  cafe: { rate: 5, code: "SAC", licences: ["FSSAI"], hint: "Eat-in service is usually 5%; packaged items follow their own rate." },
  bakery: { rate: 5, code: "HSN", licences: ["FSSAI"], hint: "Bread 0-5%, cakes and pastries 5-18% depending on the item." },
  sweets: { rate: 5, code: "HSN", licences: ["FSSAI"], hint: "Most sweets and namkeen are 5% or 12%." },
  tiffin: { rate: 5, code: "SAC", licences: ["FSSAI"], hint: "Meal service is typically 5%." },
  grocery: { ...GOODS, rate: 5, licences: ["FSSAI"], hint: "Many staples are 0% or 5%; packaged goods vary." },
  pharmacy: { ...GOODS, rate: 12, licences: ["Drug licence"], hint: "Medicines are mostly 5% or 12%; some are 18%." },
  medical: { ...GOODS, rate: 12, licences: ["Drug licence"], hint: "Medicines are mostly 5% or 12%; some are 18%." },
  clinic: { rate: 0, code: "SAC", licences: ["Clinic registration"], hint: "Healthcare services by clinics are exempt: bills are issued as Bill of Supply." },
  salon: { ...SERVICE, licences: [] },
  spa: { ...SERVICE, licences: [] },
  gym: { ...SERVICE, licences: [] },
  fitness: { ...SERVICE, licences: [] },
  coaching: { ...SERVICE, licences: [], hint: "Coaching is 18%; recognised school education is exempt." },
  education: { ...SERVICE, licences: [], hint: "Coaching is 18%; recognised school education is exempt." },
  rental: { ...SERVICE, licences: [] },
};

const DEFAULT = { ...SERVICE, licences: [], hint: "Set your default GST rate; override it per product or service." };

export function gstPresetFor(template, industry) {
  const keys = [template, industry]
    .map((value) => String(value || "").toLowerCase())
    .filter(Boolean);

  for (const key of keys) {
    const hit = Object.keys(GST_PRESETS).find((name) => key.includes(name));

    if (hit) return GST_PRESETS[hit];
  }

  return DEFAULT;
}
